import assert from "node:assert/strict";
import test from "node:test";
import { drawRole } from "../src/engine/draw-role.ts";
import {
  drawTurn,
  openSky,
  stopTurn,
  sum,
  type SkyAmount,
} from "../src/engine/sky.ts";
import {
  climbGames,
  climbTop,
  drawClimb,
  flyOn,
  openClimb,
} from "../src/engine/climb.ts";
import type { Role } from "../src/engine/types.ts";
import { type ClimbView, climbZone } from "../src/sky/climb.ts";
import { createClosing } from "../src/sky/closing.ts";
import { createHud, foil, inside } from "../src/sky/hud.ts";
import { numberLength } from "../src/sky/numerals.ts";
import { mineZone, type MineView } from "../src/sky/mine.ts";
import type { Zone } from "../src/sky/scene.ts";
import { openBench } from "./stage-bench.ts";
import { dice } from "./support.ts";

/** One stage with its own clock. */
function open(zone: Zone = mineZone) {
  const bench = openBench(zone.words);
  const { world, booked, cues, pressed, hold, frame: tick } = bench;
  const hud = createHud(world);
  const { scene, card } = zone.assemble(world, hud);
  const closing = createClosing(world, hud, card);
  const frame = () =>
    tick(
      (dt) => {
        scene.step(dt);
        closing.step(dt);
        hud.step(dt);
      },
      () => {
        scene.draw();
        closing.draw();
        scene.drawCall?.();
        hud.drawPops();
        hud.drawTotal();
      },
    );
  const run = (ms: number) => {
    for (const end = performance.now() + ms; performance.now() < end;) frame();
  };
  return {
    world,
    hud,
    scene,
    closing,
    booked,
    cues,
    pressed,
    run,
    hold,
    finish() {
      for (let i = 0; world.busy; i++) {
        assert(i < 1500, "the stage never comes to rest");
        frame();
      }
    },
  };
}

await test("突入の見出しが液晶を覆う間は四隅の表示を隠し、去ると0.25秒で現れる", () => {
  const { hud } = open(climbZone);
  assert.equal(hud.clear, 1);
  hud.step(0.016, true);
  assert.equal(hud.clear, 0);
  hud.step(0.125);
  assert.equal(hud.clear, 0.5);
  hud.step(0.2);
  assert.equal(hud.clear, 1);
});

await test("予約した音の打点と、数字が当たる瞬間のずれは半フレーム以内", () => {
  const { world, booked, run } = open();
  const seen: number[] = [];
  const rng = dice(5);
  for (let i = 0; i < 40; i++) {
    world.land(world.time + 0.05 + rng() * 3, "crash", () => {
      seen.push(world.momentOf(world.time));
    });
  }
  run(3200);
  assert.equal(seen.length, booked.length);
  booked.sort((a, b) => a - b);
  for (const [i, moment] of seen.entries())
    assert(Math.abs(moment - booked[i]) < 9, `${moment - booked[i]}ms`);
  // A strike under the finger shows its number when it is heard, not before.
  const pressed = performance.now();
  let shown = 0;
  world.strike("stop", () => (shown = world.momentOf(world.time)));
  run(200);
  assert(Math.abs(shown - pressed - 60) < 17, `${shown - pressed}ms`);
});

type Stage = ReturnType<typeof open>;
function play(
  stage: Stage,
  a: SkyAmount,
  role: Role,
  rng: () => number,
  first: boolean,
) {
  drawTurn(a, role, rng);
  const { turn } = a;
  assert(turn);
  const view = (stops: number): MineView => ({
    a: structuredClone(a),
    turn: structuredClone(turn),
    total: a.value,
    heat: turn.heat,
    stops,
    over: stops === 3 && !turn.load,
  });
  const { hud, scene, closing, hold, run } = stage;
  if (closing.open) closing.revive();
  if (first) scene.rest(view(0));
  scene.lever(view(0), first);
  run(500);
  let done = false;
  for (const [i, reel] of [2, 0, 1].entries()) {
    const before = a.value;
    done = stopTurn(a, reel, i + 1);
    // The finger stays on the last button for a while. Until it leaves, the
    // glass keeps the closing shell to itself.
    hold(i === 2);
    scene.stop(view(i + 1), reel);
    run(900);
    assert(hud.goal <= before + sum(turn.gains[i]), "the total gives it away");
    hold(false);
  }
  stage.finish();
  return done;
}

