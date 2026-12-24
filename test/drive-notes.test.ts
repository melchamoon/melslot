import assert from "node:assert/strict";
import test from "node:test";
import { payNotes } from "../src/debug/stages.ts";
import { wordless } from "../src/sky/faces.ts";
import { createNotes } from "../src/sky/notes.ts";
import { openBench } from "./stage-bench.ts";

/** The glass over DUAL BONUS with its own clock and a readout to fill. */
function open(calm = false) {
  const { world, booked, cues, pressed, frame: tick } = openBench(wordless);
  world.calm = calm;
  const held: number[] = [];
  /** When a number in a new colour hits the glass. */
  const lit: { tier: string; at: number }[] = [];
  const flashes: number[] = [];
  const flare = world.flare.bind(world);
  world.flare = (...light) => {
    flashes.push(performance.now());
    flare(...light);
  };
  let arrivals = 0;
  const notes = createNotes(world, {
    aim: () => ({ x: 1200, y: 40, height: 34 }),
    hold: (medals) => {
      held.push(medals);
    },
    arrive: () => {
      arrivals++;
    },
    shine: (tier) => {
      if (tier) lit.push({ tier, at: performance.now() });
    },
  });
  const run = (ms: number) => {
    for (const end = performance.now() + ms; performance.now() < end;)
      tick(
        () => notes.step(),
        () => {
          notes.drawLight();
          notes.drawNumber();
        },
      );
  };
  return {
    notes,
    booked,
    cues,
    pressed,
    held,
    lit,
    flashes,
    run,
    left: () => held.at(-1),
    arrivals: () => arrivals,
    /** The three stops, up to the moment of the last one. */
    stop: (amount: number, gap = 300) => {
      notes.charge(1, 1, amount);
      run(gap);
      notes.charge(0, 2, amount);
      run(gap);
      booked.length = held.length = lit.length = flashes.length = 0;
      notes.award(2, amount);
      return performance.now();
    },
    /** Until all medals are in the readout. */
    settle: () => {
      const from = performance.now();
      while (held.at(-1)) {
        assert(performance.now() - from < 12000, "the medals never arrive");
        run(1);
      }
      return performance.now();
    },
  };
}

// 小さい上乗せほど短く、大きい上乗せほど長い。
const lengths: Record<(typeof payNotes)[number], [number, number]> = {
  30: [1000, 2000],
  50: [1000, 2000],
  100: [2000, 3200],
  300: [4000, 6500],
  500: [5000, 8000],
};

await test("DUAL BONUSの上乗せは、数字が音の打点で当たり、LASTに過不足なく加わる", () => {
  for (const amount of payNotes)
    for (const gap of [30, 170, 300, 410]) {
      const { stop, settle, booked, held, lit, left, arrivals } = open();
      const pressed = stop(amount, gap);
      assert.equal(left(), amount);
      const took = settle() - pressed;
      const [least, most] = lengths[amount];
      assert(took >= least && took <= most, `${amount}枚 ${took}ms`);
      assert.equal(arrivals(), 1);
      for (const [i, medals] of held.entries())
        assert(!i || medals <= held[i - 1] || held[i - 1] === 0);
      assert(lit.length);
      for (const { tier, at } of lit) {
        // A small number appears with the strike under the finger.
        const heard = tier === "small" ? [pressed + 60] : booked;
        const gaps = heard.map((moment) => Math.abs(moment - at));
        assert(Math.min(...gaps) < 17, `${amount}枚 ${Math.min(...gaps)}ms`);
      }
      assert.equal(
        lit.at(-1)?.tier,
        amount < 100 ? "small" : amount < 300 ? "medium" : "large",
      );
    }
});

await test("100枚以上は専用の音で押した手応えを出し、数字が増えていく拍に和音を鳴らさない", () => {
  for (const amount of [100, 300, 500]) {
    const { stop, settle, cues, pressed } = open();
    stop(amount);
    settle();
    assert.deepEqual(pressed, ["chargeOne", "chargeTwo", "payPress"]);
    // One clap for every hundred on the way to the total.
    const claps = Math.max(1, amount / 100 - 1);
    assert.equal(cues.filter((cue) => cue === "clap").length, claps);
    assert(!cues.includes("power"), amount + "枚");
  }
});

await test("上乗せの途中でレバーを叩くと、残りの枚数がすぐLASTに入る", () => {
  for (const amount of payNotes)
    for (let after = 0; after < 6500; after += 130) {
      const { notes, stop, settle, run, left } = open();
      stop(amount);
      run(after);
      const from = performance.now();
      const due = left();
      notes.finish();
      const took = settle() - from;
      assert(took < 1000, `${amount}枚 ${after}ms: ${took}ms`);
      if (due) assert.equal(left(), 0);
      // The next game may add medals again at once.
      stop(30, 40);
      assert.equal(left(), 30);
      settle();
      run(4000);
      assert(notes.idle, `${amount}枚 ${after}ms`);
    }
});

await test("上乗せの白い光は1秒に3回までで、動きを減らす設定では光らない", () => {
  for (const amount of payNotes) {
    const { stop, settle, flashes } = open();
    stop(amount);
    settle();
    for (const [i, at] of flashes.entries())
      assert(!i || at - flashes[i - 1] >= 330, `${amount}枚`);
  }
  const { stop, settle, left } = open(true);
  stop(500);
  settle();
  assert.equal(left(), 0);
});

await test("メニューや再読み込みでは、上乗せを終えた枚数だけを残す", () => {
  const { notes, stop, run, left } = open();
  stop(300);
  run(900);
  notes.rest();
  assert.equal(left(), 0);
  run(100);
  assert(notes.idle);
});
