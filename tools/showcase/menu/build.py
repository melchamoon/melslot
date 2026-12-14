"""Generate the offline viewer and, optionally, the 16-file release archive."""

import argparse
import json
import shutil
import subprocess
from fractions import Fraction
from html import escape
from pathlib import Path
from string import Template
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

from credits import game_labels

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RELEASE = json.loads((HERE.parent / "release.json").read_text(encoding="utf-8"))


def revision() -> str:
    # A source archive without its .git directory may be inside another repo.
    if not (ROOT / ".git").exists() or not shutil.which("git"):
        return "不明（Git の履歴なし）"
    return subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, encoding="utf-8"
    ).strip()


def timeline(metadata: dict, name: str, expected: int) -> tuple:
    (stream,) = metadata["streams"]
    fps = Fraction(stream["avg_frame_rate"])
    duration = Fraction(stream["duration"])
    frames = int(stream["nb_frames"])
    if fps <= 0 or frames < 1 or abs(duration * fps - frames) > 1:
        raise ValueError(f"{name}: inconsistent video duration and frame count")
    entries = []
    for chapter in metadata.get("chapters", []):
        # MP4 chapter marks are normally rounded to milliseconds.
        frame = round(Fraction(chapter["start_time"]) * fps)
        title = chapter.get("tags", {}).get("title", "").strip()
        if (
            not title
            or not 0 <= frame < frames
            or (entries and frame <= entries[-1][0])
        ):
            raise ValueError(f"{name}: invalid chapter {len(entries) + 1}")
        entries.append((frame, title))
    if len(entries) != expected or entries[0][0] != 0:
        raise ValueError(f"{name}: expected {expected} chapters, starting at frame 0")
    minutes, seconds = divmod(round(duration), 60)
    return entries, float(fps), f"{minutes:02}:{seconds:02}"


def probe(path: Path, chapters: int) -> tuple:
    raw = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=duration,nb_frames,avg_frame_rate:chapter=start_time:chapter_tags=title",
            "-of",
            "json",
            str(path),
        ]
    )
    return timeline(json.loads(raw), path.name, chapters)


def script_data(value: dict) -> str:
    # Chapter names come from MP4 tags, not JavaScript source.
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace(
        "<", r"\u003c"
    )


def guide_marks(chapters: dict) -> dict:
    """Take the guide's numbered directions from the actual chapter list."""
    (duet,) = [
        n
        for n, (_, title) in enumerate(chapters["highlights"], 1)
        if "DUAL BONUS" in title
    ]
    marks = {"duet": str(duet)}
    # The guide takes users to the draw just before each seven appears.
    play = chapters["play"]
    for key, kind in (
        ("double", "W BONUS"),
        ("red", "BIG BONUS"),
        ("blue", "SKY HIGH BONUS"),
    ):
        (draw,) = [
            i
            for i in range(1, len(play))
            if play[i - 1][1].startswith("LIVE JUDGE") and kind in play[i][1]
        ]
        marks[key] = str(draw)
    return marks


def render(out: Path, stage: Path):
    labels = game_labels()
    labels.update(
        game=RELEASE["game"],
        studio=RELEASE["studio"],
        revision=revision(),
        studio_size=f"{(out / RELEASE['studio']).stat().st_size / 1_000_000:.1f}",
    )
    views = {"game": [labels["game_title"], labels["game"]]}
    chapters = {}
    for film in RELEASE["films"]:
        key = film["id"]
        movie, title, poster = film["movie"], film["title"], film["poster"]
        entries, fps, duration = probe(out / movie, film["chapters"])
        chapters[key] = entries
        views[key] = [
            title + ("（無音）" if key == "lamps" else ""),
            movie,
            poster,
            fps,
        ]
        labels.update(
            {
                f"{key}_movie": movie,
                f"{key}_poster": poster,
                f"{key}_title": title,
                f"{key}_duration": duration,
                f"{key}_count": str(len(entries)),
            }
        )
    labels["total"] = str(sum(map(len, chapters.values())))
    labels.update(guide_marks(chapters))
    html = {key: escape(value) for key, value in labels.items()}
    for key in ("credit_lines", "bonus_lines"):
        html[key] = "\n          ".join(
            f"<span>{escape(line)}</span>" for line in labels[key].splitlines()
        )
    html.update(views=script_data(views), chapters=script_data(chapters))
    for name in RELEASE["menu"]:
        if name in ("dela.woff2", "OFL.txt"):
            shutil.copyfile(ROOT / "public/fonts" / name, stage / name)
        elif name.endswith(".css"):
            shutil.copyfile(HERE / name, stage / name)
        else:
            template = Template((HERE / name).read_text(encoding="utf-8"))
            text = template.substitute(html if name.endswith(".html") else labels)
            (stage / name).write_text(text, encoding="utf-8", newline="\n")


