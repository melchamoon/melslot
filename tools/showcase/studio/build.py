"""Assemble the editable studio without depending on an earlier distribution."""

import argparse
import json
import subprocess
from hashlib import sha256
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from bake import JOBS, run_blender

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]

# Only these in-game illustrations and original compositions are distributable
# on their own. Never glob public/audio or include the game's sound banks.
ART = (
    "arcade night selection ready practice frets backstage session stage-red "
    "stage-blue encore rooftop clear solo wagakki-entry"
).split()
MUSIC = "normal chance songDrum songGuitar songDuo cz rush bonus legend upper finale".split()
SCORES = "challenge_music chance compose finale legend".split()


def track_list():
    """Read the game's actual tempo and title, including the three challenges."""
    source = (
        'import {tracks} from "./src/tracks.ts";console.log(JSON.stringify(tracks))'
    )
    tracks = json.loads(
        subprocess.check_output(["node", "--input-type=module", "-e", source], cwd=REPO)
    )
    usage = {
        "normal": "通常",
        "chance": "練習用原曲",
        "songDrum": "ドラム挑戦",
        "songGuitar": "ギター挑戦",
        "songDuo": "合奏挑戦",
        "cz": "セッション用原曲",
        "rush": "ST設定曲",
        "upper": "ST設定曲",
        "bonus": "ボーナス用原曲",
        "legend": "DUAL DRIVE用原曲",
        "finale": "フィナーレ",
    }
    title = (HERE / "README.txt").read_text(encoding="utf-8").splitlines()[0]
    lines = [title.removesuffix("制作スタジオ") + "オリジナル曲一覧", ""]
    for number, name in enumerate(MUSIC, 1):
        song, bpm = tracks[name]
        place = usage[name]
        lines.append(
            f"{number:02d}　{song}　{bpm} BPM　{place}　public/audio/{name}.mp3"
        )
    return "\n".join(lines) + "\n"


def sources():
    """Return (repository source, path inside studio/) pairs."""
    for pattern in (
        "README.txt",
        "bake.py",
        "stage/*.py",
        "cinema/*.cjs",
        "cinema/package.json",
        "cinema/package-lock.json",
        "cinema/frames.py",
    ):
        for path in sorted(HERE.glob(pattern)):
            yield path, path.relative_to(HERE)
    for name in ART:
        yield REPO / f"public/assets/{name}.jpg", Path(f"cinema/art/{name}.jpg")
    for name in MUSIC:
        song = Path(f"public/audio/{name}.mp3")
        yield REPO / song, Path("music") / song
    yield REPO / "src/challenge-score.ts", Path("music/src/challenge-score.ts")
    for name in SCORES:
        yield REPO / f"tools/{name}.py", Path(f"music/tools/{name}.py")


def stage(root):
    files = set()
    for source, path in sources():
        if (
            path in files
            or source.is_symlink()
            or not source.resolve().is_relative_to(REPO)
        ):
            raise ValueError(f"Duplicate or external studio source: {source}")
        files.add(path)
        target = root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    catalog = Path("music/TRACKS.txt")
    (root / catalog).write_text(track_list(), encoding="utf-8", newline="\n")
    files.add(catalog)
    for job, (_, _, scene, _frames, _cover) in JOBS.items():
        run_blender("--python", root / "bake.py", "--", job, workspace=root.parent)
        files.add(Path("scenes") / (scene + ".blend"))
    return sorted(files)


def archive(root, files, target):
    seen = {}
    with ZipFile(target, "w", compression=ZIP_DEFLATED) as output:
        for path in files:
            data = (root / path).read_bytes()
            digest = sha256(data).digest()
            if digest in seen:
                raise ValueError(f"Duplicate studio content: {path}, {seen[digest]}")
            seen[digest] = path
            # No local mtimes, absolute paths or editor metadata in the archive.
            info = ZipInfo("studio/" + path.as_posix())
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            output.writestr(info, data, compress_type=ZIP_DEFLATED)


def build(work, out):
    for directory in (work, out):
        if not directory.is_absolute():
            raise ValueError(f"Expected an absolute path: {directory}")
        directory.mkdir(parents=True, exist_ok=True)
    with (
        TemporaryDirectory(prefix="bake-", dir=work) as scratch,
        TemporaryDirectory(prefix="archive-", dir=out) as publish,
    ):
        root = Path(scratch) / "studio"
        files = stage(root)
        package = Path(publish) / "studio.zip"
        archive(root, files, package)
        # Keep the editable tree for inspection. The ZIP uses only this build's
        # explicit file list, even when the workspace was used for an earlier run.
        shutil.copytree(root, work / "studio", dirs_exist_ok=True)
        package.replace(out / package.name)
    print(f"studio.zip: {len(files)} files, {len(JOBS)} editable scenes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    parser.add_argument("out", type=Path)
    options = parser.parse_args()
    build(options.work, options.out)
