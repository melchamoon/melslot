import test from "node:test";
import assert from "node:assert/strict";
import { drawRole } from "../src/engine/draw-role.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { symbolAt, wrap } from "../src/engine/reels.ts";
import {
  freezeColors,
  freezeDraw,
  freezeWins,
  prepareCZ,
  reviveRate,
} from "../src/engine/session-cz.ts";
import type { CZPreset } from "../src/engine/session-cz.ts";
import type { Flag, GameState, Party } from "../src/engine/types.ts";
import { storyBeat } from "../src/play-lines.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { malformed, snapshot } from "./support.ts";

function session(kind: Party, left = 5): GameState {
  return {
    ...initial(),
    mode: kind === "extra" ? "extra" : "cz",
    high: kind === "high",
    left,
  };
}
const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const noWin = () => 0.99;
function finish(s: GameState) {
  for (const i of [2, 0, 1])
    if (!s.spin!.stopped.includes(i)) assert(stop(s, i));
}
function play(s: GameState, role: Flag) {
  assert(start(s, role, noWin));
  const spin = s.spin!;
  finish(s);
  return spin;
}
const preset: CZPreset = {
  kind: "cz",
  game: 1,
  result: "auto",
};

await test("通常・超・和楽器はハズレと小役でフリーズ率を分け、レア役は緑以上、最終Gのレア役は虹", () => {
  for (const [kind, role, rate] of [
    ["cz", "miss", 0.3],
    ["cz", "replay", 0.6],
    ["cz", "bell", 0.6],
    ["high", "miss", 0.8],
    ["extra", "miss", 0.39],
    ["extra", "replay", 0.52],
    ["extra", "bell", 0.52],
  ] as const) {
    const rolls = [rate - 0.000001, 0, 0.99];
    const hit = freezeDraw(session(kind), role, () => rolls.shift() ?? 0.99);
    assert.deepEqual(hit, { event: "", color: "blue" });
    const quiet = freezeDraw(session(kind), role, () => rate);
    assert.deepEqual(quiet, { event: "", color: undefined });
  }
  for (const role of ["replay", "bell"] as const)
    assert.equal(freezeDraw(session("high"), role, noWin).color, "rainbow");
  for (const role of ["cherry", "melon", "chance"] as const) {
    for (const kind of ["cz", "high", "extra"] as const) {
      assert.equal(freezeDraw(session(kind), role, () => 0).color, "green");
      assert.equal(freezeDraw(session(kind), role, () => 0.5).color, "red");
      assert.equal(
        freezeDraw(session(kind), role, () => 0.875).color,
        "rainbow",
      );
      assert.deepEqual(freezeDraw(session(kind, 1), role, noWin), {
        event: "pass",
        color: "rainbow",
      });
    }
  }
  for (const kind of ["cz", "extra"] as const)
    assert.deepEqual(freezeDraw(session(kind), "strong", noWin), {
      event: "pass",
      color: "rainbow",
    });
  for (const color of freezeColors) {
    const rate = freezeWins[color] * (color === "rainbow" ? 1 : 0.955);
    const win = (r: number) =>
      freezeDraw(session("cz"), "miss", () => r, {
        ...preset,
        freeze: color,
      }).event;
    if (rate < 1) assert.equal(win(rate), "");
    assert.equal(win(rate - 0.000001), "pass");
  }
});

await test("CZの停止色は黄色を除いた4色で、レア役以外の理論当選率を維持する", () => {
  assert.deepEqual(freezeColors, ["blue", "green", "red", "rainbow"]);
  for (const [kind, expected] of [
    ["cz", 0.19575],
    ["high", 0.21825],
    ["extra", 0.2015],
  ] as const) {
    let winRate = 0;
    const s = session(kind);
    for (let i = 0; i < 4000; i++) {
      const rolls = [0, (i + 0.5) / 4000, 0.99];
      const { color } = freezeDraw(s, "bell", () => rolls.shift()!);
      assert(color);
      winRate += freezeWins[color] / 4000;
    }
    assert.ok(Math.abs(winRate - expected) < 1e-10, `${kind}: ${winRate}`);
  }
});

