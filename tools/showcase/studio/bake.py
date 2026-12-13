"""Create one of the five editable scenes from just the local Python modules."""

import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent

# Entry module, loop camera (None for linear scenes), scene name, frames, cover.
JOBS = {
    "drum": ("session", 0, "01-Drum", 120, 14),
    "guitar": ("session", 1, "02-Guitar", 120, 56),
    "duo": ("session", 2, "03-Session", 120, 89),
    "highfive": ("highfive", None, "04-HighFive", 200, 81),
    "duet": ("concert", None, "05-Concert", 300, 228),
}


def run_blender(*args, workspace=None):
    """Start a silent Blender with an isolated user directory, even for renders."""
    blender = os.environ.get("BLENDER") or shutil.which("blender")
    if not blender:
        blender = "/Applications/Blender.app/Contents/MacOS/Blender"
    if not shutil.which(blender):
        raise FileNotFoundError("Set BLENDER to a Blender 5.3+ executable.")
    env = {
        k: v for k, v in os.environ.items() if not k.startswith(("BLENDER_", "PYTHON"))
    }
    with TemporaryDirectory(prefix="blender-", dir=workspace) as profile:
        env["BLENDER_USER_RESOURCES"] = profile
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        subprocess.run(
            [
                blender,
                "--background",
                "--factory-startup",
                "--disable-autoexec",
                "--offline-mode",
                "-noaudio",
                "--python-exit-code",
                "1",
                *args,
            ],
            env=env,
            check=True,
        )


def bake(job):
    import bpy

    module, angle, output, length, cover = JOBS[job]
    status = {}

    def capture_pose():
        """Record a series only once the property actually starts moving."""
        scene = bpy.context.scene
        frame = scene.frame_current
        for obj in scene.objects:
            orientation = (
                "rotation_quaternion"
                if obj.rotation_mode == "QUATERNION"
                else "rotation_euler"
            )
            props = [
                (obj, path)
                for path in ("location", "scale", orientation, "hide_render")
            ]
            if obj.type == "LIGHT":
                props.append((obj.data, "energy"))
            if obj.type == "CAMERA":
                props.append((obj.data, "lens"))
            for target, prop in props:
                value = getattr(target, prop)
                if not isinstance(value, (float, int, bool)):
                    value = tuple(value)
                key = (target, prop)
                if key not in status:
                    assert frame == 1
                    status[key] = (value, None)
                    continue
                first, series = status[key]
                if series is None:
                    if first == value:
                        continue
                    series = [first] * (frame - 1)
                    status[key] = (first, series)
                series.append(value)

    def insert(track, target, prop):
        """Keep both ends of a hold, but skip redundant keyframes in between."""
        for i, value in enumerate(track):
            if 0 < i < len(track) - 1 and track[i - 1] == value == track[i + 1]:
                continue
            setattr(target, prop, value)
            target.keyframe_insert(prop, frame=i + 1)

    def build(name):
        path = ROOT / "stage" / (name + ".py")
        exec(compile(path.read_text(), str(path), "exec"), env)

    env = {
        "__file__": str(ROOT / "stage" / (module + ".py")),
        "capture_pose": capture_pose,
        "camera_angle": angle,
        "build": build,
    }
    build(module)
    scene = bpy.context.scene
    assert scene.frame_current == length and scene.camera is not None
    assert not any(obj.type == "FONT" for obj in scene.objects)
    scene.frame_start = 1
    scene.frame_end = length
    scene.render.fps = 30
    scene.render.fps_base = 1
    scene.render.filepath = "//out/" + output + "-"
    scene.name = output
    changes = 0
    for (item, prop), (first, series) in status.items():
        if series is None:
            if prop == "hide_render" and first:
                item.hide_viewport = True
            continue
        assert len(series) == length
        insert(series, item, prop)
        if prop == "hide_render":
            insert(series, item, "hide_viewport")
        changes += 1
    assert changes > 20
    scene.frame_set(cover)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = "CAMERA"
            view.shading.color_type = "MATERIAL"
    bpy.ops.file.pack_all()
    if bpy.utils.blend_paths(absolute=False, packed=False):
        raise ValueError(f"{output} has unpacked dependencies")
    bpy.context.preferences.filepaths.save_version = 0
    (ROOT / "scenes").mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(
        filepath=str(ROOT / "scenes" / (output + ".blend")),
        compress=True,
        relative_remap=True,
    )
    print(
        f"Saved {output} with {length} frames, {len(scene.objects)} objects and {changes} animated properties."
    )


if __name__ == "__main__":
    if "--" not in sys.argv or sys.argv[-1] not in JOBS:
        raise ValueError("Run Blender with -- " + " | ".join(JOBS))
    bake(sys.argv[-1])
