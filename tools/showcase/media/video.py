"""Video assembly, embedded chapters and checks shared by all four films."""

import json
from array import array
import subprocess
import sys
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

from banks import CHANNELS, RATE
from soundtrack import mix, score

# The recorder, editor and offline viewer share names and credits.
SHOWCASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SHOWCASE))
from menu.credits import game_labels  # noqa: E402

MANIFEST = json.loads((SHOWCASE / "release.json").read_text(encoding="utf-8"))
FILMS = {film["id"]: film for film in MANIFEST["films"]}
SERIES = {"play": MANIFEST["programs"], "highlights": MANIFEST["features"]}
FPS = 30
FF = ["ffmpeg", "-v", "error", "-nostdin", "-y", "-xerror"]
IMAGE_INPUT = ["-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", str(FPS), "-i", "pipe:0"]
# Both witness blocks lie outside the rounded cabinet.
MASK = "drawbox=x=0:y=0:w=16:h=16:c=0x0e141e:t=fill,drawbox=x=iw-16:y=ih-16:w=16:h=16:c=0x0e1220:t=fill,"
FLAT = "scale=iw:ih:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p"
LABELS = game_labels()
TITLE = LABELS["game_title"] + "　"
CREDITS = {
    film: " / ".join([*LABELS[field].splitlines(), LABELS["sound_source"]])
    for film, field in (("highlights", "credit_lines"), ("play", "play_credits"), ("live", "drive_credit"))
}


def encode(crf=17):
    return [
        "-pix_fmt",
        "yuv420p",
        "-c:v",
        "libx264",
        "-crf",
        str(crf),
        "-preset",
        "fast",
        "-g",
        "45",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-colorspace",
        "bt709",
        "-map_metadata",
        "-1",
        "-an",
        "-threads",
        "4",
    ]


def ff(*args, audio=None):
    subprocess.run([*FF, *args], input=audio, check=True)


def probe(path):
    command = [
        "ffprobe",
        "-v",
        "error",
        "-show_streams",
        "-show_chapters",
        "-show_format",
        "-of",
        "json",
        path,
    ]
    return json.loads(subprocess.check_output(command))


def validate_video(path, frames, shape=(1008, 1792), *, audio=False):
    info = probe(path)
    video = [s for s in info["streams"] if s["codec_type"] == "video"]
    sound = [s for s in info["streams"] if s["codec_type"] == "audio"]
    if len(video) != 1 or len(sound) != int(audio):
        raise ValueError(f"Unexpected streams in {path}")
    specs = video[0]
    if (
        (specs["width"], specs["height"]) != shape
        or specs["codec_name"] != "h264"
        or specs["pix_fmt"] != "yuv420p"
        or specs["r_frame_rate"] != f"{FPS}/1"
        or int(specs["nb_frames"]) != frames
        or abs(float(specs["duration"]) - frames / FPS) > 1 / FPS
    ):
        raise ValueError(f"Unexpected video size, clock or codec in {path}")
    if audio:
        track = sound[0]
        if (
            track["codec_name"] != "aac"
            or int(track["sample_rate"]) != RATE
            or track["channels"] != CHANNELS
            or abs(float(track["duration"]) - frames / FPS) > 1 / FPS
        ):
            raise ValueError(f"Missing or desynchronised stereo audio in {path}")
    return info


@contextmanager
def encoder(target, filters, *, crf=17):
    """Stream JPEGs to FFmpeg. Never promote a truncated segment."""
    args = [*FF, *IMAGE_INPUT, "-filter_threads", "3", "-vf", filters, *encode(crf), target]
    with subprocess.Popen(args, stdin=subprocess.PIPE) as proc:
        try:
            yield proc.stdin
        except BaseException:
            proc.kill()
            raise
        finally:
            proc.stdin.close()
        if proc.wait() != 0:
            raise subprocess.CalledProcessError(proc.returncode, args)


def cue(text, at, track=None, start=0):
    return {"name": text, "at": at, "track": track, "start": start}


def escape(text):
    if not text or "\n" in text or "\r" in text:
        raise ValueError(f"Invalid chapter title {text!r}")
    for char in "\\=;#":
        text = text.replace(char, "\\" + char)
    return text


