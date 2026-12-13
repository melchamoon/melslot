"""Optional Blender → PNG → H.264 pipeline for the five silent stage scenes."""

from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent))
from bake import JOBS, run_blender


def export(name):
    module, angle, scene, num, _cover = JOBS[name]
    if angle is not None:
        pattern = f"sessions/{angle}_###"
        clip = "stage-" + name
    else:
        pattern = f"{module}/####"
        clip = "legend" if module == "concert" else None
    file = ROOT.parent / "scenes" / (scene + ".blend")
    target = ROOT / "frames" / pattern
    target.parent.mkdir(parents=True, exist_ok=True)
    run_blender(file, "-o", target, "-F", "PNG", "-a")
    path = str(target).replace("####", "%04d").replace("###", "%03d") + ".png"
    if not clip:
        return
    (ROOT / "rendered").mkdir(exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-v",
            "error",
            "-y",
            "-framerate",
            "30",
            "-start_number",
            "1",
            "-i",
            path,
            "-frames:v",
            str(num),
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
            ROOT / "rendered" / (clip + ".mp4"),
        ],
        check=True,
    )


if __name__ == "__main__":
    if not sys.argv[1:] or any(name not in JOBS for name in sys.argv[1:]):
        raise SystemExit("python3 frames.py drum guitar duo highfive duet")
    for name in sys.argv[1:]:
        export(name)
