"""Small offline tests. No browser, video encoder or real release files required."""

import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import patch
from zipfile import ZipFile

import build


def metadata(count, playing_duet=False):
    chapters = [
        {
            "start_time": f"{index * 3:.3f}",
            "tags": {"title": f"章{index + 1}"},
        }
        for index in range(count)
    ]
    chapters[0]["tags"]["title"] = "先頭</script><x>"
    if playing_duet:
        chapters[8]["tags"]["title"] = "DUAL BONUS"
    return {
        "streams": [
            {
                "duration": str(count * 3),
                "nb_frames": str(count * 3 * 24),
                "avg_frame_rate": "24/1",
            }
        ],
        "chapters": chapters,
    }


def movie_probe(path, count):
    data = metadata(count, path.name == "highlights.mp4")
    if path.name == "play.mp4":
        for i, label in enumerate(("W BONUS", "BIG BONUS", "SKY BONUS"), 1):
            data["chapters"][2 * i - 1]["tags"]["title"] = "LIVE JUDGE"
            data["chapters"][2 * i]["tags"]["title"] = label
    return build.timeline(data, path.name, count)


class SourceArchiveTests(TestCase):
    def test_without_git_metadata_never_read_the_enclosing_repo_sha(self):
        with (
            TemporaryDirectory() as folder,
            patch.object(build, "ROOT", Path(folder)),
            patch.object(build.subprocess, "check_output") as run,
        ):
            self.assertIn("不明", build.revision())
            run.assert_not_called()


class MenuTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.out = Path(folder.name).resolve()
        self.release = build.RELEASE
        self.media = [self.release["studio"]]
        for film in self.release["films"]:
            self.media.extend([film["movie"], film["poster"]])
        for name in self.media:
            (self.out / name).write_bytes(b"input")
        for target, options in [
            ("probe", {"side_effect": movie_probe}),
            ("revision", {"return_value": "a" * 40}),
        ]:
            hook = patch.object(build, target, **options)
            hook.start()
            self.addCleanup(hook.stop)

    def test_menu_follows_video_chapters_and_game_assets_without_game_html(self):
        build.build(self.out, pack=False)
        page = (self.out / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("</script><x>", page)
        views = json.loads(re.search(r"const views = (.*);", page)[1])
        chapters = json.loads(re.search(r"const chapters = (.*);", page)[1])
        self.assertEqual(set(chapters), {"highlights", "play", "lamps"})
        self.assertEqual(sum(map(len, chapters.values())), 55)
        self.assertEqual(views["play"][3], 24)
        self.assertEqual(chapters["play"][0][1], "先頭</script><x>")
        self.assertEqual(chapters["highlights"][8], [576, "DUAL BONUS"])
        self.assertIn("02:03", page)
        for name in ["README.txt", "commits.txt"]:
            text = (self.out / name).read_text(encoding="utf-8")
            self.assertIn("本体の版　" + "a" * 40, text)
            self.assertIn("第9章", text)
        guide = (self.out / "README.txt").read_text(encoding="utf-8")
        self.assertIn("第2章からW BONUS、第4章から赤7、第6章から青7", guide)
        for text in [page, guide]:
            self.assertNotIn("melzon", text.lower())
            for credit in ("赤7シングル　明日を照らそう", "青7　空へ解き放て",
                           "赤7ダブル・DUAL BONUS　最高のスリルを抱きしめて",
                           "プロローグBONUS　終焉の薔薇",
                           "BGM：hitoshi by Senses Circuit　DUAL DRIVE　The BigFour"):
                self.assertEqual(text.count(credit), 1)
            self.assertIn("効果音：hitoshi by Senses Circuit", text)
            self.assertIn("BGM：TAZ by Senses Circuit", text)
            self.assertIn("https://www.senses-circuit.com/", text)
        self.assertIn("書体：Dela Gothic One", guide)
        for name in ["dela.woff2", "OFL.txt"]:
            self.assertEqual(
                (self.out / name).read_bytes(),
                (build.ROOT / "public/fonts" / name).read_bytes(),
            )
        self.assertFalse((self.out / self.release["archive"]).exists())

    def test_zip_includes_only_release_files_even_when_rebuilt(self):
        game = self.release["game"]
        (self.out / game).write_bytes(b"offline")
        private = self.out / "personal-save.json"
        private.write_bytes(b"private")
        build.build(self.out, pack=True)
        archive = self.out / self.release["archive"]
        with ZipFile(archive) as package:
            wanted = [game, *self.media, *self.release["menu"]]
            self.assertEqual(len(wanted), 14)
            self.assertCountEqual(
                package.namelist(), ["MEL-SLOT/" + name for name in wanted]
            )
            for name in wanted:
                self.assertEqual(
                    package.read("MEL-SLOT/" + name), (self.out / name).read_bytes()
                )
        prior = archive.read_bytes()
        build.build(self.out, pack=True)
        self.assertEqual(archive.read_bytes(), prior)
        self.assertEqual(private.read_bytes(), b"private")

    def test_invalid_input_and_failed_publish_leave_existing_menu_intact(self):
        for name in self.release["menu"]:
            (self.out / name).write_bytes(b"old")
        with self.assertRaises(ValueError):
            build.build(self.out, pack=True)
        with (
            patch.object(build, "probe", side_effect=ValueError("broken video")),
            self.assertRaises(ValueError),
        ):
            build.build(self.out, pack=False)
        original = Path.replace

        def refuse_new_css(source, target):
            if (
                source.name == "menu.css"
                and target.parent == self.out
                and not source.parent.name.endswith(".previous")
            ):
                raise PermissionError("simulated publish failure")
            return original(source, target)

        with (
            patch.object(Path, "replace", refuse_new_css),
            self.assertRaises(PermissionError),
        ):
            build.build(self.out, pack=False)
        for name in self.release["menu"]:
            self.assertEqual((self.out / name).read_bytes(), b"old")

    def test_symbolic_links_cannot_add_private_data_to_zip(self):
        private = self.out / "private"
        private.write_bytes(b"private")
        (self.out / self.release["game"]).symlink_to(private)
        with self.assertRaises(ValueError):
            build.build(self.out, pack=True)
        self.assertFalse((self.out / self.release["archive"]).exists())

    def test_missing_overlapping_or_empty_chapters_are_rejected(self):
        for value in ["missing", "overlap", "empty", "past-end"]:
            info = metadata(2)
            last = info["chapters"][-1]
            if value == "missing":
                info["chapters"].pop()
            elif value == "empty":
                last["tags"]["title"] = " "
            else:
                last["start_time"] = "0" if value == "overlap" else "6"
            with self.subTest(value=value), self.assertRaises(ValueError):
                build.timeline(info, "invalid.mp4", 2)


if __name__ == "__main__":
    main()
