import assert from "node:assert/strict";
import test from "node:test";
import bonusTracks from "../src/bonus-tracks.json" with { type: "json" };
import type { Quality } from "../src/picture-quality.ts";
import { cell, distanceField, em, farCell } from "../src/titles/field.ts";
import { shaking } from "../src/titles/motion.ts";
import { pace } from "../src/titles/pace.ts";
import { accents, close, hit, roll } from "../src/titles/scenes/fanfare.ts";
import { superMoment } from "../src/titles/scenes/session.ts";
import type { Letter, Pose, Scene, Stage } from "../src/titles/stage.ts";
import { titles } from "../src/titles/titles.ts";
import { pickups } from "../src/tracks.ts";

const fps = 60;
type Frame = {
  letters: { letter: Letter; pose: Pose }[];
  /** The brightest effect besides the letters. */
  light: number;
  flash: number;
  /** Everything that was painted, in order. */
  strokes: unknown[];
};

// Notes what a title paints at a moment. Letters stand most of an em apart,
// which is close enough: only the poses matter here.
function rehearse(scene: Scene) {
  let frame: Frame;
  const lit = (kind: string, alpha: number, ...look: unknown[]) => {
    frame.light = Math.max(frame.light, alpha);
    frame.strokes.push([kind, alpha, ...look]);
  };
  const stage: Stage = {
    line(text, { face = "dela", x = 0, y, ...size }) {
      const line = Array.from(text);
      const height = "em" in size ? size.em : (size.largest ?? 1);
      return line.map((character, i) => ({
        face,
        character,
        x: x + (i - (line.length - 1) / 2) * height * 0.9,
        y,
        em: height,
      }));
    },
    letters(line, _, { motion, alpha = 1, ...look } = {}) {
      frame.strokes.push(["letters", look]);
      line.forEach((letter, i) => {
        const pose: Pose | undefined = motion ? motion(letter, i) : {};
        const shown = (pose?.alpha ?? 1) * alpha;
        if (!pose || shown <= 0.004) return;
        frame.letters.push({ letter, pose: { ...pose, alpha: shown } });
      });
    },
    halo: () => undefined,
    shadow: () => undefined,
    sprite: ({ alpha, ...look }) => lit("sprite", alpha, look),
    ribbon: (path, { alpha, width, ...look }) =>
      lit("ribbon", alpha, path, width(0.5), look),
    glow: (x, y, radius, color, alpha) =>
      lit("glow", alpha, x, y, radius, color),
    flash(color, alpha) {
      frame.flash = alpha;
      lit("flash", alpha, color);
    },
    ring: (at, color, alpha) => lit("ring", alpha, at, color),
    speedLines: (at, color, alpha) => lit("speedLines", alpha, at, color),
    beam: (at, color, alpha) => lit("beam", alpha, at, color),
    curtain: (open, spotlight) => lit("curtain", 1 - open, spotlight),
    rush: () => undefined,
  };
  const paint = scene.compose(stage);
  return (t: number) => {
    frame = { letters: [], light: 0, flash: 0, strokes: [] };
    paint(t);
    return frame;
  };
}
const sorted = (letters: Iterable<string>) =>
  [...new Set(letters)].sort((a, b) => a.localeCompare(b));
const numbers = (value: unknown): number[] =>
  typeof value === "number"
    ? [value]
    : typeof value === "object" && value
      ? Object.values(value).flatMap(numbers)
      : [];

for (const [name, scene] of Object.entries<Scene>(titles)) {
  const at = rehearse(scene);
  const { shape: _, ...words } = scene.letters;
  const spelled = sorted(Object.values(words).join(""));
  const stays = scene.seconds === Infinity;
  const seen = ({ letters }: Frame) =>
    letters.filter(({ letter }) => letter.face !== "shape");

  await test(`${name}: 静止画のコマには全文字が揃い、画面を白く覆わない`, () => {
    const frame = at(scene.pose);
    const letters = seen(frame);
    assert.deepEqual(
      sorted(letters.map(({ letter }) => letter.character)),
      spelled,
    );
    for (const { letter, pose } of letters) {
      assert.equal(pose.alpha, 1, letter.character);
      assert.ok(Math.abs(pose.z ?? 0) < 0.03, letter.character);
    }
    assert.ok(frame.flash < 0.004);
  });

  await test(`${name}: ${stays ? "次のレバーまで全文字を出し続ける" : "最後のコマには何も残らない"}`, () => {
    if (!stays) {
      const last = at(scene.seconds);
      assert.deepEqual(last.letters, []);
      assert.ok(last.light < 0.004, `明るさ ${last.light} が残っている`);
      return;
    }
    for (const wait of [5, 30, 600]) {
      const frame = at(scene.pose + wait);
      assert.deepEqual(
        sorted(seen(frame).map(({ letter }) => letter.character)),
        spelled,
      );
      assert.equal(frame.flash, 0);
    }
  });

  await test(`${name}: 揺れは最初のコマにはなく、終わりまでに収まる`, () => {
    assert.equal(shaking(0, scene.shakes).force, 0);
    const end = Math.min(scene.seconds, scene.pose + 2);
    for (const [moment] of scene.shakes) assert.ok(moment < end);
    assert.ok(shaking(end, scene.shakes).force < 0.01);
  });

  await test(`${name}: どのコマも数値で描ける`, () => {
    for (let i = 0; i <= Math.min(scene.seconds, scene.pose + 2) * fps; i++) {
      const { letters, strokes } = at(i / fps);
      assert.ok(
        numbers([letters, strokes]).every(Number.isFinite),
        `${i / fps}秒`,
      );
    }
  });
}

