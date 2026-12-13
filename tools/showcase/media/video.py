"""Video assembly, embedded chapters and checks shared by all four films."""

import json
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
CREDITS = " / ".join([*LABELS["credit_lines"].splitlines(), LABELS["sound_source"]])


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
    if film["id"] in SERIES:
        lines.append("comment=" + escape(CREDITS))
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


def publish(work, out, key, video_input, total, chapters, *, cuts=(), events=(), shape=(1008, 1792)):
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
        tags = info["format"]["tags"]
        if tags.get("title") != TITLE + film["title"] or (
            key in SERIES and tags.get("comment") != CREDITS
        ):
            raise ValueError(f"Missing title or credits in {film['movie']}")
        for mark, chapter in zip(markers, info["chapters"], strict=True):
            if (
                chapter["tags"]["title"] != mark["name"]
                or abs(float(chapter["start_time"]) - mark["at"] / FPS) > 0.001
            ):
                raise ValueError(f"Chapter changed during mux: {mark}")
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
