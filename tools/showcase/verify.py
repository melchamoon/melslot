"""Verify an existing standalone release without extracting or playing anything."""

import argparse
import json
import subprocess
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
CATALOG = json.loads((HERE / "release.json").read_text(encoding="utf-8"))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def same_bytes(archive, entry, path):
    """Compare streamed bytes, including the ZIP CRC, even for large MP4s."""
    with archive.open(entry) as packaged, path.open("rb") as loose:
        while True:
            block = packaged.read(1024 * 1024)
            require(block == loose.read(1024 * 1024), f"{entry} が元ファイルと異なります")
            if not block:
                break


def verify_kit(path):
    with ZipFile(path) as studio:
        names = studio.namelist()
        require(len(names) == len(set(names)), "studio.zip に重複した名前があります")
        require(sum(name.endswith(".blend") for name in names) == 5, "制作キットの .blend は 5 点必要です")
        for name in names:
            member = PurePosixPath(name)
            require(name.startswith("studio/") and ".." not in member.parts and "\\" not in name, f"不正な収録先: {name}")
            require(
                "source" not in member.parts and member.suffix.lower() not in {".wav", ".encore", ".sfx", ".score", ".opus", ".ogg"},
                f"配布対象外の音源: {name}",
            )
            if member.suffix.lower() == ".mp3":
                public = HERE.parents[1] / "public" / "audio" / member.name
                require(name == "studio/music/public/audio/" + member.name and public.is_file(), f"配布対象外の音源: {name}")
        require(studio.testzip() is None, "制作キットに破損したファイルがあります")


def verify_movie(out, film):
    path = out / film["movie"]
    probe = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_chapters", "-show_entries", "stream=codec_type,codec_name",
        "-print_format", "json", str(path)
    ])
    info = json.loads(probe)
    streams = info["streams"]
    video = [s["codec_name"] for s in streams if s["codec_type"] == "video"]
    audio = [s["codec_name"] for s in streams if s["codec_type"] == "audio"]
    require(video == ["h264"], f"{path.name}: H.264 映像が必要です")
    require(audio == ([] if film["id"] == "lamps" else ["aac"]), f"{path.name}: 音声構成が一致しません")
    chapters = info["chapters"]
    require(len(chapters) == film["chapters"], f"{path.name}: 章数が一致しません")
    previous = -1
    for chapter in chapters:
        start = int(chapter["start"])
        title = chapter.get("tags", {}).get("title", "").strip()
        require(title and start > previous and int(chapter["end"]) > start, f"{path.name}: 章名または時刻が不正です")
        previous = start
    return len(chapters)


def verify(out):
    movies = CATALOG["films"]
    names = [CATALOG["game"], CATALOG["studio"], *CATALOG["menu"]]
    for film in movies:
        names.extend([film["movie"], film["poster"]])
    archive = CATALOG["archive"]
    for name in [*names, archive]:
        path = out / name
        require(path.is_file() and not path.is_symlink() and path.stat().st_size > 0, f"未生成または不正: {name}")
    verify_kit(out / CATALOG["studio"])
    chapters = sum(verify_movie(out, film) for film in movies)
    with ZipFile(out / archive) as pack:
        expected = {"MEL-SLOT/" + name: out / name for name in names}
        require(sorted(pack.namelist()) == sorted(expected), "配布 ZIP と収録リストが一致しません")
        for entry, path in expected.items():
            same_bytes(pack, entry, path)
    print(f"検査完了　{archive} 収録 {len(names)} 点、動画 {len(movies)} 本、全 {chapters} 章")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    verify(parser.parse_args().output.resolve())
