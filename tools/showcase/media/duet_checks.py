"""DUAL DRIVE soundtrack tests, using only in-memory observations and marker signals."""

from array import array
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch

from banks import CHANNELS, RATE, STAGE
from duet import gain_result
from render import live
from segments import recorded_chapters
from soundtrack import draw_cues, mix, score, timeline
from video import CREDITS, FILMS, FPS, metadata


def duet_capture():
    # Keep both music changes off the frame grid. The last DRIVE addition
    # is small, even though the total on the seventh lamp is well over 100.
    shot = dict(zero=2, effects=[], chapters=[], draws=[], guides=[])
    shot["chapters"].append(dict(name="確定", bgm="notice", time=2))
    total = 0
    for i, added in enumerate((0, 100, 100, 300, 50, 100, 150, 500, 30, 100, 0)):
        at = 2.131 + i * 0.714 + (4.6 if i > 1 else 0)
        stops = [at + (4 if i == 1 else 0) + t for t in (0.12, 0.265, 0.44)]
        if i == 0:
            shot["effects"].append(dict(key="jackpot", time=at))
        if i == 1:
            shot["effects"].append(dict(key="sirenHigh", time=at + 2.4))
            shot["chapters"].append(dict(name="特化", bgm="driveBonus", time=at + 4))
        if i == 8:
            shot["chapters"].append(dict(name="払出", bgm="originalBonus", time=at))
        shot["effects"].extend(dict(key="reelStop", time=t) for t in stops)
        row = dict(lever=at, time=stops[-1], payout="", practice="", storyBeat=None)
        if i:
            total += added
            row["drive"] = dict(mode="legend" if i <= 7 else "bonus", added=added, total=total,
                                note=gain_result(added))
        if i in (8, 9, 10):
            role, pay, sound = {8: ("cherry", 2, "cherry"), 9: ("strong", 1, "session"),
                                10: ("bell", 15, "bell")}[i]
            row.update(role=role, last=role, pay=pay, payout=sound, result=False)
        shot["draws"].append(row)
    return shot


