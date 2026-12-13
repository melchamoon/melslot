"""Offline timeline contracts. These tests do not start a browser, audio device or encoder."""

import json
import re
from array import array
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import patch

from banks import CHANNELS, CUES, RATE, REWARDS, ROOT, ZONES, onset
from segments import Capture, glass_frames, lamp_frames
from soundtrack import draw_cues, mix, score, timeline
from video import FILMS, FPS, GLASS_FRAMES, check_engraving, cue, line_contrast, metadata, pulse_count, seek_markers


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


class EngravingTests(TestCase):
    def test_two_frames_per_period_with_either_phase_and_one_dropped_capture(self):
        for phase in range(2):
            frames = [202 if (i + phase) % 2 else 18 for i in range(GLASS_FRAMES)]
            self.assertIn(pulse_count(frames, "ink"), (35, 36))
            frames[12] = frames[11]
            self.assertIn(pulse_count(frames, "ink"), (34, 35))

    def test_phase_is_locked_to_eyes_in_jittery_60_fps_frames(self):
        # The compositor lags the lever. A time-only decimation at a phase
        # boundary skips alternate half-cycles as timestamps drift.
        for phase in range(4):
            clock = [(i + (0.9 if i % 4 == 2 else 0.1)) / 60 for i in range(180)]
            values = [220 if (i + phase) % 4 < 2 else 17 for i in range(len(clock))]
            frames = glass_frames(clock, values, "sweep")
            self.assertEqual(frames, sorted(frames))
            self.assertEqual(len(frames), 90)
            self.assertTrue(all(abs(clock[j] * 30 - i - 0.5) <= 1 for i, j in enumerate(frames)))
            changes = [values[i] for i in frames]
            self.assertTrue(all(a != b for a, b in zip(changes[1:-2], changes[2:-1])))

    def test_a_missed_60_fps_frame_is_not_borrowed_from_another_cycle(self):
        pairs = [((i + 0.25) / 60, 190 if i % 4 < 2 else 20) for i in range(180) if i not in (72, 73)]
        clock, levels = zip(*pairs)
        indices = glass_frames(clock, levels, "one missing half")
        self.assertEqual(indices, sorted(indices))
        self.assertTrue(all(abs(clock[index] * FPS - i - 0.5) <= 1 for i, index in enumerate(indices)))
        self.assertEqual(levels[indices[36]], 20)

    def test_static_or_wrong_rate_cannot_pass_a_regular_recording_clock(self):
        burst_and_freeze = [18, 188] * 24 + [18] * 24
        for loop in ([175], [38, 40, 41], [18, 188, 188], [18, 18, 18, 188, 188, 188], burst_and_freeze):
            with self.assertRaisesRegex(ValueError, "15 Hz engraving"):
                pulse_count([loop[i % len(loop)] for i in range(GLASS_FRAMES)], "ink")
        for loop in ([100], [20, 20, 20, 200, 200, 200], [20, 200] * 60 + [20] * 60):
            with self.assertRaisesRegex(ValueError, "15 Hz engraving"):
                glass_frames([i / 60 for i in range(180)], [loop[i % len(loop)] for i in range(180)], "source")
        with self.assertRaisesRegex(ValueError, "incomplete"):
            pulse_count([5, 250, 250] * 23, "ink")
        self.assertEqual(line_contrast(bytes([20] * 7 + [80])), line_contrast(bytes([80] * 7 + [140])))

    @patch("video.subprocess.check_output")
    def test_completed_film_and_cropped_short_read_the_same_face(self, ff):
        guide = {"kind": "silver", "engraving": {"rect": [24, 160, 960, 540]}}
        ff.return_value = b"".join(bytes([15] * 7 + [v]) * 768 for v in [230, 18] * 36)
        for trim in (0, 6):
            check_engraving(Path("test.mp4"), guide, 8.5, trim)
            args = ff.call_args.args[0]
            self.assertEqual(args[args.index("-ss") + 1], "8.75")
            self.assertIn(f"crop=216:130:356:{363-trim},", args[args.index("-vf") + 1])
        ff.return_value = b"".join(bytes([v]) * 6144 for v in [230, 18] * 36)
        with self.assertRaisesRegex(ValueError, "15 Hz engraving"):
            check_engraving(Path("test.mp4"), guide, 8.5, 0)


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