await test("画面に積み上がる枚数は、保存した枚数と一致する", () => {
  for (let seed = 0; seed < 120; seed++) {
    const rng = dice(seed * 97 + 11);
    const stage = open();
    const { hud, closing } = stage;
    const a = openSky();
    for (let done = false; !done;) {
      const first = !a.games;
      done = play(stage, a, drawRole(rng(), 6), rng, first);
      assert.equal(hud.goal, a.value, `${seed} ${a.games}`);
      if (!done && !a.turn?.returns) continue;
      closing.begin(a.value);
      stage.finish();
      assert.equal(hud.goal, a.value);
    }
  }
});

await test("DUAL DRIVEの合計は停止した分だけ積み上がり、終了画面でも保存した枚数と一致する", () => {
  for (let seed = 0; seed < 60; seed++) {
    const rng = dice(seed * 31 + 7);
    const stage = open(climbZone);
    const { hud, scene, closing, hold, run } = stage;
    const climb = openClimb();
    let left = climbGames;
    let total = 0;
    for (let done = false; !done;) {
      const first = !climb.turn;
      const role = drawRole(rng(), 1);
      const before = left;
      const turn = (climb.turn = drawClimb(climb, left, role, rng));
      const view = (stops: number): ClimbView => ({
        total,
        heat: turn.heat,
        stops,
        over: stops === 3 && turn.ends,
        stage: climb.stage,
        stay: climb.stay + (stops % 3) / 3,
        left,
        extra: !before,
        turn: structuredClone(turn),
      });
      if (closing.open) closing.revive();
      if (first) scene.rest(view(0));
      scene.lever(view(0), first);
      run(500);
      for (const [i, reel] of [2, 0, 1].entries()) {
        total += turn.gains[i];
        if (i === 2) left = flyOn(climb, left);
        hold(i === 2);
        scene.stop(view(i + 1), reel);
        run(700);
        assert(hud.goal <= total, "the total gives it away");
        hold(false);
      }
      stage.finish();
      assert.equal(hud.goal, total, `${seed} ${climb.games}`);
      if (!turn.ends) continue;
      closing.begin(total);
      stage.finish();
      assert.equal(hud.goal, total);
      done = !turn.returns;
    }
  }
});

await test("4桁の上乗せも液晶からはみ出さず、収まる数字の位置は変えない", () => {
  for (const text of ["+50", "+500", "+1000"]) {
    const half = numberLength(text, 224) / 2;
    for (const x of [0, 968, 1280]) {
      const seat = inside(text, x, 224);
      assert(seat - half > 0 && seat + half < 1280, `${text} ${x}`);
    }
  }
  assert.equal(inside("+500", 940, 224), 940);
});

await test("上乗せの数字は300枚から虹になる", () => {
  assert.deepEqual([200, 250, 299].map(foil), ["gold", "gold", "gold"]);
  assert.deepEqual([300, 500, 1000].map(foil), ["prism", "prism", "prism"]);
});

await test("上乗せの合計は、ゾーンと枚数にかかわらず専用の1音だけで鳴る", () => {
  const totals = [300, 400, 450, 500, 600, 1000, 1500, 9990];
  for (const zone of [mineZone, climbZone])
    for (const total of totals) {
      const stage = open(zone);
      stage.closing.begin(total);
      stage.finish();
      assert.equal(stage.hud.goal, total);
      assert.deepEqual(stage.cues, ["finale"], `${zone.id} ${total}`);
    }
});

const idle = {
  gains: [0, 0, 0],
  heat: 0,
  rise: false,
  ends: false,
  returns: false,
  stock: 0,
};
await test("100枚以上を加えて上昇するゲームは、枚数が決まってから上昇し、レバーで飛ばしても合計は合う", () => {
  for (const [last, lever] of [100, 300].flatMap((n) =>
    [0, 300, 1200].map((ms) => [n, ms]),
  )) {
    const gains = [50, 50, last];
    const bench = open(climbZone);
    const { world, hud, scene, cues, run } = bench;
    const view = (stops: number): ClimbView => ({
      total: sum(gains.slice(0, stops)),
      heat: 0,
      stops,
      over: false,
      stage: stops < 3 ? 3 : 4,
      stay: 0,
      left: 5,
      extra: false,
      turn: { ...idle, gains, rise: true },
    });
    scene.rest(view(0));
    scene.lever(view(0), true);
    for (const stops of [1, 2, 3]) {
      run(600);
      scene.stop(view(stops), stops - 1);
    }
    if (!lever) {
      run(900);
      const slam = last < 300 ? "medium" : "large";
      assert.equal(cues.filter((cue) => cue === slam).length, 1);
      assert(!cues.includes("rise"), "the number lands");
      bench.finish();
      assert.equal(cues.at(-1), "rise", "then they climb");
    } else {
      run(lever);
      world.clear();
      world.still();
      hud.set(100 + last);
      scene.rest(view(3));
      bench.finish();
    }
    assert.equal(hud.goal, 100 + last, last + "枚 " + lever);
  }
});