class DuetTests(TestCase):
    def test_showreel_uses_the_same_recording_for_the_duet_only(self):
        with patch("render.ff"), patch("render.publish") as publish, patch("render.still"):
            live(Path("."), Path("."))
        _, _, film, _, frames, chapters = publish.call_args.args
        self.assertEqual(film, "live")
        self.assertEqual(publish.call_args.kwargs, {"shape": (960, 540)})
        self.assertEqual([(t["at"], t["track"]) for t in score(chapters, [], frames, FPS)],
                         [(0, "bonus"), (360, "driveBonus"), (660, "bonus")])
        credit = "BGM：hitoshi by Senses Circuit　DUAL DRIVE　The BigFour"
        self.assertIn("comment=" + credit, metadata(FILMS[film], frames, chapters))
        self.assertIn(credit, CREDITS["highlights"])
        self.assertNotIn("The BigFour", CREDITS["play"])
        self.assertNotIn("効果音", CREDITS["live"])
        self.assertNotIn("lamps", CREDITS)

    def test_notice_and_two_music_changes_follow_real_levers(self):
        shot = duet_capture()
        draws = shot["draws"]
        offset = 0.131
        frames = FPS * 13
        chapters = list(recorded_chapters("drive", shot, 0, frames))
        tracks = score(chapters, [], frames, FPS)
        self.assertEqual([t["track"] for t in tracks], ["notice", "driveBonus", "originalBonus"])
        first = draws[1]["lever"] - shot["zero"] + 4
        payout = draws[8]["lever"] - shot["zero"]
        self.assertAlmostEqual(first, offset + 0.714 + 4)
        self.assertAlmostEqual(tracks[1]["at"], first * FPS)
        self.assertAlmostEqual(tracks[2]["at"], payout * FPS)
        music = array("f", [1, 1]) * (RATE // 2)
        with patch("soundtrack.bonus", return_value=music):
            output = mix(frames, FPS, tracks, [])
        for at, gain in ((first, 0.75 * 0.39 / 0.69), (payout, 0.75)):
            sample = round(at * RATE) * CHANNELS
            self.assertEqual(output[sample], 0)
            self.assertGreater(output[sample + CHANNELS], 0)
            self.assertAlmostEqual(output[sample + RATE // 2], gain)
        self.assertFalse(any(output[:round(first * RATE) * CHANNELS]))
        total = round((draws[7]["time"] - shot["zero"]) * RATE) * CHANNELS
        self.assertAlmostEqual(output[total], 0.75 * 0.39 / 0.69)

    def test_siren_survives_gains_and_no_gain_on_notice_or_ordinary_bell(self):
        shot = duet_capture()
        rows = shot["draws"]
        cues = draw_cues("drive", shot)
        self.assertNotIn("sirenHigh", STAGE)
        self.assertEqual([(e["key"], e["time"]) for e in cues if e["key"] in ("jackpot", "sirenHigh")],
                         [("jackpot", rows[0]["lever"]), ("sirenHigh", rows[1]["lever"] + 2.4)])
        self.assertEqual([e["time"] for e in cues if e["key"] == "driveBlackout"], [rows[1]["lever"]])
        gains = [e for e in cues if e.get("trigger") == "dual-gain"]
        intro = [e for e in cues if e.get("trigger") == "dual-intro"]
        self.assertEqual([e["key"] for e in intro], [
            "overlayIntroBHalf", "overlayIntroBHalf", "overlayIntroCHalf",
            "overlayIntroAHalf", "overlayIntroBHalf", "overlayIntroBHalf",
            "overlayIntroCHalf", "overlayIntroAHalf", "overlayIntroBHalf",
        ])
        self.assertEqual([e["key"] for e in gains], [
            "overlayResultMediumB", "overlayResultMediumB", "overlayResultLargeB",
            "overlayResultSmallB", "overlayResultMediumB", "overlayResultMediumB",
            "overlayResultLargeB", "overlayResultSmallB", "overlayResultMediumB",
        ])
        for i, (start, event) in enumerate(zip(intro, gains), 1):
            self.assertEqual(start["time"], rows[i]["time"])
            self.assertAlmostEqual(event["time"], start["time"] + 0.5)
            if i < len(gains):
                self.assertAlmostEqual(event["cap"], rows[i + 1]["time"] - event["time"] + 0.025)
        for row in rows[8:]:
            self.assertEqual(sum(e["key"] == row["payout"] and e["time"] == row["time"] for e in cues), 1)
        fake = range(7 * CHANNELS * RATE)
        with patch("soundtrack.effects", return_value={e["key"]: (fake, 1) for e in cues}):
            notes = timeline("drive", shot, 13)
        siren, = [e for e in notes if e["key"] == "sirenHigh"]
        self.assertAlmostEqual(siren["at"], rows[1]["lever"] + 2.4 - shot["zero"])
        self.assertAlmostEqual(siren["end"], siren["at"] + 7)
        self.assertAlmostEqual(siren["fade"], 0.025)

    def test_live_judge_has_no_gain_and_blackout_precedes_the_first_drive_lever(self):
        shot = duet_capture()
        rows = shot["draws"]
        judge = dict(lever=2.7, time=3.2, payout="", practice="", storyBeat=None)
        entry = dict(kind="drive-entry", time=3.4, strike=6.3, release=8.9)
        for row in rows[1:]:
            row["lever"] += 5
            row["time"] += 5
        rows[1]["lever"] = 10.9
        rows.insert(1, judge)
        for event in shot["effects"]:
            if event["time"] > 2.6:
                event["time"] += 5
            if event["key"] == "sirenHigh":
                event["time"] = entry["strike"]
        shot["chapters"][1]["time"] = entry["release"]
        shot["chapters"][2]["time"] = rows[9]["lever"]
        shot["evidence"] = [entry]
        cues = draw_cues("drive", shot)
        self.assertIn(("rise", judge["lever"]), [(e["key"], e["time"]) for e in cues])
        self.assertIn(("driveBlackout", entry["time"]), [(e["key"], e["time"]) for e in cues])
        self.assertEqual(min(e["time"] for e in cues if e.get("trigger") == "dual-intro"),
                         rows[2]["time"])

    def test_wrong_or_duplicate_placement_is_rejected(self):
        for case in ("early", "extra", "absent", "missing-gain", "wrong-size", "total", "stale", "bell",
                     "duplicated", "late", "music", "leak"):
            shot = duet_capture()
            rows, cues = shot["draws"], shot["effects"]
            if case == "early":
                next(e for e in cues if e["key"] == "sirenHigh")["time"] = rows[0]["lever"]
            elif case == "extra":
                cues.append(dict(key="sirenHigh", time=rows[2]["lever"]))
            elif case == "absent":
                cues[:] = [e for e in cues if e["key"] != "sirenHigh"]
            elif case == "missing-gain":
                del rows[8]["drive"]
            elif case == "wrong-size":
                rows[9]["drive"]["note"] = "overlayResultSmallB"
            elif case == "total":
                rows[7]["drive"]["note"] = "overlayResultMediumB"
            elif case == "stale":
                rows[8]["drive"]["added"] = 0
            elif case == "bell":
                rows[10]["drive"]["note"] = "overlayResultSmallB"
            elif case == "duplicated":
                cues.append(dict(key="hotCut", time=rows[2]["time"]))
            elif case == "late":
                rows[5]["time"] += 0.001
            elif case == "music":
                shot["chapters"][2]["time"] = rows[7]["time"]
            with self.subTest(case=case), self.assertRaisesRegex(ValueError, "DUAL"):
                draw_cues("intro" if case == "leak" else "drive", shot)
