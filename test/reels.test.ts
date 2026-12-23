import type { GameState } from "../src/engine/types.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { strips, period, wrap, stopCount } from "../src/engine/reels.ts";
import { initial, start, stop } from "../src/engine/game.ts";

await test("配列表の20番から01番。金7を足さず、3本で10種類", () => {
  const names = "赤鈴桜青瓜黒再奏茶塔";
  assert.deepEqual(
    strips.map((strip) => strip.map((i) => names[i]).join("")),
    [
      "再青茶瓜鈴再赤奏赤鈴再塔奏瓜鈴再黒桜瓜鈴",
      "再塔奏鈴茶再鈴赤鈴瓜再塔黒鈴瓜再鈴青鈴茶",
      "鈴黒奏瓜再鈴赤奏赤再鈴茶奏瓜再鈴青奏瓜再",
    ],
  );
  assert.equal(new Set(strips.flat()).size, 10);
  assert.equal(stopCount, 20);
  assert.equal(wrap(-1), 19);
  assert.equal(wrap(20), 0);
});

const orders = ["012", "021", "102", "120", "201", "210"];
const at = (s: GameState, rows: number[]) =>
  s.positions.map((p, i) => strips[i][wrap(p + rows[i])]);
function checkMiss(s: GameState) {
  for (const line of [
    [-1, -1, -1],
    [0, 0, 0],
    [1, 1, 1],
    [-1, 0, 1],
    [1, 0, -1],
  ]) {
    const ids = at(s, line);
    assert.notEqual(ids[0], 2);
    assert(new Set(ids).size > 1);
  }
  assert.notDeepEqual(s.centers, [6, 6, 7]);
}

await test("全停止順、各20コマの独立した停止入力でハズレが入賞形にならない", () => {
  const s = initial();
  const times = Array.from(
    { length: stopCount },
    (_, i) => ((i + 0.5) * period) / stopCount,
  );
  for (const order of orders) {
    for (const a of times)
      for (const b of times)
        for (const c of times) {
          s.coins = 500;
          s.since = 0;
          start(s, "miss", () => 0.99);
          const input = [a, b, c];
          for (const digit of order)
            stop(s, Number(digit), input[Number(digit)]);
          assert.deepEqual(s.centers, at(s, [0, 0, 0]));
          checkMiss(s);
        }
  }
});
await test("各役の停止形と払出が停止順によらず一致する", () => {
  for (const [flag, positions, pay] of [
    ["cherry", [16, 10, 5], 2],
    ["chance", [15, 0, 2], 1],
    ["strong", [11, 11, 3], 1],
    ["middleCherry", [17, 12, 0], 15],
    ["melon", [14, 14, 2], 5],
  ] as const) {
    for (const order of orders) {
      // The BARs of a middle cherry join in only after the left reel.
      if (flag === "middleCherry" && order[0] !== "0") continue;
      const s = initial();
      start(s, flag, () => 0.9);
      for (const digit of order) stop(s, Number(digit));
      assert.deepEqual(s.positions, positions);
      assert.deepEqual(s.centers, at(s, [0, 0, 0]));
      assert.equal(s.pay, pay);
      assert.equal(s.lastRole, flag);
    }
  }
});

await test("右の下側の赤7はスイカの代用。全20コマ・全停止順で4コマ以内に入賞する", () => {
  for (const order of orders) {
    for (let from = 0; from < stopCount; from++) {
      const s = initial();
      assert(start(s, "melon", () => 0.98));
      const aims = [14, 14, from];
      for (const digit of order) {
        const i = Number(digit);
        const steps = wrap(s.positions[i] - aims[i]) || stopCount;
        assert(stop(s, i, ((steps - 0.5) * period) / stopCount));
      }
      const expected = wrap(from - (wrap(from - 2) % 5));
      assert.deepEqual(s.positions, [14, 14, expected]);
      assert.deepEqual(at(s, [-1, 0, 1]), [4, 4, expected === 7 ? 0 : 4]);
      assert.equal(s.lastRole, "melon");
      assert.equal(s.pay, 5);
    }
  }
});

