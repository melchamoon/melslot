"""Rebuild the four showcase films from silent captures and repository assets."""

import argparse
import shutil
import subprocess
from pathlib import Path
from statistics import mean

from banks import PUBLIC
from segments import LAMPS, LEAD, Capture, sequence
from video import FF, FILMS, FLAT, FPS, MASK, SERIES, cue, encode, encoder, ff, publish, still


def live(work, out):
    # The encore starts after the 40-frame transition baked into the game cut.
    inputs = []
    for asset in ("stage-drum", "stage-guitar", "stage-duo", "legend", "episode"):
        inputs += ["-i", PUBLIC / "assets" / f"{asset}.mp4"]
    concat = (
        "[4:v]trim=start_frame=40,setpts=PTS-STARTPTS[encore];"
        "[0:v][1:v][2:v][3:v][encore]concat=n=5:v=1:a=0[v]"
    )
    silent = work / "live-silent.mp4"
    ff(*inputs, "-filter_complex", concat, "-map", "[v]", *encode(), silent)
    chapters = [
        cue("ドラムソロ", 0, "bonus"),
        cue("ギターソロ", 120),
        cue("二人のセッション", 240),
        cue("ステージの共演", 360, "driveBonus"),
        cue("ハイタッチ", 660, "bonus", 40 / FPS),
    ]
    publish(work, out, "live", ["-i", silent], 860, chapters, shape=(960, 540))
    still(
        silent,
        out / FILMS["live"]["poster"],
        frame=324,
        filters="scale=960:540:in_color_matrix=bt709:out_color_matrix=bt601",
    )


def flower_frame(video, guide):
    """Select a visibly lit flower, not an arbitrary phase of the 10 Hz flash."""
    left, top, width, height = 192, 708, 624, 300
    factor = guide["viewport"][2]
    samples = {"7": [], "0": []}
    for symbol, x, y, w, h, *_ in guide["cells"]:
        # Sample both sides of the printed symbol, clear of the artwork.
        for dx in (0.052, 0.925):
            for row in range(round((y + 0.36 * h) * factor), round((y + 0.64 * h) * factor)):
                for col in range(round((x + dx * w) * factor), round((x + (dx + 0.022) * w) * factor)):
                    cx, cy = col - left, row - top - 6
                    if not (0 <= cx < width and 0 <= cy < height):
                        raise ValueError("Reel cell outside the guide camera")
                    samples[symbol].append(cy * width + cx)
    start = round((guide["landed"] - guide["time"] + LEAD) * FPS) + 6
    cmd = [
        *FF,
        "-ss",
        str(start / FPS),
        "-i",
        video,
        "-frames:v",
        "7",
        "-vf",
        f"crop={width}:{height}:{left}:{top},format=gray",
        "-f",
        "rawvideo",
        "pipe:1",
    ]
    pixels = subprocess.check_output(cmd)
    size = width * height

    def contrast(frame):
        flowers, sevens = (
            mean(pixels[frame * size + i] for i in samples[symbol]) for symbol in ("7", "0")
        )
        return flowers - sevens

    return start + max(range(7), key=contrast)


def lamps(work, out):
    captures = {}
    engravings = []
    chapters = []
    filters = [MASK + "crop=1008:1368:0:6", FLAT]
    frames = 0
    cuts = []
    for color, source, label in LAMPS:
        if source not in captures:
            captures[source] = Capture(work, source)
            captures[source].compress()
        if frames:
            cuts.append(frames)
            filters.extend(
                [
                    f"fade=out:s={frames - 4}:n=4:color=0x100e1f:enable='between(n,{frames - 4},{frames - 1})'",
                    f"fade=in:s={frames}:n=4:color=0x100e1f:enable='between(n,{frames},{frames + 4})'",
                ]
            )
        chapters.append(cue(label, frames))
        guide, count = captures[source].lights[color]
        engravings.append((guide, frames / FPS + LEAD))
        frames += count
    silent = work / "lamps-silent.mp4"
    with encoder(silent, ",".join(filters), crf=15) as stream:
        for color, *_ in LAMPS:
            with (work / f"lamp-{color}.mjpeg").open("rb") as clip:
                shutil.copyfileobj(clip, stream)
    publish(
        work, out, "lamps", ["-i", silent], frames, chapters,
        cuts=cuts, shape=(1008, 1368), engravings=engravings,
    )
    silver, _ = captures["intro"].lights["silver"]
    still(silent, out / FILMS["lamps"]["poster"], frame=flower_frame(silent, silver))


def main():
    parts = [name for sequence in SERIES.values() for name in sequence]
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "work", type=Path, help="scratch directory containing hd-<segment>/capture.json and JPEGs"
    )
    cli.add_argument("out", type=Path, help="flat output directory for the MP4s and posters")
    cli.add_argument("action", choices=[*parts, *FILMS, "all"])
    args = cli.parse_args()
    work, out = args.work.resolve(), args.out.resolve()
    if work == out:
        cli.error("Keep the capture directory separate from the distribution folder")
    work.mkdir(exist_ok=True, parents=True)
    out.mkdir(exist_ok=True, parents=True)
    if args.action in parts:
        Capture(work, args.action).compress(reuse=False)
        return
    for key in FILMS if args.action == "all" else (args.action,):
        if key == "live":
            live(work, out)
        elif key == "lamps":
            lamps(work, out)
        else:
            sequence(work, out, key)


if __name__ == "__main__":
    main()