await test("DUAL DRIVEの停止音はどの結果でも同じで、指を離すまで第3停止の結果を鳴らさない", () => {
  const outcomes = [
    ["depart", { gains: [0, 0, 0], ends: true }],
    ["small", { gains: [0, 0, 50] }],
    ["medium", { gains: [0, 0, 100] }],
    ["large", { gains: [0, 0, 300] }],
    ["small", { gains: [0, 0, 50], rise: true }],
    ["large", { gains: [0, 0, 300], rise: true }],
  ] as const;
  for (const [answer, { gains, ...outcome }] of outcomes) {
    const { scene, cues, pressed, hold, run } = open(climbZone);
    const view = (stops: number): ClimbView => ({
      total: 0,
      heat: 0,
      stops,
      over: false,
      stage: 3,
      stay: 0,
      left: 0,
      extra: true,
      turn: { ...idle, ...outcome, gains: [...gains] },
    });
    scene.rest(view(0));
    scene.lever(view(0), false);
    hold(true);
    for (const stops of [1, 2, 3]) {
      run(600);
      scene.stop(view(stops), stops - 1);
    }
    run(900);
    assert.deepEqual(pressed, ["stop", "stop", "stop"]);
    assert.deepEqual(cues, []);
    hold(false);
    run(900);
    assert.equal([...pressed.slice(3), ...cues][0], answer);
  }
});

await test("DUAL DRIVEの上乗せの音は枚数だけで決まり、第1〜第3停止のどこでも同じ1音を鳴らす", () => {
  for (const [value, sound] of [
    [10, "small"],
    [30, "small"],
    [50, "small"],
    [100, "medium"],
    [200, "medium"],
    [300, "large"],
  ] as const) {
    const { scene, cues, pressed, run } = open(climbZone);
    const gains = [value, value, value];
    const view = (stops: number): ClimbView => ({
      total: value * stops,
      heat: 0,
      stops,
      over: false,
      stage: 3,
      stay: 0,
      left: 5,
      extra: false,
      turn: { ...idle, gains },
    });
    scene.rest(view(0));
    scene.lever(view(0), false);
    const heard = [1, 2, 3].map((stops) => {
      run(600);
      const before = [pressed.length, cues.length];
      scene.stop(view(stops), stops - 1);
      run(900);
      return [...pressed.slice(before[0]), ...cues.slice(before[1])];
    });
    const same = ["stop", sound];
    assert.deepEqual(heard, [same, same, same], value + "枚");
  }
});

await test("月へ昇るゲームは、上乗せの音のあとに点火の音から飛び出しにつながる", () => {
  for (const [last, sound] of [
    [20, "small"],
    [100, "medium"],
    [300, "large"],
  ] as const) {
    const bench = open(climbZone);
    const { scene, cues, pressed, run } = bench;
    const view = (stops: number): ClimbView => ({
      total: 0,
      heat: 0,
      stops,
      over: false,
      stage: stops < 3 ? climbTop - 1 : climbTop,
      stay: 0,
      left: 5,
      extra: false,
      turn: { ...idle, gains: [0, 0, last], rise: true },
    });
    scene.rest(view(0));
    scene.lever(view(0), false);
    for (const stops of [1, 2, 3]) {
      run(600);
      scene.stop(view(stops), stops - 1);
    }
    bench.finish();
    const under = last < 100 ? [sound] : [];
    const show = ["stop", "stop", "stop", ...under, "ignite"];
    assert.deepEqual(pressed, show, last + "枚");
    assert.equal([...under, ...cues][0], sound);
    assert.equal(cues.filter((cue) => cue === "soar").length, 1);
  }
});