await test("上位の復活抽選は最終Gで通常抽選に落ちたときだけ1回", () => {
  for (const [kind, left, roll, calls, color] of [
    ["cz", 1, 0, 2, "blue"],
    ["extra", 2, 0, 1, undefined],
    ["extra", 1, 0.119374, 2, "rainbow"],
    ["extra", 1, 0.119375, 3, "blue"],
  ] as const) {
    let count = 0;
    // 0.9 skips the freeze. Only the revival draws a second time, and a lost
    // last game draws its losing color after it.
    const outcome = freezeDraw(session(kind, left), "miss", () =>
      ++count === 1 ? 0.9 : roll,
    );
    const success = color === "rainbow";
    assert.equal(count, calls);
    assert.equal(!!outcome.revive, success);
    assert.equal(outcome.event, success ? "pass" : "");
    assert.equal(outcome.color, color);
  }
  assert.equal(reviveRate, 0.125);
  // A detailed session left on the natural draw still gets its revival.
  const auto = freezeDraw(session("extra", 1), "miss", () => 0.01, {
    ...preset,
    freeze: "none",
  });
  assert.deepEqual(auto, { event: "pass", color: "rainbow", revive: true });
});

await test("最終Gは成立役と当落によらず必ず停止し、停止なしで外れた分は虹以外の色で外れのまま", () => {
  for (const kind of ["cz", "high", "extra"] as const)
    for (const role of ["miss", "replay", "bell"] as const) {
      // 超 always freezes on small roles.
      if (kind === "high" && role !== "miss") continue;
      for (const r of [0, 0.3, 0.6, 0.9, 0.999999]) {
        // The first roll skips the freeze, wagakki misses its revival, and
        // the losing color uses r.
        const rolls = [0.999999, ...(kind === "extra" ? [0.99] : []), r];
        const outcome = freezeDraw(session(kind, 1), role, () =>
          rolls.length ? rolls.shift()! : assert.fail("余分な抽選"),
        );
        assert.equal(outcome.event, "");
        assert.notEqual(outcome.color, undefined);
        assert.notEqual(outcome.color, "rainbow");
      }
      // A debug "none" on the last game still freezes.
      const none = freezeDraw(session(kind, 1), role, () => 0.99, {
        ...preset,
        kind,
        result: "miss",
        freeze: "none",
      });
      assert.deepEqual(none, { event: "", color: "red" });
    }
});

await test("全種類のCZで1G目から最終Gまで、当選したそのゲームで一度だけ報酬へ進む", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    const max = kind === "extra" ? 10 : 8;
    for (let g = 1; g <= max; g++) {
      const s = session(kind, max);
      for (let n = 1; n < g; n++) {
        play(s, "miss");
        assert.equal(s.left, max - n);
        assert.equal(s.mode, kind === "extra" ? "extra" : "cz");
        assert.equal(s.verdict, null);
      }
      const first = play(s, "strong");
      assert.equal(first.nextFreeze, "rainbow");
      assert.equal(s.czFreeze, "rainbow");
      assert.equal(s.mode, kind === "extra" ? "rush" : "bonus");
      assert.equal(s.bonusType, kind === "extra" ? "" : "opening");
      assert.equal(s.left, kind === "extra" ? 50 : 100);
      assert.equal(s.upper, kind === "extra");
      assert.equal(s.games, g);
      assert.equal(s.coins, 500 - g * 3 + 1);
      assert.equal(s.verdict?.kind, kind === "extra" ? "upper" : "opening");
      const t = reload(s);
      assert(start(t, "bell", noWin));
      assert.equal(t.verdict, null);
      assert(t.spin);
      assert.equal(t.spin.freeze, "rainbow");
      assert.equal(t.czFreeze, "");
      assert.deepEqual(t.spin.verdict, s.verdict);
      assert.deepEqual(t.centers, [7, 7, 7]);
      for (const i of t.spin.nav ?? [2, 0, 1]) stop(t, i);
      assert.equal(t.games, g + 1);
      assert.equal(t.left, kind === "extra" ? 50 : 85);
    }
  }
});

