import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { victoryCue } from "../src/engine/sound-cues.ts";
import { symbolAt } from "../src/engine/reels.ts";
import { storyFrame } from "../src/st-story.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

await test("確定スイカ・チェリー・中段チェリーのVは左停止で一度。左を取りこぼしても当選", () => {
  for (const [role, track, left, matched] of [
    ["cherry", "drum", 16, true],
    ["cherry", "drum", 6, false],
    ["melon", "guitar", 14, true],
    ["melon", "guitar", 10, false],
    ["middleCherry", "drum", 17, true],
    ["middleCherry", "drum", 6, false],
  ] as const) {
    for (const order of [
      [0, 1, 2],
      [1, 0, 2],
      [1, 2, 0],
    ]) {
      let s = initial();
      s.mode = "rush";
      s.phase = "main";
      s.track = track;
      s.left = 4;
      // The centre reel misses a melon even when the left catches it.
      s.positions[0] = left;
      s.centers[0] = symbolAt(0, left);
      assert(start(s, role, () => 0.9));
      for (const i of order) {
        const spin = s.spin!;
        assert(stop(s, i, 0));
        assert.equal(
          victoryCue(s, spin),
          !s.parody && i === 0 && matched ? "victory" : "",
        );
        assert.equal(
          storyFrame(s, false)?.step,
          !s.parody && matched && spin.stopped.includes(0) ? "v" : undefined,
        );
        s = readTransfer(writeTransfer(snapshot(s))).s;
        assert.equal(
          storyFrame(s, false)?.step,
          !s.parody && matched && spin.stopped.includes(0) ? "v" : undefined,
        );
      }
      assert.equal(
        s.pay,
        matched
          ? role === "cherry"
            ? 2
            : role === "middleCherry"
              ? 15
              : 0
          : role === "middleCherry"
            ? 15
            : 0,
      );
      assert(s.hold?.right && s.hold.guaranteed);
      if (s.parody) {
        assert.equal(s.parody.id, "shinken");
        continue;
      }
      const total = s.hold.total!;
      assert.equal(s.hold.peak, total === 2 ? 1 : total);
      const levels =
        total === 2 ? [1, 1] : total === 3 ? [1, 3, 3] : [1, 3, 4, 4];
      for (let game = 1; game <= total; game++) {
        assert(start(s, "miss"));
        assert.equal(storyFrame(s, false)?.level, levels[game - 1]);
        assert.equal(
          storyFrame(s, false)?.step,
          game === total ? "final" : game,
        );
        for (const i of order) {
          const spin = s.spin!;
          assert(stop(s, i));
          assert.equal(victoryCue(s, spin), "");
          assert.equal(storyFrame(s, false)?.level, levels[game - 1]);
        }
      }
      assert(s.verdict?.won);
      assert.equal(!!s.verdict.guaranteed, matched);
    }
  }
});

await test("STランプVの点灯や当選だけでは無音。Vの対応役を引いたときだけ鳴る", () => {
  for (const [role, lv, sound] of [
    ["miss", 2, ""],
    ["replay", 0, ""],
    ["replay", 2, "victory"],
    ["chance", 2, "victory"],
    ["strong", 2, "victory"],
  ] as const) {
    const s = initial();
    s.mode = "rush";
    s.phase = "st";
    s.left = 3;
    s.stLamps[role === "replay" ? 0 : 3] = lv;
    assert(start(s, role, () => 0.02));
    const spin = s.spin;
    assert(spin);
    for (const i of [0, 1]) {
      assert(stop(s, i));
      assert.equal(victoryCue(s, spin), "");
      assert.notEqual(storyFrame(s, false)?.step, "v");
    }
    assert(stop(s, 2));
    if (role === "replay") assert(s.hold?.right);
    assert.equal(victoryCue(s, spin), sound);
    assert.equal(storyFrame(s, false)?.step, sound ? "v" : undefined);
  }
});
