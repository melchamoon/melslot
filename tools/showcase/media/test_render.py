"""Offline timeline contracts. These tests do not start a browser, audio device or encoder."""

import json
import re
from array import array
from functools import cache
from io import BytesIO
from struct import pack
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import patch

from banks import BONUS, CHANNELS, CUES, RATE, REWARDS, ROOT, STAGE, ZONES, bonus, effects
from duet_checks import DuetTests
from segments import Capture, glass_frames, lamp_frames, recorded_chapters
from soundtrack import LEVELS, draw_cues, mix, score, timeline
from video import FILMS, FPS, GLASS_FRAMES, check_audio_peak, check_engraving, cue, line_contrast, metadata, pulse_count, seek_markers


@cache
def game_gains():
    """Read the shipped settings once without decoding or playing any recording."""
    with patch("banks.decode", return_value=array("f", [1, 1])):
        return {key: value for key, (_, value) in effects.__wrapped__().items()}


def blue_capture():
    shot = dict(zero=1, effects=[], evidence=[], chapters=[], draws=[], guides=[])
    value = 0
    for i, (added, key) in enumerate(((50, "overlayResultSmallB"), (50, "overlayResultSmallB"),
                                     (50, "overlayResultSmallB"), (300, "overlayResultLargeB"),
                                     (50, "overlayResultSmallB"), (50, "overlayResultSmallB"),
                                     (100, "overlayResultMediumB"), (0, None))):
        lever = 1.25 + 2 * i
        times = [lever + 0.5, lever + 0.875, lever + 1.25]
        shot["effects"].extend(dict(key="reelStop", time=at) for at in times)
        value += added
        if added:
            shot["effects"].append(dict(key=key, trigger="blue-add", time=times[-1]))
            shot["evidence"].append(dict(kind="blue-add", step=4, added=added, time=times[-1], value=value))
        shot["draws"].append(
            dict(lever=lever, time=times[-1], payout="bell" if i == 7 else "", pay=15 if i == 7 else 0,
                 role="bell", last="bell", practice="", result=False, storyBeat=None)
        )
    shot["evidence"].append(dict(kind="blue-total", time=times[-1], value=value))
    shot["draws"].append(dict(lever=17.25, time=18.5, payout="", practice="", storyBeat=None))
    return shot