await test("外れフリーズの次の通常回転と途中復元はずらしたリール位置から始まる", () => {
  const s = session("cz");
  s.czFreeze = "blue";
  const from = s.positions.slice();
  assert(start(s, "miss", noWin));
  const shifted = from.map((p, i) => wrap(p + (i === 1 ? 1 : -1)));
  assert.deepEqual(s.positions, shifted);
  assert.deepEqual(
    s.centers,
    shifted.map((p, i) => symbolAt(i, p)),
  );
  assert.deepEqual(reload(s).positions, shifted);
  for (const i of [0, 2, 1]) assert(stop(s, i, 0));
  assert.equal(s.lastRole, "miss");
});

await test("スイカの虹フリーズで即移行し、途中復元と取りこぼしは払い出しだけに影響", () => {
  const base = session("cz", 3);
  // 0.9 picks the rainbow among green, red and rainbow.
  const rolls = [0.9, 0.76, 0.8];
  assert(start(base, "melon", () => rolls.shift() ?? 0.99));
  assert.equal(base.spin!.event, "pass");
  const won = reload(base);
  finish(won);
  assert.equal(won.pay, 5);
  assert(stop(base, 0, 0));
  const missed = reload(base);
  assert(stop(missed, 1, 0));
  assert(stop(missed, 2, 0));
  assert.equal(missed.pay, 0);
  assert.equal(won.coins - missed.coins, 5);
  for (const s of [reload(won), reload(missed)]) {
    assert.equal(s.bonusType, "opening");
    assert.equal(s.left, 100);
    assert.equal(s.at, 1);
    assert.deepEqual(s.verdict, { won: true, kind: "opening", clip: "live" });
    assert.equal(s.games, 1);
    assert.equal(s.meters[1].clearance, 1);
  }
});

await test("フリーズしない外れは次のレバーも静かで、役別の会話も重ねない", () => {
  for (const [kind, role] of [
    ["extra", "bell"],
    ["cz", "replay"],
    ["cz", "miss"],
  ] as const) {
    const s = session(kind);
    const values = [0.99];
    assert(start(s, role, () => values.shift() ?? 0));
    assert.equal(s.spin!.event, "");
    assert.equal(s.spin!.nextFreeze, undefined);
    assert.equal(storyBeat(s), undefined);
  }
});

await test("小役のフリーズは次のレバーで再生し、BET・再読込を挟んでもその1回だけ", () => {
  const s = session("cz");
  prepareCZ(s, { ...preset, result: "miss", freeze: "red" });
  const miss = play(s, "bell");
  assert.equal(miss.event, "");
  assert.equal(miss.nextFreeze, "red");
  assert.equal(miss.freeze, undefined);
  assert.equal(miss.revive, undefined);
  const held = reload(s);
  assert.equal(held.czFreeze, "red");
  // This lever shows the red freeze. Its own strong role waits for the next.
  assert(start(held, "strong", () => 0.5));
  assert.equal(held.spin!.freeze, "red");
  assert.equal(held.spin!.nextFreeze, "rainbow");
  assert.equal(held.czFreeze, "");
  assert.deepEqual(reload(held).spin, held.spin);
  finish(held);
  assert.equal(held.bonusType, "opening");
  assert.equal(held.czFreeze, "rainbow");
  const broken = JSON.parse(writeTransfer(snapshot(held))).data;
  broken.s.czFreeze = "white";
  assert.equal(readTransfer(malformed(broken)).s.czFreeze, "");
  assert(start(held, "miss", noWin));
  assert.equal(held.spin!.freeze, "rainbow");
  assert.equal(held.spin!.nextFreeze, undefined);
  const spun = JSON.parse(writeTransfer(snapshot(held))).data;
  spun.s.spin.freeze = "white";
  assert.throws(() => readTransfer(malformed(spun)), /invalid spin/);
});

await test("旧黄色のフリーズは停止予約中も消化中も緑へ復元し、当落を保持する", () => {
  const s = session("cz");
  prepareCZ(s, { ...preset, result: "miss", freeze: "green" });
  play(s, "bell");
  const pending = JSON.parse(writeTransfer(snapshot(s))).data;
  pending.s.czFreeze = "yellow";
  const restored = readTransfer(malformed(pending)).s;
  assert.equal(restored.czFreeze, "green");
  assert.equal(restored.verdict, null);
  prepareCZ(restored, { ...preset, result: "now", freeze: "green" });
  assert(start(restored, "bell", noWin));
  const rolling = JSON.parse(writeTransfer(snapshot(restored))).data;
  rolling.s.spin.freeze = rolling.s.spin.nextFreeze = "yellow";
  const held = readTransfer(malformed(rolling)).s;
  assert.equal(held.spin!.freeze, "green");
  assert.equal(held.spin!.nextFreeze, "green");
  assert.equal(held.spin!.event, "pass");
  finish(held);
  assert.equal(held.bonusType, "opening");
  assert.equal(held.czFreeze, "green");
});

