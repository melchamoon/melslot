import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { payoutCue, victoryCue } from "../src/engine/sound-cues.ts";

await test("STのV確定は取りこぼしでも第3停止で昇格音。入賞音は成立したラインだけ", () => {
  for (const [phase, roll, role] of [
    ["intro", 0.008, "cherry"],
    ["main", 0.014, "melon"],
    ["st", 0.00001, "middleCherry"],
  ] as const) {
    for (const elapsed of [0, 250]) {
      const s = initial();
      s.mode = "rush";
      s.phase = phase;
      s.track = phase === "main" ? "guitar" : "drum";
      s.left = 4;
      assert(start(s, "", () => roll));
      const spin = s.spin;
      assert(spin);
      assert.equal(spin.role, role);
      assert.equal(victoryCue(s, spin), "");
      for (const i of [1, 0]) {
        assert(stop(s, i, elapsed));
        assert.equal(victoryCue(s, spin), "");
      }
      assert(stop(s, 2, elapsed));
      assert.equal(victoryCue(s, spin), "rise");
      assert.equal(
        payoutCue(s, spin),
        role !== "middleCherry" && elapsed ? role : "",
      );
      if (role !== "middleCherry" && !elapsed) assert.equal(s.pay, 0);
      assert(start(s, "miss"));
      const next = s.spin;
      assert(next);
      for (const i of [0, 1, 2]) assert(stop(s, i));
      assert.equal(victoryCue(s, next), "");
    }
  }
});

await test("スキルVの点灯や当選だけでは無音。Vの対応役を引いたときだけ鳴る", () => {
  for (const [role, sound] of [
    ["miss", ""],
    ["replay", ""],
    ["chance", "rise"],
    ["strong", "rise"],
  ] as const) {
    const s = initial();
    s.mode = "rush";
    s.phase = "st";
    s.left = 3;
    s.skills[3] = 2;
    assert(start(s, role, () => 0.02));
    const spin = s.spin;
    assert(spin);
    for (const i of [0, 1, 2]) assert(stop(s, i));
    if (role === "replay") assert(s.hold?.right);
    assert.equal(victoryCue(s, spin), sound);
  }
});
