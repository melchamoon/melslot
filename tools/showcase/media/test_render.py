"""Offline timeline contracts. These tests do not start a browser, audio device or encoder."""

import json
import re
from array import array
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import patch

from banks import CHANNELS, CUES, RATE, REWARDS, ROOT, ZONES, onset
from segments import Capture, lamp_frames
from soundtrack import draw_cues, mix, score, timeline
from video import FILMS, FPS, cue, metadata, seek_markers


def blue_capture():
    shot = dict(zero=1, effects=[], evidence=[], chapters=[], draws=[], guides=[])
    value = 0
    for i, added in enumerate((45, 35, 10, 25)):
        lever = 1.25 + 2 * i
        times = [lever, lever + 0.5, lever + 0.875, lever + 1.25]
        for step, at in enumerate(times, 1):
            value += added
            if step > 1:
                shot["effects"].append(dict(key="reelStop", time=at))
            shot["effects"].append(dict(key="skillUp", trigger="blue-add", time=at))
            shot["evidence"].append(dict(kind="blue-add", step=step, added=added, time=at, value=value))
        shot["draws"].append(
            dict(lever=lever, time=times[-1], payout="bell" if i >= 2 else "", pay=15 if i >= 2 else 0,
                 role="bell", last="bell", practice="", result=False, storyBeat=None)
        )
    shot["draws"].append(dict(lever=9.25, time=10.5, payout="", practice="", storyBeat=None))
    return shot


