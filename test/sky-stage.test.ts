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
import type { Role } from "../src/engine/types.ts";
import { createClosing } from "../src/sky/closing.ts";
import { createHud } from "../src/sky/hud.ts";
import { createMine } from "../src/sky/mine.ts";
import type { View } from "../src/sky/scene.ts";
import { createWorld } from "../src/sky/world.ts";
import { dice } from "./support.ts";

// Stands in for the canvas and its contexts. Every call answers with the same
// blank, so a stage can run its whole show without drawing a picture.
const blank: object = new Proxy(() => {}, {
  get: (_, key) =>
    key === Symbol.toPrimitive
      ? () => 1
      : typeof key === "string" && /^[A-Z][A-Z0-9_]*$/.test(key)
        ? 1
        : blank,
  apply: () => blank,
  set: () => true,
});
Object.assign(globalThis, { document: blank, Image: blank });

const frameMs = 1000 / 60;
/** One stage with its own clock. Nothing here waits for real time. */
function open() {
  let now = 1000;
  let held = false;
  const booked: number[] = [];
  performance.now = () => now;
  const canvas = Object.create(null);
  canvas.getContext = () => blank;
  canvas.addEventListener = () => {};
  const world = createWorld(canvas, {
    playAt: (_, moment) => void booked.push(moment),
    // The device needs a moment to sound the strike under the finger.
    strike: () => now + 60,
    hush() {},
    mute() {},
    held: () => held,
    beat: () => ({ phase: now / 400, ms: 400 }),
  });
  assert(world);
  const hud = createHud(world);
  const scene = createMine(world, hud);
  const closing = createClosing(world, hud);
  let frames = 0;
  function frame() {
    now += frameMs;
    const dt = world!.advance(now / 1000, now);
    scene.step(dt);
    closing.step(dt);
    hud.step(dt);
    if (frames++ % 12) return;
    scene.draw();
    closing.draw();
    hud.drawPops();
    hud.drawTotal();
  }
  const run = (ms: number) => {
    for (const end = now + ms; now < end;) frame();
  };
  // Sets the stage clock.
  world.advance(now / 1000, now);
  return {
    world,
    hud,
    scene,
    closing,
    booked,
    run,
    hold: (value: boolean) => (held = value),
    finish() {
      for (let i = 0; world.busy; i++) {
        assert(i < 1500, "the stage never comes to rest");
        frame();
      }
    },
  };
}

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
  world.strike("tomLow", () => (shown = world.momentOf(world.time)));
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
  const view = (stops: number): View => ({
    a: structuredClone(a),
    turn: structuredClone(turn),
    stops,
  });
  const { hud, scene, closing, hold, run } = stage;
  if (closing.open) closing.revive();
  if (first) scene.rest(view(0));
  scene.lever(view(0));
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
      done = play(stage, a, drawRole("normal", rng(), 6), rng, first);
      assert.equal(hud.goal, a.value, `${seed} ${a.games}`);
      if (!done && !a.turn?.returns) continue;
      closing.begin(a.value);
      stage.finish();
      assert.equal(hud.goal, a.value);
    }
  }
});