def metadata(film, total, markers):
    if len(markers) != film["chapters"] or markers[0]["at"] != 0:
        raise ValueError(f"Invalid chapter list for {film['movie']}")
    lines = [";FFMETADATA1", "title=" + escape(TITLE + film["title"])]
    if film["id"] in CREDITS:
        lines.append("comment=" + escape(CREDITS[film["id"]]))
    for i, mark in enumerate(markers):
        start = mark["at"]
        end = markers[i + 1]["at"] if i + 1 < len(markers) else total
        if start >= end:
            raise ValueError(f"Overlapping chapter at {start}: {mark['name']}")
        lines.extend(
            (
                "[CHAPTER]",
                "TIMEBASE=1/1000",
                f"START={round(start * 1000 / FPS)}",
                f"END={round(end * 1000 / FPS)}",
                "title=" + escape(mark["name"]),
            )
        )
    return "\n".join(lines) + "\n"


def seek_markers(chapters, cuts, *, lamps=False):
    # Only chapter navigation moves past the dissolve and a one-frame seek
    # rounding margin. Keep both the picture cut and audio clock untouched.
    skip = 5 if lamps else 7
    return [dict(c, at=c["at"] + skip if c["at"] in cuts else c["at"]) for c in chapters]


# Delivery uses one frame per half-cycle. Leave the opening and closing
# sweeps outside the inspection window, including the short's six-pixel crop.
GLASS_FRAMES = 72