class RenderTests(TestCase):
    def test_archive_orders_match_the_game(self):
        # These binary formats have no per-entry IDs. Prevent a silent swap
        # if an archive producer ever changes its table without a new version.
        sample = (ROOT / "src/sample-bank.ts").read_text(encoding="utf-8")

        def literals(name):
            return sample.split(f"export const {name} = [", 1)[1].split("]", 1)[0]

        rewards = literals("rewardCues")
        keys = literals("cues").replace("...rewardCues", rewards)
        self.assertEqual(tuple(re.findall(r'"(\w+)"', rewards)), REWARDS)
        ordered = re.findall(r'"(\w+)"', keys)
        ordered.remove("reelStop")
        self.assertEqual(tuple(ordered), CUES)
        music = (ROOT / "src/zone-score.ts").read_text(encoding="utf-8")
        table = music.split("export const parts = {", 1)[1].split("} as const;", 1)[0]
        self.assertEqual(tuple(re.findall(r"^  (\w+):", table, flags=re.M)), ZONES)

    def test_v_does_not_duplicate_the_recorded_hit_or_replace_the_next_flower(self):
        for paid in (True, False):
            shot = {
                "draws": [
                    {
                        "time": 2,
                        "role": "strong" if paid else "cherry",
                        "victory": "rise",
                        "payout": "session" if paid else "",
                        "pay": int(paid),
                        "last": "strong" if paid else "miss",
                        "practice": "",
                        "result": False,
                        "storyBeat": None,
                    }
                ],
                "effects": [{"key": "reelStop", "time": 2}, {"key": "rise", "time": 2}],
                "guides": [{"kind": "silver", "landed": 4}],
                "chapters": [],
            }
            events = draw_cues("sample", shot)
            rises = [(e["time"], e["trigger"]) for e in events if e["key"] == "rise"]
            self.assertEqual(rises, [(2, "victory"), (4, "session-triple")])
            self.assertEqual(sum(e["key"] == "session" for e in events), int(paid))

    def test_guide_seek_offsets_leave_the_musical_clock_intact(self):
        cues = [cue("序", 0, "normal"), cue("演奏", 60, "live"), cue("奏者", 300, "live")]
        moved = seek_markers(cues, [60])
        self.assertEqual([e["at"] for e in moved], [0, 67, 300])
        self.assertEqual([e["at"] for e in cues], [0, 60, 300])
        events = [{"at": 2.001, "key": "stEntry"}]
        tracks = score(cues, events, 400, FPS)
        self.assertEqual([e["track"] for e in tracks], ["normal", "notice", "live", "live"])
        self.assertAlmostEqual(tracks[2]["at"] / FPS, 2.001 + 5.25)

    def test_guide_lamp_markers_use_the_fully_visible_frame(self):
        # Include a delayed cyan take. The next cue must move by the same
        # number of frames as the captured clip, even on slower machines.
        sizes = [lamp_frames({"time": 1, "end": at}) for at in (5.31, 5.35, 5.63)]
        self.assertEqual(sizes, [149, 150, 159])
        cuts = [sizes[0], sum(sizes[:2])]
        cues = [cue("白青", 0), cue("水色", cuts[0]), cue("虹", cuts[1])]
        moved = seek_markers(cues, cuts, lamps=True)
        self.assertEqual([e["at"] for e in moved], [0, 154, 304])
        meta = metadata(FILMS["lamps"], sum(sizes), moved)
        self.assertIn("START=5133", meta)
        self.assertIn("START=10133", meta)
        self.assertIn("END=15267", meta)
        with self.assertRaises(ValueError):
            metadata(FILMS["lamps"], sum(sizes), cues[1:])

    def test_seven_accent_tracks_the_actual_stop_and_only_boosts_that_hit(self):
        click = array("f", [1, 1]) + array("f", [0]) * (RATE // 5)
        bank = {"rise": (click, 0.12), "reelStop": (click, 0.18)}
        with patch("soundtrack.effects", return_value=bank):
            for duration in (1.50, 1.65, 3.25):
                at = 5.017 + duration
                shot = {
                    "zero": 1,
                    "draws": [],
                    "evidence": [{"kind": "seven-landing", "time": at}],
                    "guides": [{"kind": "cyan", "landed": 2.68}],
                    "chapters": [{"name": "LIVE JUDGE・運命の1ゲーム", "time": 3.7, "bgm": "live"}],
                    "effects": [
                        {"time": at, "key": "reelStop"},
                        {"time": at, "key": "rise", "trigger": "seven-landing"},
                    ],
                }
                events = timeline("sample", shot, 8)
                self.assertEqual([e["key"] for e in events], ["rise", "rise", "reelStop", "rise"])
                sound = mix(8 * FPS, FPS, [], events)
                for time, gain in ((2.68, 0.12), (3.7, 0.12), (at, 0.18 + 0.18)):
                    pos = round((time - shot["zero"]) * RATE) * CHANNELS
                    self.assertEqual(sound[pos - 1], 0)
                    self.assertAlmostEqual(sound[pos], gain * 1.72)
                    self.assertAlmostEqual(sound[pos + 1], gain * 1.72)
                    self.assertEqual(sound[pos + 2], 0)
                shot["effects"].append({"time": at + 0.001, "key": "rise"})
                with self.assertRaisesRegex(ValueError, "duplicated seven accent"):
                    draw_cues("sample", shot)
                shot["effects"] = shot["effects"][1:2]
                with self.assertRaisesRegex(ValueError, "matching reel stop"):
                    draw_cues("sample", shot)
                shot["effects"] = []
                with self.assertRaisesRegex(ValueError, "captured landings"):
                    draw_cues("sample", shot)

    def test_blue_bonus_keeps_the_final_chime_and_the_cabinet_fade(self):
        shot = blue_capture()
        pad = array("f", [0]) * (100 * CHANNELS)
        clip = onset("skillUp", pad + array("f", [0, 0.01, 0, 0]))
        self.assertEqual(len(clip), (RATE // 1000 + 2) * CHANNELS)
        self.assertAlmostEqual(clip[RATE // 1000 * CHANNELS + 1], 0.01)
        silence = (array("f", [0, 0]), 0)
        bank = {"skillUp": (array("f", [1]) * (RATE * CHANNELS), 0.2), "bell": silence, "reelStop": silence}
        with patch("soundtrack.effects", return_value=bank):
            events = timeline("premium", shot, 10)
            notes = [e for e in events if e["key"] == "skillUp"]
            self.assertEqual(len(notes), 16)
            sound = mix(10 * FPS, FPS, [], events)
        unit = 0.2 * 1.72
        self.assertAlmostEqual(sound[round(notes[0]["at"] * RATE) * CHANNELS], unit)
        for i, note in enumerate(notes):
            self.assertEqual(note["at"], shot["evidence"][i]["time"] - shot["zero"])
            next_at = notes[i + 1]["at"] if i < 15 else 8.25
            self.assertAlmostEqual(note["end"], next_at + 0.025)
            half = round((next_at + 0.0125) * RATE) * CHANNELS
            self.assertAlmostEqual(sound[half], unit * (1.5 if i < 15 else 0.5))
        final = [e["key"] for e in events if e["at"] == notes[-1]["at"]]
        self.assertEqual(final, ["reelStop", "skillUp", "bell"])
        self.assertEqual(shot["evidence"][-1]["value"], 460)

    def test_blue_bonus_rejects_missing_mistimed_or_duplicate_additions(self):
        for defect in ("missing", "wrong key", "late", "double", "wrong step", "wrong value"):
            shot = blue_capture()
            notes = shot["effects"]
            if defect == "missing":
                notes.pop()
            elif defect == "wrong key":
                notes[-1]["key"] = "excellent"
            elif defect == "late":
                notes[-1]["time"] += 0.0001
            elif defect == "double":
                notes.append(dict(key="skillUp", time=notes[-1]["time"] + 0.001))
            elif defect == "wrong step":
                shot["evidence"][-1]["step"] = 3
            else:
                shot["evidence"][-1]["value"] = 435
            with self.subTest(defect=defect), self.assertRaisesRegex(ValueError, "BLUE BONUS"):
                draw_cues("premium", shot)

    def test_capture_with_a_live_audio_context_cannot_be_encoded(self):
        with TemporaryDirectory() as folder:
            work = Path(folder)
            capture = work / "hd-red"
            capture.mkdir()
            data = {"frames": [0], "zero": 0, "until": 3, "audioContexts": 1, "soundDisabled": True}
            (capture / "capture.json").write_text(json.dumps(data), encoding="utf-8")
            with patch("segments.encoder") as encoder:
                with self.assertRaisesRegex(ValueError, "silently"):
                    Capture(work, "red").compress()
                encoder.assert_not_called()


if __name__ == "__main__":
    main()