class BonusMusicTests(TestCase):
    def test_game_packs_match_title_bpm_and_header_without_source_files(self):
        self.assertEqual({key: t["bpm"] for key, t in BONUS.items()},
                         {"originalBonus": 155, "singleBonus": 120, "blueBonus": 155, "driveBonus": 165, "prologueBonus": 145})
        self.assertEqual(len({track["archive"] for track in BONUS.values()}), 5)
        clip = array("f", [0, 0]) * (RATE // 4)
        for key in BONUS:
            self.assertAlmostEqual(LEVELS[key], 0.75 * 0.39 / 0.69 if key == "driveBonus" else 0.75)
            with patch("banks.decode", return_value=clip) as decode:
                self.assertIs(bonus(key, 0.25), clip)
                self.assertEqual(decode.call_args.kwargs, {"duration": 0.25})
                self.assertIsInstance(decode.call_args.args[0], bytes)
        # A 155 BPM file from a different prize must be rejected before playback.
        with patch.dict(BONUS["blueBonus"], archive=BONUS["originalBonus"]["archive"]):
            with patch("banks.decode") as decode, self.assertRaisesRegex(ValueError, "metadata"):
                bonus("blueBonus", 1)
            decode.assert_not_called()

    def test_bonus_music_starts_on_draw_and_continues_through_blue_payout(self):
        # Use off-frame taps and a nonzero segment offset. Chapter seeks
        # remain on picture boundaries, music follows the input sample.
        for key in ("singleBonus", "blueBonus", "originalBonus"):
            intro = 2.133
            lever = 2.517
            result = 3.879
            start = 2
            offset = 7
            frames = offset + 2 * FPS
            marks = [("notice", start), ("live", intro), (key, lever)]
            if key == "blueBonus":
                marks.extend((None, t) for t in (2.75, 2.95, 3.15, 3.35))
            marks.extend([(None, 3.55), ("result", result)])
            shot = {"zero": start, "chapters": [dict(name="cue", bgm=k, time=t) for k, t in marks]}
            chapters = [cue("before", 0, "notice"), *recorded_chapters("test", shot, offset, 2 * FPS)]
            self.assertEqual(chapters[3]["at"], offset + round((lever - start) * FPS))
            tracks = score(chapters, [], frames, FPS)
            self.assertEqual([track["track"] for track in tracks], ["notice", "notice", "live", key, "result"])
            music = array("f", [1, 1]) * (2 * RATE)
            with patch("soundtrack.zone", return_value=array("f", [-1, -1])), patch("soundtrack.bonus", return_value=music) as load:
                output = mix(frames, FPS, tracks, [])
            load.assert_called_once()
            self.assertEqual(load.call_args.args[0], key)
            self.assertAlmostEqual(load.call_args.args[1], result - lever)

            def value(time, delta=0):
                pos = round((offset / FPS + (time - start)) * RATE) + delta
                return output[pos * CHANNELS]

            self.assertEqual(value(intro, -1), 0)
            self.assertLess(value(intro, 1), 0)
            self.assertLess(value(lever, -1), 0)
            self.assertEqual(value(lever), 0)
            self.assertGreater(value(lever, 1), 0)
            for _, time in marks[3:-1]:
                self.assertEqual(value(time), 0.75)
            self.assertGreater(value(result, -1), 0)
            self.assertEqual(value(result), 0)
            self.assertEqual(value(result, 1), 0)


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
        keys = literals("packedCues").replace("...rewardCues", rewards)
        self.assertEqual(tuple(re.findall(r'"(\w+)"', rewards)), REWARDS)
        self.assertEqual(tuple(re.findall(r'"(\w+)"', literals("stageCues"))), STAGE)
        keys = keys.replace("...stageCues", literals("stageCues"))
        keys = keys.replace("...judgeStops", literals("judgeStops"))
        ordered = [key or None for key in re.findall(r'"(\w+)"|\bnull\b', keys)]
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

    def test_story_final_and_first_stop_share_the_cabinet_clock(self):
        click = array("f", [1, 1]) + array("f", [0]) * (RATE * 2)
        levels = game_gains()
        bank = {k: (click, v) for k, v in levels.items()}
        for cut, key in (("red", "hotCut"), ("normal", "normalCut"), ("none", "")):
            first = 1.465
            end = {"key": "buildUp", "first": first, "cut": cut}
            if key:
                end["note"] = key
            row = {"lever": 1.035, "time": 2, "payout": "", "practice": "", "storyBeat": None, "storyEnd": end}
            effects = [{"key": "reelStop", "time": at} for at in (first, 1.607, 2)]
            shot = {"zero": 1, "draws": [row], "guides": [], "chapters": [], "effects": effects}
            with patch("soundtrack.effects", return_value=bank):
                events = timeline("story", shot, 2)
                self.assertEqual(len(events), 4 + int(bool(key)))
                audio = mix(2 * FPS, FPS, [], events)
                cuts = [e for e in events if e["trigger"].startswith("story-cut-")]
                self.assertEqual([e["key"] for e in cuts], [key] if key else [])
                opening = next(e for e in events if e["key"] == "buildUp")
                if key:
                    self.assertAlmostEqual(opening["end"], first - 1 + 0.025)
                    self.assertAlmostEqual(opening["fade"], 0.025)
                else:
                    self.assertGreater(opening["end"], first - shot["zero"] + 0.025)
                stop = levels["reelStop"]
                at_first = stop + levels.get(key, 0)
                for at, level in ((1.035, levels["buildUp"]), (first, at_first), (1.607, stop), (2, stop)):
                    pos = round((at - shot["zero"]) * RATE) * CHANNELS
                    self.assertEqual(audio[pos - 1], 0)
                    # The mix is float32. A louder sum keeps about 6 places.
                    self.assertAlmostEqual(audio[pos], level * 1.72, places=6)
                    self.assertAlmostEqual(audio[pos + 1], level * 1.72, places=6)
                    self.assertEqual(audio[pos + 2], 0)
            end["first"] = 1.607
            with self.assertRaisesRegex(ValueError, "valid first stop"):
                draw_cues("story", shot)
            end["first"] = first
            end["note"] = "bell"
            with self.assertRaisesRegex(ValueError, "unexpected ST ending cut"):
                draw_cues("story", shot)

    def test_story_ends_one_turn_after_the_last_colour(self):
        for level in range(1, 6):
            keys = ["session"] * min(level, 4) + (["hotCut"] if level == 5 else [])
            draws = [
                dict(lever=i, time=i + 0.75, payout="", practice="", storyBeat=i, storySound=key)
                for i, key in enumerate(keys, 1)
            ]
            lever = level + 1
            stops = [lever + offset for offset in (0.25, 0.5, 0.75)]
            closing = dict(key="buildUp", first=stops[0], cut="none", level=level)
            draws.append(dict(lever=lever, time=stops[-1], payout="", practice="", storyBeat=None, storyEnd=closing))
            shot = dict(draws=draws, guides=[], chapters=[], effects=[dict(key="reelStop", time=at) for at in stops])
            cues = draw_cues("story", shot)
            tones = [(e["time"], e["key"]) for e in cues if e["key"] in ("session", "hotCut")]
            self.assertEqual(tones, list(enumerate(keys, 1)))
            self.assertEqual([e["time"] for e in cues if e["key"] == "buildUp"], [lever])
            draws[-1]["storyBeat"] = lever
            with self.assertRaisesRegex(ValueError, "colour change"):
                draw_cues("story", shot)

    def test_rainbow_replaces_only_the_fifth_light_not_the_payout_and_shows_no_cut(self):
        levels = game_gains()
        click = array("f", [1, 1]) + array("f", [0]) * (RATE * CHANNELS * 2)
        bank = {k: (click, v) for k, v in levels.items()}
        for phase in ("intro", "main", "st"):
            draws = [
                dict(lever=at, time=at + 0.75, payout="", practice="", storyBeat=at,
                     phase=phase, storySound="hotCut" if at == 9 else "session")
                for at in range(5, 10)
            ]
            # After the reversal the blue light sounds at release, not at the lever.
            draws[0]["lever"] = 0.69
            draws[-1].update(role="strong", last="strong", payout="session", pay=1, result=False)
            closing = dict(key="buildUp", level=5, first=10.25, cut="none")
            draws.append(dict(lever=10, time=10.75, payout="", practice="", storyBeat=None, storyEnd=closing))
            stops = [at + offset for at in range(5, 11) for offset in (0.25, 0.5, 0.75)]
            shot = dict(zero=0, draws=draws, guides=[dict(kind="silver", landed=2.37, end=5)], chapters=[],
                        effects=[dict(key="reelStop", time=at) for at in stops])
            with self.subTest(phase=phase), patch("soundtrack.effects", return_value=bank):
                events = timeline("double", shot, 11)
                notes = [(e["at"], e["key"]) for e in events if e["key"] != "reelStop"]
                self.assertEqual(notes, [
                    (2.37, "rise"), (5, "session"), (6, "session"), (7, "session"), (8, "session"),
                    (9, "hotCut"), (9.75, "session"), (10, "buildUp"),
                ])
                self.assertEqual([e["at"] for e in events if e["key"] == "reelStop"], stops)
                rainbow = next(e for e in events if e["trigger"] == "story-rainbow")
                self.assertAlmostEqual(rainbow["end"], 10.025)
                self.assertAlmostEqual(rainbow["fade"], 0.025)
                for cut, key in (("red", "hotCut"), ("normal", "normalCut")):
                    closing.update(cut=cut, note=key)
                    with self.assertRaisesRegex(ValueError, "unexpected ST ending cut"):
                        draw_cues("double", shot)
                closing.update(cut="none")
                del closing["note"]
                draws[4]["storySound"] = "session"
                with self.assertRaisesRegex(ValueError, "wrong ST colour sound"):
                    draw_cues("double", shot)
                draws[4]["storySound"] = "hotCut"
                shot["effects"].append(dict(key="session", time=9))
                with self.assertRaisesRegex(ValueError, "wrong ST colour sound"):
                    draw_cues("double", shot)

    def test_series_mix_uses_each_bank_gain_once_before_limiting(self):
        click = array("f", [1, -1]) + array("f", [0]) * 8
        levels = game_gains()
        keys = ["session", "normalCut", "hotCut", "stEntry", "buildUp", "rise", "reelStop", "sirenHigh"]
        events = [dict(key=k, at=i / 10, end=i / 10 + 0.01, fade=0) for i, k in enumerate(keys)]
        # An isolated impulse preserves the bank's exact level. A coincident
        # transient remains unclipped float data until the final limiter.
        events += [dict(e, at=0.9, end=0.91) for e in events]
        with patch("soundtrack.effects", return_value={k: (click, levels[k]) for k in keys}):
            audio = mix(FPS, FPS, [], events)
        for i, name in enumerate(keys):
            at = i * RATE // 10 * CHANNELS
            self.assertAlmostEqual(audio[at], levels[name] * 1.72)
            self.assertAlmostEqual(audio[at + 1], -levels[name] * 1.72)
        expected = sum(levels[k] for k in keys) * 1.72
        self.assertAlmostEqual(audio[round(0.9 * RATE) * CHANNELS], expected, places=5)

    @patch("video.subprocess.Popen")
    def test_delivered_audio_checks_both_channels_and_late_overshoots(self, start):
        proc = start.return_value.__enter__.return_value
        proc.returncode = 0
        movie = Path("play.mp4")
        proc.stdout = BytesIO(pack("<ff", 0.25, -0.92))
        check_audio_peak(movie)
        args = start.call_args.args[0]
        self.assertEqual(args[args.index("-ar") + 1], str(4 * RATE))
        self.assertEqual(args[args.index("-f") + 1], "f32le")
        for pair in ((1, 0.25), (0.25, -1.001), (0, 0)):
            proc.stdout = BytesIO(bytes(256 * 1024) + pack("<ff", *pair))
            with self.assertRaisesRegex(ValueError, "silent or overloaded"):
                check_audio_peak(movie)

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

    def test_approach_and_landing_match_the_cabinet_without_a_second_boost(self):
        click = array("f", [1, 1]) + array("f", [0]) * (RATE // 5)
        long = click + array("f", [0]) * (RATE * CHANNELS * 4)
        levels = game_gains()
        bank = {key: (click, levels[key]) for key in ("rise", "reelStop", "jackpotHit")}
        bank.update({key: (long, levels[key]) for key in ("reveal", "mechanism")})
        with patch("soundtrack.effects", return_value=bank):
            for kind, duration, opening in (("bonus", 1.50, "reveal"), ("double", 1.65, "reveal"), ("blue", 3.25, "mechanism")):
                lever = 5.017
                at = lever + duration
                music = {"bonus": "singleBonus", "double": "originalBonus", "blue": "blueBonus"}[kind]
                shot = {
                    "zero": 1, "draws": [],
                    "evidence": [{"kind": "seven-landing", "time": at, "result": kind, "lever": lever}],
                    "guides": [{"kind": "cyan", "landed": 2.68}],
                    "chapters": [dict(name="LIVE JUDGE・運命の1ゲーム", time=3.7, bgm="live"),
                                 dict(name="Seven", time=lever, bgm=music)],
                    "effects": [
                        {"time": lever, "key": opening, "cap": duration + 0.025},
                        {"time": at, "key": "reelStop"},
                        {"time": at, "key": "jackpotHit", "trigger": "seven-landing"},
                    ],
                }
                events = timeline("sample", shot, 8)
                self.assertEqual([e["key"] for e in events], ["rise", "rise", opening, "reelStop", "jackpotHit"])
                self.assertAlmostEqual(events[2]["end"], at - 1 + 0.025)
                self.assertAlmostEqual(events[2]["fade"], 0.025)
                sound = mix(8 * FPS, FPS, [], events)
                landing = levels["reelStop"] + levels["jackpotHit"]
                for time, gain in ((2.68, levels["rise"]), (3.7, levels["rise"]), (lever, levels[opening]), (at, landing)):
                    pos = round((time - shot["zero"]) * RATE) * CHANNELS
                    self.assertEqual(sound[pos - 1], 0)
                    self.assertAlmostEqual(sound[pos], gain * 1.72)
                    self.assertAlmostEqual(sound[pos + 1], gain * 1.72)
                    self.assertEqual(sound[pos + 2], 0)
                for wrong in ("originalBonus" if kind != "double" else "blueBonus", None):
                    shot["chapters"][-1]["bgm"] = wrong
                    with self.assertRaisesRegex(ValueError, "seven lever"):
                        draw_cues("sample", shot)
                shot["chapters"][-1]["bgm"] = music
                for wrong in (music, "live"):
                    shot["chapters"].append(dict(name="Payout", time=at + 1, bgm=wrong))
                    with self.assertRaisesRegex(ValueError, "seven lever"):
                        draw_cues("sample", shot)
                    shot["chapters"].pop()
                shot["effects"][0]["key"] = "mechanism" if opening == "reveal" else "reveal"
                with self.assertRaisesRegex(ValueError, "wrong seven approach"):
                    draw_cues("sample", shot)
                shot["effects"][0]["key"] = opening
                shot["effects"].append({"time": at + 0.001, "key": "rise"})
                with self.assertRaisesRegex(ValueError, "duplicated seven accent"):
                    draw_cues("sample", shot)
                shot["effects"].pop()
                shot["effects"].pop(1)
                with self.assertRaisesRegex(ValueError, "matching reel stop"):
                    draw_cues("sample", shot)
                shot["effects"] = []
                with self.assertRaisesRegex(ValueError, "captured landings"):
                    draw_cues("sample", shot)

    def test_portrait_moments_follow_art_and_do_not_erase_stops(self):
        # The close-ups are observed on screen; the red practice lamp's
        # normal EXCELLENT still plays a quarter second before the smile.
        bank = {key: (array("f", [0]) * (RATE * CHANNELS * 3), game_gains()[key])
                for key in ("hotCut", "excellent", "freeze", "reelStop", "buildUp")}
        moments = [("practice", 1.253), ("park", 2.21), ("session", 3.11),
                   ("session", 3.57)]
        shot = {
            "zero": 0, "chapters": [], "guides": [],
            "effects": [{"key": "reelStop", "time": 1}, {"key": "freeze", "time": 3.8}],
            "draws": [{"lever": 0.1, "time": 1, "payout": "", "practice": "excellent", "boost": 3, "storyBeat": None}],
            "evidence": [{"kind": "hot-cut", "time": t, "source": source} for source, t in moments],
        }
        with patch("soundtrack.effects", return_value=bank):
            events = timeline("preview", shot, 6)
            portraits = [e for e in events if e["trigger"].startswith("portrait-")]
            self.assertEqual([(e["trigger"], e["at"], e["key"]) for e in portraits],
                             [("portrait-" + source, t, "hotCut")
                              for source, t in moments if source != "park"])
            self.assertEqual([e["key"] for e in events[:2]], ["reelStop", "excellent"])
            for e, until in zip(portraits, (3.11, 3.57, 3.8)):
                self.assertAlmostEqual(e["end"], until + 0.025)
                self.assertAlmostEqual(e["fade"], 0.025)
            shot["evidence"][0]["source"] = "ambient"
            with self.assertRaisesRegex(ValueError, "unknown red portrait"):
                draw_cues("preview", shot)

    def test_blue_bonus_keeps_the_final_chime_and_the_cabinet_fade(self):
        shot = blue_capture()
        silence = (array("f", [0, 0]), 0)
        tone = array("f", [1]) * (3 * RATE * CHANNELS)
        levels = game_gains()
        bank = {key: (tone, levels[key]) for key in (
            "overlayIntroAHalf", "overlayIntroBHalf", "overlayIntroCHalf",
            "overlayResultSmallB", "overlayResultMediumB", "overlayResultLargeB", "hotCut",
        )}
        bank.update(bell=silence, reelStop=silence)
        with patch("soundtrack.effects", return_value=bank):
            events = timeline("premium", shot, 18)
        intros = [e for e in events if e["trigger"] == "blue-intro"]
        notes = [e for e in events if e["trigger"] == "blue-add"]
        self.assertEqual(len(notes), 7)
        self.assertEqual([e["key"] for e in intros], [
            "overlayIntroAHalf", "overlayIntroAHalf", "overlayIntroAHalf", "overlayIntroCHalf",
            "overlayIntroAHalf", "overlayIntroAHalf", "overlayIntroBHalf",
        ])
        total = [e for e in events if e["key"] == "hotCut"]
        self.assertEqual(len(total), 1)
        closing = total[0]["at"]
        self.assertEqual(closing, shot["evidence"][-1]["time"] - shot["zero"])
        self.assertAlmostEqual(total[0]["end"], 16.25 + 0.025)
        for i, (intro, note) in enumerate(zip(intros, notes)):
            self.assertEqual(intro["at"], shot["evidence"][i]["time"] - shot["zero"])
            self.assertAlmostEqual(note["at"], intro["at"] + 0.5)
            cutoff = (notes[i + 1]["at"] - 0.5) if i + 1 < len(notes) else closing
            self.assertAlmostEqual(note["end"], cutoff + 0.025)
        final = [e["key"] for e in events if e["at"] == closing]
        self.assertEqual(final, ["reelStop", "bell", "hotCut"])
        self.assertEqual(shot["evidence"][-1]["value"], 650)

    def test_blue_bonus_rejects_missing_mistimed_or_duplicate_additions(self):
        for defect in ("missing", "wrong key", "late", "double", "wrong step", "wrong value"):
            shot = blue_capture()
            notes = shot["effects"]
            last = next(i for i in reversed(range(len(notes))) if notes[i].get("trigger") == "blue-add")
            if defect == "missing":
                notes.pop(last)
            elif defect == "wrong key":
                notes[last]["key"] = "excellent"
            elif defect == "late":
                notes[last]["time"] += 0.0001
            elif defect == "double":
                notes.append(dict(key="skillUp", time=notes[last]["time"] + 0.001))
            elif defect == "wrong step":
                shot["evidence"][-2]["step"] = 3
            else:
                shot["evidence"][-2]["value"] = 435
            with self.subTest(defect=defect), self.assertRaisesRegex(ValueError, "SKY BONUS"):
                draw_cues("premium", shot)

    def test_blue_total_only_on_the_final_visible_arrival(self):
        for defect in ("missing", "duplicate", "early", "late", "wrong total", "extra cue", "wrong segment"):
            shot = blue_capture()
            marks = shot["evidence"]
            credit = marks[-1]
            segment = "premium"
            if defect == "missing":
                marks.pop()
            elif defect == "duplicate":
                marks.append(credit)
            elif defect == "early":
                credit["time"] = marks[-2]["time"]
            elif defect == "late":
                credit["time"] = shot["draws"][-1]["lever"]
            elif defect == "wrong total":
                credit["value"] = 435
            elif defect == "extra cue":
                shot["effects"].append(dict(key="hotCut", time=credit["time"] + 0.01))
            else:
                segment = "red"
            with self.subTest(defect=defect), self.assertRaisesRegex(ValueError, "SKY BONUS"):
                draw_cues(segment, shot)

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