await test("押し順ベルは、ナビの順に狙う7から止めたときだけ中段に揃って15枚。外すと必ず1枚", () => {
  const answers = orders
    .slice(2)
    .flatMap((order) => [[order, "red"] as const, [order, "blue"] as const]);
  for (const [i, [answer, seven]] of answers.entries()) {
    for (const sequence of orders)
      for (let pos = 0; pos < stopCount; pos++) {
        const s: GameState = {
          ...initial(),
          mode: "bonus",
          bonusType: "opening",
          left: 100,
        };
        start(s, "bell", () => (i + 0.5) / 8);
        assert.equal(s.spin!.nav!.join(""), answer);
        assert.equal(s.spin!.answer?.seven, seven);
        const first = Number(sequence[0]);
        const from = wrap(s.positions[first] - (pos + 1));
        for (const index of sequence)
          stop(s, Number(index), ((pos + 0.5) * period) / stopCount);
        const win =
          sequence === answer &&
          (wrap(from - (first === 1 ? 3 : 5)) < 10 ? "red" : "blue") === seven;
        assert.equal(s.pay, win ? 15 : 1);
        assert.equal(
          at(s, [0, 0, 0]).every((v) => v === 1),
          win,
        );
        assert.equal(s.meters[1].mistakes, Number(!win));
        assert.equal(s.lastRole, win ? "bell" : "miss");
        assert.equal(
          s.message,
          win ? "" : sequence === answer ? "目押しミス" : "押し順ミス",
        );
      }
  }
});

await test("全役で第1停止から第3停止まで4コマ以内に止まる", () => {
  for (const flag of [
    "bell",
    "replay",
    "cherry",
    "melon",
    "chance",
    "strong",
    "miss",
    "common",
    "legend",
    "middleCherry",
  ] as const)
    for (const order of orders)
      for (let k = 0; k < stopCount; k++) {
        const s = initial();
        start(s, flag, () => 0.91);
        const spin = s.spin!;
        for (const n of order) {
          const i = Number(n);
          const from = wrap(s.positions[i] - k);
          stop(s, i, (k * period) / stopCount);
          assert(wrap(from - s.positions[i]) <= 4);
        }
        // DUAL DRIVE outside extra draws the hidden premium role.
        if (flag === "legend") {
          assert.equal(s.hits, 1);
          assert.equal(s.lastRole, "miss");
          assert.deepEqual(s.centers, spin.centers);
          checkMiss(s);
        }
      }
});
await test("スイカとBARは止めた位置から4コマまで引き込む。取りこぼしても当選と進行を保つ", () => {
  for (const flag of ["melon", "cherry"] as const) {
    for (const mode of ["normal", "rush", "cz", "bonus", "legend"] as const) {
      const a = initial();
      if (mode === "legend") {
        start(a, "legend", () => 0.4);
        for (const i of [0, 1, 2]) stop(a, i);
      } else if (mode === "rush") {
        a.mode = "rush";
        a.left = 30;
        a.phase = "main";
        a.track = flag === "melon" ? "guitar" : "drum";
      } else if (mode === "bonus") {
        a.mode = "bonus";
        a.bonusType = "bonus";
        a.left = 75;
      } else if (mode === "cz") {
        a.mode = "cz";
        a.left = 7;
      } else a.boost = 15;
      // Pin a known origin so the inputs cover exactly 0, 4 and 5 cells.
      a.verdict = null;
      a.positions = flag === "melon" ? [14, 14, 2] : [16, 10, 5];
      a.centers = at(a, [0, 0, 0]);
      // Vary only the brake timing.
      assert(start(a, flag, () => 0.13));
      const results = [0, 4, 5].map((gap) => {
        const s = structuredClone(a);
        const times = [
          ((stopCount - gap) * period) / stopCount - 10,
          period - 10,
          period - 10,
        ];
        // For watermelon, the next left target is only 5 stops away.
        // Offset the middle instead to place it in the 10-stop gap.
        if (flag === "melon") {
          times[0] = period - 10;
          times[1] = ((stopCount - gap) * period) / stopCount - 10;
        }
        for (const i of [2, 0, 1]) stop(s, i, times[i]);
        return s;
      });
      const [perfect, pulled, failed] = results;
      assert.deepEqual(perfect, pulled);
      assert.equal(perfect.pay, flag === "melon" ? 5 : 2);
      assert.equal(failed.pay, 0);
      assert.equal(failed.lastRole, "miss");
      assert.equal(perfect.coins - failed.coins, perfect.pay);
      for (const key of [
        "mode",
        "left",
        "skills",
        "points",
        "legend",
        "cue",
        "boost",
        "lastClip",
        "since",
      ] as const)
        assert.deepEqual(failed[key], perfect[key]);
      if (mode === "normal") assert.equal(failed.cue?.left, 8);
      if (mode === "rush") {
        assert(failed.hold);
        const { vMissed, ...story } = failed.hold;
        assert.deepEqual(story, perfect.hold);
        // The melon miss is on the centre reel, so the left already earned V.
        assert.equal(vMissed, flag === "cherry" ? true : undefined);
      } else assert.deepEqual(failed.hold, perfect.hold);
    }
  }
});