for (const name of ["live", "encore", "upper"] as const) {
  const scene: Scene = titles[name];

  await test(`${name}: 画面全体を白くするのは大当りの打音に合わせた1回だけ`, () => {
    const at = rehearse(scene);
    const rises: number[] = [];
    let last = 0;
    for (let i = 0; i <= scene.seconds * fps; i++) {
      const { flash } = at(i / fps);
      if (flash > last + 0.01) rises.push(i / fps);
      last = flash;
    }
    assert.deepEqual(rises, [hit]);
  });

  await test(`${name}: 揺れは突入音の打音に合わせる`, () => {
    const beats = [...roll, hit, ...accents, close];
    for (const [moment] of scene.shakes)
      assert.ok(
        beats.some((beat) => Math.abs(beat - moment) <= 0.01),
        `${moment}秒に対応する打音がない`,
      );
    assert.ok(shaking(hit, scene.shakes).force > 0.35);
  });
}

await test("「ボーナス確定」は最初のコマから全文字が定位置にそろい、揺れない", () => {
  const { bonusFixed } = titles;
  const still: Pose = { scale: 1, alpha: 1 };
  const { letters } = rehearse(bonusFixed)(0);
  assert.equal(
    letters.map(({ letter }) => letter.character).join(""),
    "ボーナス確定",
  );
  for (const { pose } of letters)
    assert.deepEqual({ scale: 1, ...pose }, still);
  assert.deepEqual(bonusFixed.shakes, []);
});

await test("セッションの2段は1回の揺れで同時に着地する", () => {
  const { session } = titles;
  assert.equal(session.shakes.length, 1);
  const [[landed]] = session.shakes;
  const at = rehearse(session);
  const placed = (t: number) =>
    at(t).letters.filter(({ pose }) => Math.abs(pose.x ?? 0) < 3).length;
  assert.equal(placed(landed - 0.08), 0);
  assert.equal(placed(landed), "セッションチャレンジ".length);
});

await test("超が割り込むまで、超セッションは通常のセッションと同じ絵と揺れになる", () => {
  const [usual, rare] = [titles.session, titles.superSession];
  const [first, second] = [rehearse(usual), rehearse(rare)];
  for (let i = 0; i < Math.floor(superMoment * fps); i++) {
    const t = i / fps;
    assert.deepEqual(second(t), first(t), `${t}秒`);
    assert.deepEqual(shaking(t, rare.shakes), shaking(t, usual.shakes));
  }
  const { letters } = second(rare.pose);
  assert.ok(letters.some(({ letter }) => letter.character === "超"));
});

await test("楽曲チャレンジの曲名は開始音の打点で1文字ずつ現れ、開始音が終わる拍で一斉に跳ねる", () => {
  for (const [name, track] of [
    ["stardust", "songDrum"],
    ["ultramarine", "songGuitar"],
    ["comet", "songDuo"],
  ] as const) {
    const scene: Scene = titles[name];
    const at = rehearse(scene);
    const beat = pickups[track];
    const heights = (t: number) =>
      at(t)
        .letters.filter(({ letter }) => letter.face !== "shape")
        .map(({ pose }) => pose.y ?? 0);
    const all = Array.from(scene.letters.rocknroll ?? "").length;
    const arrived = [0.25, 0.5, 0.75, 1].map(
      (share) => heights(beat * share).length,
    );
    assert.ok(arrived[0] < arrived[1] && arrived[1] < arrived[2], name);
    assert.equal(arrived[3], all, name);
    const jump = heights(beat + 0.12);
    assert.equal(jump.length, all, name);
    for (const height of jump) assert.ok(height > 0.25, name);
    // Everything is back on the line before the stars follow.
    for (const height of heights(beat + 0.3))
      assert.ok(Math.abs(height) < 0.01, name);
  }
});

await test("BONUS START は、そのボーナスで流れる曲の1拍目に激突する", () => {
  for (const [track, names] of [
    ["originalBonus", ["sevenStart", "sevenRow"]],
    ["blueBonus", ["sevenStart", "sevenRow"]],
    ["singleBonus", ["bigStart", "bigRow"]],
    ["prologueBonus", ["prologueStart", "prologueRow"]],
  ] as const)
    for (const name of names) {
      const [[crash]] = titles[name].shakes;
      assert.ok(Math.abs(crash - 60 / bonusTracks[track].bpm) < 0.005, name);
    }
});

