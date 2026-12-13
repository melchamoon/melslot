"""Offline timeline contracts. These tests do not start a browser, audio device or encoder."""

import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import patch

from banks import CUES, REWARDS, ROOT, ZONES
from segments import Capture
from soundtrack import draw_cues, score
from video import FILMS, FPS, cue, metadata, seek_markers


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
        cues = [cue("白青", 0), cue("水色", 128), cue("虹", 256)]
        moved = seek_markers(cues, [128, 256], lamps=True)
        self.assertEqual([e["at"] for e in moved], [0, 133, 261])
        meta = metadata(FILMS["lamps"], 414, moved)
        self.assertIn("START=4433", meta)
        self.assertIn("START=8700", meta)
        self.assertIn("END=13800", meta)
        with self.assertRaises(ValueError):
            metadata(FILMS["lamps"], 414, cues[1:])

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
