"""Compress one capture at a time; keep only the frames needed for other films."""

import json
import shutil
from bisect import bisect_left, bisect_right
from math import ceil
from pathlib import Path
from tempfile import TemporaryDirectory

from banks import BONUS, ST_TRACKS
from soundtrack import timeline
from video import FILMS, FLAT, FPS, GLASS_FRAMES, MASK, SERIES, cue, encoder, publish, pulse_count, read_levels, still, validate_video

# Follow the recorded release. A longer reversal must never cut the
# reel pulses short or put the chapter transition over the final landing.
LAMPS = (
    ("silver", "intro", "白青・STの物語"),
    ("cyan", "intro", "水色・セッション"),
    ("rainbow", "double", "虹色・ボーナス確定"),
)
LEAD = 0.24
TAIL = 0.40


def lamp_frames(event):
    return ceil((event["end"] - event["time"] + LEAD + TAIL) * FPS)


def glass_frames(clock, levels, label):
    """Place the nearest real light/dark frame at each 30 fps sample.

    Screencast timestamps refer to the compositor, not the lever. Either
    phase can be first. Pick one for the whole shot, keep frames in order
    and never borrow a missing flash from a later cycle.
    """
    if len(clock) != len(levels) or not clock:
        raise ValueError(f"{label}: incomplete engraving capture")
    ordered = sorted(levels)
    middle = (ordered[len(levels) // 4] + ordered[3 * len(levels) // 4]) / 2

    def sequence(first):
        # At 60 Hz there are usually four candidates in this two-frame
        # window. Keep the best route to each to avoid backwards cuts.
        paths = {-1: (0, [])}
        for i in range(FPS * 3):
            center = (i + 0.5) / FPS
            begin = bisect_left(clock, center - 1 / FPS)
            end = bisect_right(clock, center + 1 / FPS)
            # Hold the preceding real frame across a dropped capture.
            normal = max(0, bisect_right(clock, center) - 1)
            following = {}
            for j in set(range(begin, end)) | {normal}:
                previous = [path for last, path in paths.items() if last <= j]
                if previous:
                    cost, path = min(previous)
                    mismatch = (levels[j] > middle) != (first == i % 2)
                    error = abs(clock[j] - center) * FPS
                    following[j] = (cost + error + 4 * mismatch, [*path, j])
            paths = following
        return min(paths.values())

    _, chosen = min(sequence(0), sequence(1))
    margin = (len(chosen) - GLASS_FRAMES) // 2
    pulse_count([levels[i] for i in chosen[margin:margin + GLASS_FRAMES]], label)
    return chosen


class Capture:
    def __init__(self, work, name):
        self.name = name
        self.work = work
        self.folder = work / f"hd-{name}"
        self.source = self.folder / "capture.json"
        self.data = json.loads(self.source.read_text(encoding="utf-8"))
        self.clock = self.data["frames"]
        self.first = self.data["zero"]
        self.count = round((self.data["until"] - self.first) * FPS)
        self.video = work / f"{name}.mp4"
        if self.data["audioContexts"] or not self.data["soundDisabled"]:
            raise ValueError(f"{name} was not recorded silently")
        if self.count <= 8 or len(self.clock) <= self.count * 0.68 or self.clock != sorted(self.clock):
            raise ValueError(f"Incomplete or disordered frames for {name}")
        self.lights = {}
        self.glass = {}
        for color, source, _ in LAMPS:
            if source != name:
                continue
            event = next((g for g in self.data["guides"] if g["kind"] == color), None)
            if not event:
                raise ValueError(f"{name} is missing {color} guide")
            start = event["time"] - LEAD
            length = lamp_frames(event)
            if start < self.clock[0] or start + length / FPS >= self.clock[-1]:
                raise ValueError(f"Incomplete {color} guide")
            self.lights[color] = (event, length)

    def nearest(self, timestamp):
        index = max(1, bisect_right(self.clock, timestamp))
        return self.folder / f"{index}.jpg"

    def guide_frames(self, guide):
        onset = guide["time"]
        if onset not in self.glass:
            first = bisect_left(self.clock, onset)
            end = bisect_left(self.clock, onset + 3)
            if end <= first:
                raise ValueError(f"{self.name}: missing guide")
            source = ["-f", "image2", "-start_number", str(first + 1), "-i", self.folder / "%d.jpg"]
            levels = read_levels(source, guide, end - first)
            times = [t - onset for t in self.clock[first:end]]
            indices = glass_frames(times, levels, self.name + " " + guide["kind"])
            self.glass[onset] = [self.folder / f"{first + i + 1}.jpg" for i in indices]
        return self.glass[onset]

    def send(self, stream, start, count):
        # Use the same source frames in the full film and the silent short.
        frames = [self.nearest(start + (i + 0.5) / FPS) for i in range(count)]
        for guide in self.data["guides"]:
            first = round((guide["time"] - start) * FPS)
            if 0 <= first < count:
                if first + FPS * 3 > count:
                    raise ValueError(f"{self.name}: truncated guide")
                frames[first:first + FPS * 3] = self.guide_frames(guide)
        for path in frames:
            stream.write(path.read_bytes())

    def extras(self, dest):
        if self.name == "curtain":
            cue_time = next(e["time"] for e in self.data["evidence"] if e["kind"] == "curtain")
            shutil.copyfile(self.nearest(cue_time + 0.56), dest / "curtain-poster.jpg")
        for color, (guide, count) in self.lights.items():
            with (dest / f"lamp-{color}.mjpeg").open("wb") as stream:
                self.send(stream, guide["time"] - LEAD, count)

    def ready(self):
        files = [self.video, *(self.work / f"lamp-{color}.mjpeg" for color in self.lights)]
        if self.name == "curtain":
            files.append(self.work / "curtain-poster.jpg")
        modified = self.source.stat().st_mtime_ns
        return all(f.is_file() and f.stat().st_size and f.stat().st_mtime_ns >= modified for f in files)

    def compress(self, *, reuse=True):
        if reuse and self.ready():
            validate_video(self.video, self.count)
            return
        filters = (MASK if self.data["witness"] else "") + FLAT
        filters += f",fade=t=out:s={self.count - 8}:n=7:color=0x100e1f"
        if self.name not in (SERIES["play"][0], SERIES["highlights"][0]):
            filters += ",fade=t=in:s=0:n=6:color=0x100e1f"
        with TemporaryDirectory(dir=self.work, prefix=".encode-") as folder:
            dest = Path(folder)
            video = dest / self.video.name
            with encoder(video, filters) as stream:
                self.send(stream, self.first, self.count)
            validate_video(video, self.count)
            self.extras(dest)
            for item in dest.iterdir():
                item.replace(self.work / item.name)
        print(f"{self.name}: {self.count} frames", flush=True)


def recorded_chapters(name, shot, frames, count):
    for index, chapter in enumerate(shot["chapters"]):
        offset = max(0, (chapter["time"] - shot["zero"]) * FPS) if index else 0
        if round(offset) >= count:
            raise ValueError(f"Chapter outside {name}: {chapter['name']}")
        track = chapter["bgm"]
        item = cue(chapter["name"], frames + round(offset), track)
        if track in BONUS or track in ("notice", "result", *ST_TRACKS):
            item["music_at"] = frames + offset
        yield item


def sequence(work, out, key):
    frames = 0
    chapters = []
    events = []
    cuts = []
    engravings = []
    parts = SERIES[key]
    for name in parts:
        segment = Capture(work, name)
        segment.compress()
        shot = segment.data
        if frames:
            cuts.append(frames)
        chapters.extend(recorded_chapters(name, shot, frames, segment.count))
        for guide in shot["guides"]:
            engravings.append((guide, frames / FPS + (guide["time"] - segment.first)))
        for event in timeline(name, shot, segment.count / FPS):
            event["at"] += frames / FPS
            event["end"] += frames / FPS
            events.append(event)
        frames += segment.count
    expected = (
        ["cyan", "rainbow", "silver", "silver", "rainbow", "silver", "cyan", "rainbow"]
        if key == "play"
        else ["rainbow"]
    )
    colors = [guide["kind"] for guide, _ in engravings]
    if colors != expected:
        raise ValueError(f"{key}: unexpected light-guide order {colors}")
    playlist = work / f"{key}.ffconcat"
    playlist.write_text(
        "ffconcat version 1.0\n" + "".join(f"file '{name}.mp4'\n" for name in parts), encoding="utf-8"
    )
    publish(
        work, out, key, ["-f", "concat", "-i", playlist], frames, chapters,
        cuts=cuts, events=events, engravings=engravings,
    )
    target = out / FILMS[key]["poster"]
    if key == "play":
        still(work / "cabinet.png", target)
    else:
        shutil.copyfile(work / "curtain-poster.jpg", target)
