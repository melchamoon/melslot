import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { rareRole } from "../src/engine/rules.ts";
import { rareNavigation } from "../src/play-lines.ts";
import { parkDisplay, parkGates, type ParkTone } from "../src/engine/park.ts";

// Play each gate equally often. This measures the conversation and eventual
// destination together, including upgrades, not the overall machine payout.
for (const setting of [1, 6] as const) {
  await test(
    "設定" +
      setting +
      "の夜の公園。赤・特別は練習を強く示唆し、通常へ戻る余地もある",
    (t) => {
      let seed = 1234567 ^ (setting << 28);
      function random() {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        return (seed >>> 0) / 4294967296;
      }
      const pair = () => ({ total: 0, hit: 0 });
      const lines = { normal: pair(), red: pair(), special: pair() };
      const hot = pair();
      const all = pair();
      const gates = [];
      for (const gate of parkGates) {
        const visit = pair();
        entry: for (let sample = 0; sample < 10000; sample++) {
          const s = initial();
          s.liveEnded = true;
          s.setting = setting;
          s.since = gate - 1;
          const speech: ParkTone[] = [];
          do {
            assert(start(s, "", random));
            const p = parkDisplay(s);
            // A direct AT or middle cherry replaces the park destination.
            if (!s.spin?.park) {
              assert(
                s.spin!.pledge ?? ["at", "legend"].includes(s.spin!.event),
              );
              continue entry;
            }
            assert(p);
            if (!p.quiet) speech.push(p.tone);
            // Red words answer a rare role, and never appear without one.
            const rare = rareRole(s.spin.role);
            if (p.tone !== "special") assert.equal(p.tone === "red", rare);
            assert(!rareNavigation(s));
            for (const reel of [0, 1, 2]) assert(stop(s, reel));
          } while (s.park?.left);
          const hit = Number(!!s.cue);
          for (const sampleGroup of [visit, all]) {
            sampleGroup.total++;
            sampleGroup.hit += hit;
          }
          for (const tone of speech) {
            lines[tone].total++;
            lines[tone].hit += hit;
          }
          if (speech.some((tone) => tone !== "normal")) {
            hot.total++;
            hot.hit += hit;
          }
        }
        assert(
          visit.total > 9500 &&
            visit.hit > visit.total / 2 &&
            visit.hit < visit.total,
        );
        gates.push({ gate, ...visit });
      }
      const rate = (v: ReturnType<typeof pair>) => v.hit / v.total;
      assert(hot.total > all.total / 2 && hot.total < (all.total * 3) / 4);
      assert(rate(hot) > 0.85 && rate(hot) < 1);
      assert(rate(lines.normal) < rate(lines.red));
      assert(rate(lines.red) > 0.85 && rate(lines.red) < 1);
      assert(rate(lines.special) > rate(lines.red) && rate(lines.special) < 1);
      t.diagnostic(JSON.stringify({ setting, all, gates, hot, lines }));
    },
  );
}
