import assert from "node:assert/strict";
import test from "node:test";
import {
  accents,
  close,
  hit,
  roll,
  shaking,
} from "../src/rush-title/effects.ts";
import { encore } from "../src/rush-title/encore.ts";
import { cell, distanceField, em } from "../src/rush-title/field.ts";
import { live } from "../src/rush-title/live.ts";
import { pace } from "../src/rush-title/pace.ts";
import type { Letter, Pose, Scene, Stage } from "../src/rush-title/stage.ts";
import { upper } from "../src/rush-title/upper.ts";

const scenes = { live, encore, upper };
const fps = 60;

// Notes what a title paints at a moment. Letters stand an em apart, which is
// close enough: only the poses matter here.
function rehearse(scene: Scene) {
  let seen: { letters: { letter: Letter; pose: Pose }[]; light: number };
  const lit = (alpha: number) => (seen.light = Math.max(seen.light, alpha));
  let flash = 0;
  const stage: Stage = {
    line: (text, { x = 0, y }) =>
      Array.from(text, (character, i) => ({ character, x: x + i, y, em: 1 })),
    letters(line, _, { motion, alpha = 1 } = {}) {
      line.forEach((letter, i) => {
        const pose: Pose | undefined = motion ? motion(letter, i) : {};
        const shown = (pose?.alpha ?? 1) * alpha;
        if (pose && shown > 0.004)
          seen.letters.push({ letter, pose: { ...pose, alpha: shown } });
      });
    },
    halo: () => undefined,
    shadow: () => undefined,
    sprite: ({ alpha }) => lit(alpha),
    glow: (_x, _y, _radius, _color, alpha) => lit(alpha),
    flash(_, alpha) {
      flash = alpha;
      lit(alpha);
    },
    ring: (_at, _color, alpha) => lit(alpha),
    beam: (_at, _color, alpha) => lit(alpha),
    curtain: (open) => lit(1 - open),
    rush: () => undefined,
  };
  const paint = scene.compose(stage);
  return (t: number) => {
    seen = { letters: [], light: 0 };
    flash = 0;
    paint(t);
    return { ...seen, flash };
  };
}

for (const [name, scene] of Object.entries(scenes)) {
  const at = rehearse(scene);
  const words = scene.words.join("");

  await test(`${name}: 静止画のコマには全文字が揃い、最後のコマには何も残らない`, () => {
    const { letters } = at(scene.pose);
    assert.deepEqual(
      letters.map(({ letter }) => letter.character).sort(),
      Array.from(words).sort(),
    );
    for (const { letter, pose } of letters) {
      assert.equal(pose.alpha, 1, letter.character);
      assert.ok(Math.abs(pose.z ?? 0) < 0.02, letter.character);
    }
    const last = at(scene.seconds);
    assert.deepEqual(last.letters, []);
    assert.ok(last.light < 0.004, `明るさ ${last.light} が残っている`);
  });

  await test(`${name}: 画面全体を白くするのは大当りの打音に合わせた1回だけ`, () => {
    const rises: number[] = [];
    let last = 0;
    for (let i = 0; i <= scene.seconds * fps; i++) {
      const { flash } = at(i / fps);
      if (flash > last + 0.01) rises.push(i / fps);
      last = flash;
    }
    assert.deepEqual(rises, [hit]);
  });

  await test(`${name}: 揺れは突入音の打音に合わせ、見出しが消えるまでに収まる`, () => {
    const beats = [...roll, hit, ...accents, close];
    for (const [moment] of scene.shakes)
      assert.ok(
        beats.some((beat) => Math.abs(beat - moment) <= 0.01),
        `${moment}秒に対応する打音がない`,
      );
    assert.equal(shaking(0, scene.shakes).force, 0);
    assert.ok(shaking(hit, scene.shakes).force > 0.35);
    assert.ok(shaking(scene.seconds, scene.shakes).force < 0.01);
  });
}

await test("文字の輪郭からの距離を画素より細かく測り、WebGL に合わせて下の行から並べる", () => {
  // A slanted edge: its half-covered pixels hold the exact place of the line.
  const [slope, height] = [0.25, 180];
  const line = (x: number) => height + slope * (x - cell / 2);
  const coverage = new Uint8Array(cell * cell);
  for (let y = 0; y < cell; y++)
    for (let x = 0; x < cell; x++)
      coverage[y * cell + x] =
        255 * Math.min(1, Math.max(0, y - line(x) + 0.5));
  const field = distanceField(coverage);
  for (const x of [200, 256, 311])
    for (const y of [150, 178, 181, 240]) {
      const i = ((cell - 1 - y) * cell + x) * 2;
      const away = (line(x) - y) / Math.hypot(1, slope) / em;
      for (const distance of [field[i], field[i + 1]])
        assert.ok(
          Math.abs(distance - away) < 0.35 / em,
          `(${x}, ${y}) は ${away * em} 画素のはずが ${distance * em} 画素`,
        );
    }
});

function driver() {
  let finished = false;
  let fences = 0;
  const clock = pace({
    SIGNALED: 0x9119,
    SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
    SYNC_STATUS: 0x9114,
    getSyncParameter: () => (finished ? 0x9119 : 0x9118),
    fenceSync() {
      fences++;
      return {};
    },
    deleteSync() {
      fences--;
    },
    flush: () => undefined,
  });
  // Sends a frame that takes the driver a while, and waits for it.
  function frame(start: number, takes: number) {
    finished = false;
    clock.sent(start);
    let now = start;
    do {
      now += 1000 / fps;
      finished = now - start >= takes;
    } while (clock.busy(now));
    return now;
  }
  return { clock, frame, open: () => fences };
}

await test("描画が追いつかない端末では解像度を下げ、半分までで止める", () => {
  const { clock, frame, open } = driver();
  let now = 0;
  clock.begin();
  for (let i = 0; i < 60; i++) now = frame(now, 5);
  assert.equal(clock.scale, 1);
  frame(now, 40);
  frame(now, 40);
  assert.equal(clock.scale, 1);
  // Late frames of an earlier title no longer count.
  clock.begin();
  frame(now, 40);
  frame(now, 40);
  assert.equal(clock.scale, 1);
  frame(now, 40);
  assert.equal(clock.scale, 0.8);
  clock.begin();
  assert.equal(clock.scale, 0.8);
  for (let i = 0; i < 30; i++) now = frame(now, 40);
  assert.equal(clock.scale, 0.5);
  assert.equal(open(), 0);
});

await test("描画の完了を返さない端末でも250ミリ秒で次のコマへ進む", () => {
  const { clock, frame, open } = driver();
  const waited = frame(1000, Infinity) - 1000;
  assert.ok(waited > 250 && waited < 300, waited + "ms");
  assert.equal(open(), 0);
  assert.equal(clock.busy(5000), false);
});
