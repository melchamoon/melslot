"""Audit tracked assets using Git blob IDs. No game or media build required."""

from collections import defaultdict
from hashlib import sha1, sha256
from pathlib import Path, PurePosixPath
import subprocess
from unittest import TestCase, main

ROOT = Path(__file__).resolve().parents[1]
MEDIA = {
    ".mp3", ".wav", ".ogg", ".opus", ".aac", ".m4a", ".flac", ".aif", ".aiff",
    ".sfx", ".score", ".encore", ".parody", ".mp4", ".mov", ".m4v", ".webm", ".mkv",
    ".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif", ".svg", ".ico",
    ".woff", ".woff2", ".otf", ".ttf", ".blend", ".glb", ".zip",
}
AUDIO = {".mp3", ".wav", ".ogg", ".opus", ".aac", ".m4a", ".flac", ".aif", ".aiff", ".sfx", ".score", ".encore", ".parody"}
EMPTY = {algorithm(b"blob 0\0").hexdigest() for algorithm in (sha1, sha256)}


def problems(index: bytes):
    by_blob = defaultdict(list)
    issues = []
    for entry in index.split(b"\0"):
        if not entry:
            continue
        header, raw = entry.split(b"\t", 1)
        mode, blob, stage = header.decode("ascii").split()
        path = raw.decode("utf-8", "surrogateescape")
        if PurePosixPath(path).suffix.lower() in AUDIO or path.startswith(("standalone/", "public/audio/")) or (
            path.startswith("assets/source/") and path != "assets/source/README.md"
        ):
            issues.append(f"Generated or private file is tracked: {path}")
        if stage == "0" and mode.startswith("100") and blob not in EMPTY:
            by_blob[blob].append(path)
    for names in by_blob.values():
        if len(names) > 1 and any(PurePosixPath(name).suffix.lower() in MEDIA for name in names):
            issues.append("Same asset tracked under multiple names: " + ", ".join(names))
    return issues


class SourceTests(TestCase):
    def test_tracked_assets(self):
        index = subprocess.check_output(["git", "ls-files", "--stage", "-z"], cwd=ROOT)
        self.assertTrue(index, "Expected a complete Git checkout")
        self.assertEqual(problems(index), [])

    def test_private_audio(self):
        for path in ("public/audio/new.bin", "assets/bonus.encore", "assets/stage.score", "assets/basic.sfx",
                     "assets/shop.parody", "assets/cabinet.sfx", "song.MP3"):
            with self.subTest(path=path):
                self.assertIn(path, problems(f"100644 hash 0\t{path}\0".encode())[0])

    def test_media_duplicates_even_with_a_renamed_extension(self):
        index = b"100644 hash 0\tpublic/a.MP4\000100755 hash 0\ttools/sample copy.bin\0"
        found = problems(index)
        self.assertEqual(len(found), 1)
        self.assertIn("public/a.MP4", found[0])
        self.assertIn("tools/sample copy.bin", found[0])

    def test_empty_files_and_repeated_text_are_not_assets(self):
        index = "".join(f"100644 text 0\t{p}\0" for p in ("a.txt", "b.txt", "assets/source/README.md"))
        for blob in EMPTY:
            index += f"100644 {blob} 0\tx.jpg\000100644 {blob} 0\ty.jpg\0"
        self.assertEqual(problems(index.encode()), [])

    def test_private_and_generated_paths_even_for_symlinks(self):
        for path in ("assets/source/se/sample.wav", "assets/source/test.txt", "standalone/index.html"):
            with self.subTest(path=path):
                self.assertIn(path, problems(f"120000 link 0\t{path}\0".encode())[0])


if __name__ == "__main__":
    main()