await test("DUAL DRIVEのギターは、レバー・停止・演出の打ち切りのどれでも1コマで跳ばず、レバーで液晶を光らせない", () => {
  for (const first of [true, false])
    for (const heat of [0, 1, 2, 3, 4]) {
      const { world, scene, run } = open(climbZone);
      const flares: number[] = [];
      let guitar = { y: 0, angle: 0 };
      Object.assign(world, {
        flare: (_: unknown, power: number) => flares.push(power),
      });
      Object.assign(world.art, {
        get: (name: string) => ({ name, width: 800, height: 450 }),
      });
      Object.assign(world.painter, {
        draw: (sprite: { name?: string }, { y = 0, angle = 0 }) => {
          if (sprite.name === "ride") guitar = { y, angle };
        },
      });
      const watch = (frames: number) => {
        for (let i = 0; i < frames; i++) {
          const before = guitar;
          run(16);
          scene.draw();
          const { y, angle } = guitar;
          assert(Math.abs(y - before.y) < 6, `${heat} ${y - before.y}`);
          assert(Math.abs(angle - before.angle) < 0.012);
        }
      };
      const view = (stops: number): ClimbView => ({
        total: 0,
        heat,
        stops,
        over: false,
        stage: 3,
        stay: 0,
        left: 5,
        extra: false,
        turn: { ...idle, gains: [50, 50, 50], heat },
      });
      scene.rest(view(0));
      scene.draw();
      scene.lever(view(0), first);
      watch(40);
      assert.deepEqual(flares, []);
      for (const stops of [1, 2, 3]) {
        scene.stop(view(stops), stops - 1);
        watch(15);
      }
      // The next lever cuts the rest of the show short.
      world.clear();
      world.still();
      scene.rest(view(3));
      scene.lever(view(0), false);
      watch(40);
    }
});

await test("STAR MINEの打ち上げは専用のレバー音で始まり、100枚以上の玉がある停止は強い発射音にする", () => {
  const { scene, pressed, run } = open();
  const gains = [[10, 20], [30, 100], [200], [150]];
  const a = { ...openSky(), left: 1, stock: gains.slice(0, 3) };
  const turn = { gains, heat: 4, returns: false };
  const view = (stops: number): MineView => ({
    a,
    turn,
    total: 0,
    heat: turn.heat,
    stops,
    over: stops === 3,
  });
  scene.rest(view(0));
  scene.lever(view(0), false);
  for (const stops of [1, 2, 3]) {
    run(300);
    scene.stop(view(stops), stops - 1);
  }
  assert.deepEqual(pressed, ["volley", "shot", "shotLarge", "shotLarge"]);
});

await test("月へは4拍かけて飛び、上昇では枚数が増えない。途中のレバーでも合計は合う", () => {
  const gains = [10, 20, 100];
  const moonGains = [30, 50, 100];
  const view = (stops: number, stage = climbTop - 1): ClimbView => ({
    total: sum(gains.slice(0, stops)),
    heat: 0,
    stops,
    over: false,
    stage,
    stay: stage < climbTop ? 1 + stops / 3 : 0,
    left: 5,
    extra: false,
    turn: { ...idle, gains, rise: true },
  });
  const moon = (stops: number): ClimbView => ({
    ...view(0, climbTop),
    total: 130 + sum(moonGains.slice(0, stops)),
    stops,
    turn: { ...idle, gains: moonGains },
  });
  for (const lever of [0, 200, 900, 1900, 2600]) {
    const bench = open(climbZone);
    const { world, hud, scene, run } = bench;
    scene.rest(view(0));
    scene.lever(view(0), true);
    run(600);
    scene.stop(view(1), 0);
    run(300);
    scene.stop(view(2), 1);
    run(700);
    scene.stop(view(3, climbTop), 2);
    run(lever || 2100);
    if (!lever) {
      assert.equal(hud.goal, 130, "the medals do not wait for the moon");
      const from = performance.now();
      bench.finish();
      const took = performance.now() - from;
      assert(took > 1000 && took < 4000, String(took));
    }
    world.clear();
    world.still();
    hud.set(130);
    scene.rest(view(3, climbTop));
    // The moon adds a number with every stop.
    scene.lever(moon(0), false);
    for (const stops of [1, 2]) {
      run(500);
      scene.stop(moon(stops), stops);
    }
    run(900);
    assert.equal(hud.goal, 210, String(lever));
    scene.stop(moon(3), 0);
    bench.finish();
    assert.equal(hud.goal, 310, String(lever));
  }
});
