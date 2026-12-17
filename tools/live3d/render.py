"""Render the three silent 3D live loops into the game's movie, still and poster."""

from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from bake import JOBS, ROOT, run_blender

REPO = ROOT.parents[1]
# Frame shown on each poster before the movie starts.
POSTER = {"drum": 95, "guitar": 63, "duo": 95}
QUIET = ["ffmpeg", "-hide_banner", "-v", "error", "-y"]


def render(name):
    """Bake the scene from stage/ and render every frame as a PNG."""
    run_blender("--python", ROOT / "bake.py", "--", name)
    scene = JOBS[name][2]
    target = ROOT / "frames" / name / "###"
    target.parent.mkdir(parents=True, exist_ok=True)
    run_blender(ROOT / "scenes" / (scene + ".blend"), "-o", target, "-F", "PNG", "-a")


def encode(name):
    """Write public/assets/stage-*.mp4 and .webp and public/posters/stage-*.jpg."""
    frames = ROOT / "frames" / name
    clip = "stage-" + name
    movie = REPO / "public" / "assets" / (clip + ".mp4")
    still = REPO / "public" / "assets" / (clip + ".webp")
    poster = REPO / "public" / "posters" / (clip + ".jpg")
    subprocess.run(
        [
            *QUIET,
            "-framerate",
            "30",
            "-start_number",
            "1",
            "-i",
            frames / "%03d.png",
            "-frames:v",
            str(JOBS[name][3]),
            "-vf",
            "scale=960:540:flags=lanczos:out_color_matrix=bt709,format=yuv420p",
            "-an",
            "-c:v",
            "libx264",
            "-crf",
            "20",
            "-preset",
            "slow",
            "-g",
            "30",
            "-color_primaries",
            "bt709",
            "-colorspace",
            "bt709",
            "-color_trc",
            "bt709",
            "-movflags",
            "+faststart",
            movie,
        ],
        check=True,
    )
    with TemporaryDirectory() as scratch:
        first = Path(scratch) / "first.png"
        subprocess.run(
            [*QUIET, "-i", frames / "001.png", "-vf", "scale=960:540:flags=lanczos", first],
            check=True,
        )
        subprocess.run(["cwebp", "-quiet", "-q", "90", first, "-o", still], check=True)
    subprocess.run(
        [
            *QUIET,
            "-i",
            frames / f"{POSTER[name]:03d}.png",
            "-vf",
            "scale=520:292:flags=lanczos",
            "-q:v",
            "2",
            "-frames:v",
            "1",
            poster,
        ],
        check=True,
    )


if __name__ == "__main__":
    if not sys.argv[1:] or any(name not in JOBS for name in sys.argv[1:]):
        raise SystemExit("python3 tools/live3d/render.py drum guitar duo")
    for name in sys.argv[1:]:
        render(name)
        encode(name)