await test("文字の輪郭からの距離を画素より細かく測り、WebGL に合わせて下の行から並べる", () => {
  // A slanted edge: its half-covered pixels hold the exact place of the line.
  const [slope, height] = [0.25, 180];
  const line = (x: number) => height + slope * (x - cell / 2);
  const coverage = new Uint8Array(cell * cell);
  for (let y = 0; y < cell; y++)
    for (let x = 0; x < cell; x++)
      coverage[y * cell + x] =
        255 * Math.min(1, Math.max(0, y - line(x) + 0.5));
  const away = (x: number, y: number) =>
    (line(x) - y) / Math.hypot(1, slope) / em;
  const { near, size, far } = distanceField(coverage, { width: 1, height: 1 });
  const [columns, rows] = size;
  assert.ok(columns < cell && rows < cell);
  for (const x of [200, 256, 311])
    for (const y of [150, 178, 181, 240]) {
      const row = (cell + rows) / 2 - 1 - y;
      const distance = near[row * columns + x - (cell - columns) / 2];
      assert.ok(
        Math.abs(distance - away(x, y)) < 0.35 / em,
        `(${x}, ${y}) は ${away(x, y) * em} 画素のはずが ${distance * em} 画素`,
      );
    }
  // One pixel of the far field stands for a square of the cell.
  const coarse = cell / farCell;
  for (const x of [20, 64, 100])
    for (const y of [38, 45, 90]) {
      const i = ((farCell - 1 - y) * farCell + x) * 2;
      const [middleX, middleY] = [x, y].map((k) => (k + 0.5) * coarse - 0.5);
      for (const distance of [far[i], far[i + 1]])
        assert.ok(Math.abs(distance - away(middleX, middleY)) < 0.35 / em);
    }
});

function driver(quality?: () => Quality, sharp?: () => number) {
  let finished = false;
  let fences = 0;
  const clock = pace(
    {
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
    },
    quality,
    sharp,
  );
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

await test("混雑が終わると解像度を1段ずつ100%まで戻す", () => {
  const { clock, frame } = driver();
  let now = 0;
  const run = (frames: number, takes: number) => {
    for (let i = 0; i < frames; i++) now = frame(now, takes);
  };
  run(12, 40);
  const seen = [clock.scale];
  for (let i = 0; i < 3 * 120; i++) {
    run(1, 5);
    if (seen.at(-1) !== clock.scale) seen.push(clock.scale);
  }
  assert.deepEqual(seen, [0.5, 0.64, 0.8, 1]);
  // A late frame now and then does not add up while a title stays.
  for (let i = 0; i < 20; i++) {
    run(1, 40);
    run(120, 5);
  }
  assert.equal(clock.scale, 1);
});

await test("遅い端末では間に合う解像度に落ち着き、上げ直す間隔を延ばす", () => {
  const { clock, frame } = driver();
  let now = 0;
  let tries = 0;
  let late = 0;
  const minutes = (count: number) => {
    const end = now + count * 60000;
    tries = late = 0;
    while (now < end) {
      const { scale } = clock;
      // Only the two smaller pictures are ready for the next frame.
      const takes = 26 * scale;
      if (takes > 1000 / fps) late++;
      now = frame(now, takes);
      if (clock.scale > scale) tries++;
    }
  };
  minutes(5);
  assert.equal(clock.scale, 0.64);
  minutes(10);
  assert.equal(clock.scale, 0.64);
  assert.ok(tries >= 5 && tries <= 10, tries + " tries");
  assert.equal(late, tries * 3);
});

await test("高画質モードは見分けられない画素だけを減らし、軽量モードは変えない", () => {
  let quality: Quality = "auto";
  let sharp = 1;
  const { clock, frame } = driver(
    () => quality,
    () => sharp,
  );
  let now = 0;
  const run = (frames: number, takes: number) => {
    for (let i = 0; i < frames; i++) now = frame(now, takes);
  };
  for (const [fixed, limit, slow, fast] of [
    // The screen has no pixels to spare.
    ["high", 1, 1, 1],
    ["high", 0.9, 0.9, 1],
    ["high", 0.7, 0.8, 1],
    ["light", 0.7, 0.5, 0.5],
  ] as const) {
    quality = fixed;
    sharp = limit;
    run(500, 40);
    assert.equal(clock.scale, slow);
    run(5000, 5);
    assert.equal(clock.scale, fast);
  }
  // Neither mode leaves a trace on the automatic choice.
  quality = "auto";
  assert.equal(clock.scale, 1);
  run(3, 40);
  assert.equal(clock.scale, 0.8);
});

await test("描画の完了を返さない端末でも250ミリ秒で次のコマへ進む", () => {
  const { clock, frame, open } = driver();
  const waited = frame(1000, Infinity) - 1000;
  assert.ok(waited > 250 && waited < 300, waited + "ms");
  assert.equal(open(), 0);
  assert.equal(clock.busy(5000), false);
});