await test("最終Gの外れフリーズは失敗の告知と同じレバーで再生する", () => {
  const s = session("cz", 1);
  prepareCZ(s, {
    ...preset,
    game: 8,
    result: "miss",
    freeze: "green",
  });
  play(s, "cherry");
  assert.equal(s.mode, "normal");
  assert.deepEqual(s.verdict, { won: false, kind: "cz" });
  assert.equal(s.czFreeze, "green");
  assert(start(s, "miss", noWin));
  assert.equal(s.spin!.freeze, "green");
  assert.deepEqual(s.spin!.verdict, { won: false, kind: "cz" });
});

await test("ローカル指定は次のレバーだけ。保存した復活を破損させたら拒否し、現行のENCOREは引き継ぐ", () => {
  const s = initial();
  prepareCZ(s, { ...preset, result: "revive" });
  assert(start(s, "miss", noWin));
  assert.equal(s.mode, "extra");
  assert.equal(s.left, 1);
  assert.equal(s.spin!.revive, true);
  assert.equal(s.spin!.nextFreeze, "rainbow");
  const broken = JSON.parse(writeTransfer(snapshot(s))).data;
  broken.s.left = 2;
  assert.throws(
    () => readTransfer(malformed(broken)),
    /invalid session revival/,
  );
  broken.s.left = 1;
  broken.s.spin.revive = "yes";
  assert.throws(() => readTransfer(malformed(broken)), /invalid spin/);
  broken.s.spin.revive = true;
  broken.s.spin.event = "";
  assert.throws(() => readTransfer(malformed(broken)), /invalid spin/);
  const saved = reload(s);
  finish(saved);
  assert.equal(saved.mode, "rush");
  assert.equal(saved.upper, true);
  assert.match(saved.message, /復活/);
  assert.equal(saved.czFreeze, "rainbow");
  const next = play(saved, "miss");
  assert.equal(next.freeze, "rainbow");
  assert.equal(saved.left, 50);
  assert.equal(saved.top, 1);
});

await test("上位CZの成功から特化ゾーンに昇格しても当該Gの小役を上書きしない", () => {
  const s = session("extra", 1);
  // 0.2 draws the bell, 0 freezes it and 0.99 picks the rainbow.
  const rolls = [0.2, 0, 0.99, 0.01];
  assert(start(s, "", () => rolls.shift() ?? 0.9));
  assert.equal(s.spin!.role, "bell");
  assert.equal(s.spin!.event, "legend");
  finish(s);
  assert.equal(s.pay, 15);
  assert.equal(s.mode, "legend");
  assert.equal(s.left, 7);
});

await test("和楽器の最終Gは当落と虹を維持し、出現率と期待度が色順になる", () => {
  for (const [setting, target] of [
    [6, [0.3515, 0.2498, 0.2314, 0.1672]],
    [7, [0.3346, 0.2384, 0.2216, 0.2054]],
  ] as const) {
    const s = session("extra", 1);
    s.setting = setting;
    const counts = freezeColors.map(() => ({ seen: 0, won: 0 }));
    let seed = 1234567;
    const random = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 2 ** 32;
    };
    const samples = 200000;
    for (let i = 0; i < samples; i++) {
      const outcome = freezeDraw(
        s,
        drawRole("extra", random(), setting),
        random,
      );
      const index = freezeColors.indexOf(outcome.color!);
      counts[index].seen++;
      if (outcome.event === "pass") counts[index].won++;
    }
    counts.forEach((count, i) => {
      assert(Math.abs(count.seen / samples - target[i]) < 0.004);
      if (i > 0) {
        assert(counts[i - 1].seen > count.seen);
        assert(counts[i - 1].won / counts[i - 1].seen < count.won / count.seen);
      }
    });
    assert.equal(counts[3].seen, counts[3].won);
  }
});