def archive(stage: Path, files: dict[str, Path]):
    # Fixed names and timestamps. Never include other standalone/ contents.
    with ZipFile(stage / RELEASE["archive"], "x") as pack:
        for name, path in sorted(files.items()):
            item = ZipInfo("MEL-SLOT/" + name)
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            item.compress_type = (
                ZIP_DEFLATED if path.suffix in (".css", ".html", ".txt") else ZIP_STORED
            )
            with path.open("rb") as src, pack.open(item, "w") as dest:
                shutil.copyfileobj(src, dest, 1024 * 1024)


def publish(out: Path, stage: Path, names: list[str]):
    # Keep the previous menu if publishing any of the generated files fails.
    # A failed rollback must never lose a backup to the staging cleanup.
    old = stage.with_suffix(".previous")
    old.mkdir()
    moved = []
    try:
        for name in names:
            if (out / name).exists():
                (out / name).replace(old / name)
            moved.append(name)
            (stage / name).replace(out / name)
    except BaseException:
        failures = []
        for name in reversed(moved):
            try:
                if (old / name).exists():
                    (old / name).replace(out / name)
                else:
                    (out / name).unlink(missing_ok=True)
            except OSError as error:
                failures.append(error)
        if failures:
            raise OSError(f"Recover the previous release from {old}") from failures[0]
        old.rmdir()
        raise
    shutil.rmtree(old)


def build(out: Path, pack: bool):
    if not out.is_absolute() or not out.is_dir() or out.is_symlink():
        raise ValueError("Specify the absolute path of an existing output directory")
    if out.resolve() in (ROOT, HERE):
        raise ValueError("Use an output directory separate from the source files")
    inputs = [RELEASE["studio"]]
    for film in RELEASE["films"]:
        inputs.extend((film["movie"], film["poster"]))
    generated = list(RELEASE["menu"])
    if pack:
        inputs.append(RELEASE["game"])
        generated.append(RELEASE["archive"])
    names = inputs + generated
    if len(names) != len(set(names)) or any(
        Path(n).name != n or n == ".." for n in names
    ):
        raise ValueError("Invalid release filenames")
    for name in names:
        path = out / name
        if path.is_symlink() or (path.exists() and not path.is_file()):
            raise ValueError(f"Not a regular file: {path}")
        if name in inputs and (not path.exists() or not path.stat().st_size):
            raise ValueError(f"Missing or empty input: {path}")
    with TemporaryDirectory(prefix=".menu-", dir=out) as tmp:
        stage = Path(tmp)
        render(out, stage)
        if pack:
            files = {name: out / name for name in inputs}
            files.update({name: stage / name for name in RELEASE["menu"]})
            archive(stage, files)
        publish(out, stage, generated)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "out",
        type=Path,
        help="Absolute directory containing the finished movies, posters and studio archive",
    )
    parser.add_argument(
        "--zip", action="store_true", help="Include the game in a complete offline ZIP"
    )
    args = parser.parse_args()
    try:
        build(args.out, args.zip)
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"menu: {error}\n")