def pulse_count(levels, label):
    """Verify actual 15 Hz alternation, not just a 30 fps container."""
    if len(levels) != GLASS_FRAMES or FPS != 30:
        raise ValueError(f"{label}: incomplete engraving clock")
    ordered = sorted(levels)
    low, high = ordered[GLASS_FRAMES // 4], ordered[3 * GLASS_FRAMES // 4]
    lit = [level > (low + high) / 2 for level in levels]
    rises = sum(not a and b for a, b in zip(lit, lit[1:]))
    # At either starting phase, all 36 pairs should alternate. Allow a
    # couple of dropped captures, never a frozen patch or a 10 Hz run.
    matches = sum(value == (i % 2 == 0) for i, value in enumerate(lit))
    missed = min(matches, len(lit) - matches)
    freeze = any(len(set(lit[i:i + 5])) == 1 for i in range(len(lit) - 4))
    if high - low < 24 or not 33 <= rises <= 36 or missed > 3 or freeze:
        raise ValueError(
            f"{label}: expected 15 Hz engraving, got {rises} rises in 2.4s, "
            f"{missed} off-phase frames, contrast {high - low:.1f}"
        )
    return rises


def line_contrast(gray):
    """Brightest strokes against adjacent glass, insensitive to uniform flashes."""
    levels = sorted(gray)
    ink = len(levels) // 8
    return sum(levels[-ink:]) / ink - levels[len(levels) // 4]


def facial_filter(guide, crop_top):
    """Measure only the eyes and smile, away from the reels and lamps."""
    if "engraving" not in guide:
        raise ValueError("Missing engraved artwork bounds; repeat the capture")
    left, top, width, height = guide["engraving"]["rect"]
    # Artwork coordinates in src/light-guide-lines.ts, projected from the
    # recording's LCD bounds. The silent short trims six pixels at the top.
    x = round(left + width * 332 / 960)
    y = round(top + height * 203 / 540) - crop_top
    w, h = round(width * 216 / 960), round(height * 130 / 540)
    return f"crop={w}:{h}:{x}:{y},scale=96:64:flags=area,format=gray"


def read_levels(source, guide, count, crop_top=0):
    output = subprocess.check_output([
        *FF, *source, "-frames:v", str(count), "-vf", facial_filter(guide, crop_top),
        "-f", "rawvideo", "pipe:1",
    ])
    size = 96 * 64
    if len(output) != count * size:
        raise ValueError("Incomplete engraving frame sequence")
    return [line_contrast(output[i:i + size]) for i in range(0, len(output), size)]


def check_engraving(movie, guide, start, crop_top):
    levels = read_levels(["-ss", str(start + 0.25), "-i", movie], guide, GLASS_FRAMES, crop_top)
    label = f"{movie.name} {guide['kind']} at {start:.3f}s"
    rises = pulse_count(levels, label)
    print(f"{label}: engraving {rises} rises in 2.4s", flush=True)


def check_audio_peak(movie):
    """Check the delivered AAC, including overshoots between 48 kHz samples."""
    args = [*FF, "-i", movie, "-map", "0:a:0", "-ar", str(4 * RATE), "-ac", str(CHANNELS), "-f", "f32le", "pipe:1"]
    peak = 0.0
    with subprocess.Popen(args, stdout=subprocess.PIPE) as proc:
        while block := proc.stdout.read(256 * 1024):
            values = array("f", block)
            if sys.byteorder != "little":
                values.byteswap()
            peak = max(peak, max(values), -min(values))
    if proc.returncode:
        raise subprocess.CalledProcessError(proc.returncode, args)
    if not 0 < peak < 1:
        raise ValueError(f"{movie.name}: silent or overloaded soundtrack (4x peak {peak:.6f})")
    print(f"{movie.name}: 4x audio peak {peak:.6f}", flush=True)


def publish(work, out, key, video_input, total, chapters, *, cuts=(), events=(), shape=(1008, 1792), engravings=()):
    """Mux video, optional score and chapter track without writing any music files."""
    film = FILMS[key]
    silent = key == "lamps"
    markers = seek_markers(chapters, cuts, lamps=silent)
    meta = work / f"{key}.ffmeta"
    meta.write_text(metadata(film, total, markers), encoding="utf-8")
    inputs = list(video_input)
    output = ["-map", "0:v:0", "-c:v", "copy"]
    audio = None
    meta_index = "1"
    if not silent:
        tracks = score(chapters, events, total, FPS)
        samples = mix(total, FPS, tracks, events)
        if sys.byteorder != "little":
            samples.byteswap()
        audio = memoryview(samples).cast("B")
        inputs += ["-f", "f32le", "-ar", str(RATE), "-ac", str(CHANNELS), "-i", "pipe:0"]
        # Leave peak headroom for the simultaneous strike and announcement.
        limiter = (
            "aresample=192000,alimiter=limit=.73:level=0:latency=1,aresample=48000,volume=.795"
            if key in SERIES
            else "alimiter=limit=.875:level=0:latency=1"
        )
        output += ["-map", "1:a:0", "-af", limiter, "-c:a", "aac", "-b:a", "192k", "-ar", str(RATE)]
        meta_index = "2"
    else:
        output.append("-an")
    with TemporaryDirectory(dir=out, prefix=".mux-") as folder:
        target = Path(folder) / film["movie"]
        ff(
            *inputs,
            "-f",
            "ffmetadata",
            "-i",
            meta,
            *output,
            "-map_metadata",
            meta_index,
            "-map_chapters",
            meta_index,
            "-movflags",
            "+faststart",
            target,
            audio=audio,
        )
        info = validate_video(target, total, shape, audio=not silent)
        if key in SERIES:
            check_audio_peak(target)
        tags = info["format"]["tags"]
        if tags.get("title") != TITLE + film["title"] or (
            key in CREDITS and tags.get("comment") != CREDITS[key]
        ):
            raise ValueError(f"Missing title or credits in {film['movie']}")
        for mark, chapter in zip(markers, info["chapters"], strict=True):
            if (
                chapter["tags"]["title"] != mark["name"]
                or abs(float(chapter["start_time"]) - mark["at"] / FPS) > 0.001
            ):
                raise ValueError(f"Chapter changed during mux: {mark}")
        for guide, start in engravings:
            check_engraving(target, guide, start, 6 if silent else 0)
        target.replace(out / film["movie"])
    print(f"{film['movie']}: {total} frames, {len(markers)} chapters", flush=True)


def still(src, dst, *, frame=None, filters=None):
    args = ["-i", src]
    if frame is not None:
        args.extend(("-ss", str(frame / FPS)))
    if filters:
        args.extend(("-vf", filters))
    ff(*args, "-frames:v", "1", "-q:v", "2", "-update", "1", dst)
    if not dst.is_file() or dst.stat().st_size == 0:
        raise ValueError(f"No poster frame for {dst}")
