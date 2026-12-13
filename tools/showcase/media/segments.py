"""Compress one capture at a time; keep only the frames needed for other films."""

import json
import shutil
from bisect import bisect_right
from math import ceil
from pathlib import Path
from tempfile import TemporaryDirectory

from soundtrack import timeline
from video import FILMS, FLAT, FPS, MASK, SERIES, cue, encoder, publish, still, validate_video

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

    def send(self, stream, start, count):
        for frame in range(count):
            at = start + (frame + 0.5) / FPS
            stream.write(self.nearest(at).read_bytes())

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


def sequence(work, out, key):
    frames = 0
    chapters = []
    events = []
    cuts = []
    colors = []
    parts = SERIES[key]
    for name in parts:
        segment = Capture(work, name)
        segment.compress()
        shot = segment.data
        if frames:
            cuts.append(frames)
        for index, chapter in enumerate(shot["chapters"]):
            at = max(0, round((chapter["time"] - segment.first) * FPS)) if index else 0
            if at >= segment.count:
                raise ValueError(f"Chapter outside {name}: {chapter['name']}")
            chapters.append(cue(chapter["name"], frames + at, chapter["bgm"]))
        colors.extend(g["kind"] for g in shot["guides"])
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
    if colors != expected:
        raise ValueError(f"{key}: unexpected light-guide order {colors}")
    playlist = work / f"{key}.ffconcat"
    playlist.write_text(
        "ffconcat version 1.0\n" + "".join(f"file '{name}.mp4'\n" for name in parts), encoding="utf-8"
    )
    publish(work, out, key, ["-f", "concat", "-i", playlist], frames, chapters, cuts=cuts, events=events)
    target = out / FILMS[key]["poster"]
    if key == "play":
        still(work / "cabinet.png", target)
    else:
        shutil.copyfile(work / "curtain-poster.jpg", target)
