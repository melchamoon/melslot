// STAR MINE. Three games fill the tubes with coloured shells. Then every stop
// fires one tube, and the last and largest shell goes up by itself.
import {
  mineLoads,
  openSky,
  type SkyAmount,
  type SkyTurn,
} from "../engine/sky.ts";
import { drawBackdrop, type Art } from "./art.ts";
import type { Rgb } from "./gl.ts";
import { above, heatColour, type Hud } from "./hud.ts";
import { clamp, decay, drift, easeOut, mix, random, span } from "./motion.ts";
import { createMineCard, mineCardArt } from "./mine-card.ts";
import type { Scene, View, Zone } from "./scene.ts";
import type { World } from "./world.ts";
import { prepareSkySong } from "../zone-music.ts";

const mineArt: readonly Art[] = ["dusk", "back", "tube", "shell"];
const calls = {
  lead: "花火を込めろ！",
  light: "全部打ち上げろ！",
  saved: "復活！",
};
/** What the lever sounds like from green on. */
const heats = ["mineGreen", "mineRed", "mineRainbow"] as const;
/** The shells leave the tubes this long after the lever has lit the fuse. */
const fuse = 0.28;
export type MineView = View & {
  a: Readonly<SkyAmount>;
  turn: Readonly<SkyTurn>;
};

const tubeX = [596, 838, 1080];
const tube = { width: 230, height: 410, bottom: 742 };
// The window in the picture of the tube, as shares of its height.
const pane = { bottom: 0.815, step: 0.186 };
const shellSize = 82;
/** The camera tilts up into the sky before the shells rise. */
const tiltTubes = 214;
const tiltDuo = 96;

type Look = { tint: Rgb; stars: number; reach: number; size: number };
const looks: Record<number, Look> = {
  10: { tint: [0.2, 0.62, 1.25], stars: 48, reach: 200, size: 22 },
  20: { tint: [1.25, 1, 0.12], stars: 54, reach: 220, size: 23 },
  30: { tint: [0.2, 1.2, 0.36], stars: 62, reach: 240, size: 24 },
  50: { tint: [1.3, 0.16, 0.3], stars: 78, reach: 285, size: 26 },
  100: { tint: [1.35, 0.92, 0.16], stars: 104, reach: 350, size: 28 },
  200: { tint: [1.2, 0.8, 1.3], stars: 132, reach: 430, size: 30 },
};
/** The rarest shell shines in every colour. */
const rainbow = 200;
const spectrum: Rgb[] = [
  [1.3, 0.2, 0.32],
  [1.3, 0.92, 0.15],
  [0.2, 1.25, 0.38],
  [0.2, 0.66, 1.35],
  [0.95, 0.3, 1.3],
];
/**
 * Where the shells of each tube burst in turn. The first number is the nearest
 * to the total and leaves first, so none crosses one that is still being read.
 */
const spots = [
  [
    { x: 565, y: 285 },
    { x: 285, y: 295 },
    { x: 425, y: 415 },
  ],
  [
    { x: 785, y: 285 },
    { x: 505, y: 295 },
    { x: 645, y: 415 },
  ],
  [
    { x: 1000, y: 285 },
    { x: 718, y: 295 },
    { x: 875, y: 415 },
  ],
];

type Rocket = {
  x: number;
  fromY: number;
  toX: number;
  toY: number;
  at: number;
  until: number;
  tint: Rgb;
  size: number;
};

/** One lamp below the name of the stage for every game left to load. */
function drawLamps({ painter, shapes }: World, lit: number, home: number) {
  for (let i = 0; i < (home ? mineLoads : 0); i++) {
    const on = i < lit;
    const x = 58 + i * 50;
    painter.draw(shapes.dot, {
      x,
      y: 124,
      width: 36,
      height: 36,
      tint: on ? [1, 1, 1] : [0.08, 0.2, 0.42],
      alpha: (on ? 1 : 0.6) * home,
    });
    if (!on) continue;
    const tint: Rgb = [0.5, 1.5, 2.2];
    painter.draw(shapes.core, {
      x,
      y: 124,
      width: 34,
      height: 34,
      tint,
      alpha: home,
    });
    painter.draw(shapes.glow, {
      x,
      y: 124,
      width: 110,
      height: 110,
      tint,
      alpha: 0.5 * home,
      add: 1,
    });
  }
}

export function createMine(world: World, hud: Hud): Scene<MineView> {
  const { painter, shapes, art } = world;
  let tubes: { value: number; at: number }[][] = [[], [], []];
  let kicks = [-9, -9, -9];
  let falling: { reel: number; value: number; at: number; until: number }[] =
    [];
  let rockets: Rocket[] = [];
  let left = mineLoads;
  let heat = 0;
  let firing = false;
  let tilt = 0;
  let lit: { at: number; power: number; tint: Rgb } = {
    at: -9,
    power: 0,
    tint: [1, 1, 1],
  };
  // The next free beat, so two tubes never burst on top of each other.
  let free = 0;
  let called = -9;

  const mouth = (reel: number) => ({
    x: tubeX[reel],
    y: tube.bottom - tube.height + 26 + tilt * tiltTubes,
  });
  function smoke(x: number, y: number, count: number) {
    if (world.calm) return;
    for (let i = 0; i < count; i++)
      world.grains.add({
        sprite: shapes.puff,
        x: x + random(-24, 24),
        y,
        vx: random(-90, 90),
        vy: random(-260, -60),
        drag: 0.8,
        life: random(0.5, 1.1),
        from: random(50, 90),
        to: random(150, 230),
        angle: random(0, 6),
        tint: [0.95, 0.88, 0.95],
        alpha: 0.42,
        add: 0,
        fade: 0.9,
      });
  }
  /** One flower: stars thrown over a sphere, seen flat, falling as they cool. */
  function flower(
    x: number,
    y: number,
    look: Look,
    { power = 1, life = 1.05, fall = 150, mixed = false } = {},
  ) {
    lit = { at: world.time, power: clamp(0.3 + power * 0.25), tint: look.tint };
    if (world.calm) return;
    const { grains } = world;
    grains.add({
      sprite: shapes.glow,
      x,
      y,
      life: 0.36,
      from: 460 * power,
      to: 820 * power,
      tint: look.tint,
      alpha: 0.5,
      fade: 1,
    });
    const stars = Math.round(look.stars * Math.min(2.2, power));
    // The air stops them after a third of a second.
    const drag = 0.955;
    const speed = look.reach * power * -Math.log(1 - drag);
    for (let i = 0; i < stars; i++) {
      const up = random(-1, 1);
      const turn = random(0, Math.PI * 2);
      const flat = Math.sqrt(1 - up * up);
      const core = i % 4 === 3;
      const pace = speed * random(0.9, 1.06) * (core ? 0.5 : 1);
      const vx = Math.cos(turn) * flat * pace;
      const vy = up * pace;
      const own = life * random(0.8, 1.3);
      const tint = core
        ? ([1.5, 1.45, 1.3] as const)
        : mixed
          ? spectrum[i % spectrum.length]
          : look.tint;
      // Each star drags two dimmer ones along its path.
      for (let echo = 0; echo < 3; echo++)
        grains.add({
          sprite: shapes.core,
          x,
          y,
          vx,
          vy,
          fall,
          drag,
          age: -echo * 0.034,
          life: own,
          from: look.size * (1 - echo * 0.24) * Math.sqrt(power),
          to: 6,
          tint,
          alpha: 1 - echo * 0.3,
          add: core ? 0.8 : 0.3,
          fade: 0.5,
          twinkle: echo ? 0 : 9,
          spin: random(0, 6),
        });
    }
  }
  function launch(reel: number, value: number, at: number, i: number) {
    const from = mouth(reel);
    // Large numbers stay clear of the total in the corner.
    const loud = value >= 100;
    const spot = loud ? { x: 520 + reel * 100, y: 330 } : spots[reel][i % 3];
    const toX = spot.x + random(-12, 12);
    const toY = spot.y + random(-12, 12);
    const look = looks[value];
    const start = at - 0.38;
    world.land(
      start,
      "whistle",
      () => {
        kicks[reel] = world.time;
        tubes[reel].shift();
        smoke(from.x, from.y, 4);
        rockets.push({
          x: from.x,
          fromY: from.y,
          toX,
          toY,
          at: world.time,
          until: at,
          tint: look.tint,
          size: 34 + value / 8,
        });
      },
      { rate: 1 + reel * 0.06, pan: (reel - 1) * 0.4 },
    );
    world.land(at, loud ? "boom" : "burst", undefined, {
      pan: (reel - 1) * 0.4,
    });
    world.land(
      at,
      value === rainbow ? "rainbow" : loud ? "large" : "small",
      () => {
        flower(toX, toY, look, {
          power: loud ? 1.2 : 1,
          life: loud ? 1.35 : 0.95,
          mixed: value === rainbow,
        });
        world.shake(loud ? 18 : 8);
        world.wave(toX, toY, loud ? 1.1 : 0.45);
        if (loud) world.flare([1, 0.9, 0.7], 0.14);
        hud.pop(value, toX, toY + 20, {
          height: 104 + Math.min(110, value * 0.55),
          hold: 0.3,
          travel: 0.34,
          bend: above(toY + 20),
        });
      },
      { gain: 0.8 },
    );
    if (loud) world.land(at + 0.32, "crackle");
  }
  function finale(value: number, done: () => void) {
    // 150 is the plain one. 250 and 300 belong to the best of nights.
    const big = value >= 200;
    const best = value >= 250;
    const start = Math.max(world.time + 0.1, free + 0.25);
    const rise = best ? 1.3 : big ? 1.1 : 0.95;
    const { at: slam } = world.grid(start + rise + 0.3, 1);
    const from = mouth(1);
    world.silence(start, slam);
    world.at(start, () => {
      kicks[1] = world.time;
      smoke(from.x, from.y, 12);
      world.shake(16);
      rockets.push({
        x: from.x,
        fromY: from.y,
        toX: 640,
        toY: 300,
        at: world.time,
        until: start + rise,
        tint: [1.5, 1.05, 0.45],
        size: 60,
      });
    });
    world.land(start, "soar", undefined, { rate: 1.25 / rise });
    world.land(slam, "boom");
    world.land(slam, best ? "rainbow" : "large", () => {
      const power = 1.15 + value / 300;
      // A golden willow that hangs in the sky, with a coloured heart.
      flower(640, 300, looks[100], { power, life: 2.3, fall: 210 });
      flower(640, 300, looks[best ? rainbow : 50], {
        power: power * 0.8,
        life: 1.4,
        mixed: best,
      });
      if (big) {
        flower(300, 236, looks[10], { power: 1.2, life: 1.6 });
        flower(1000, 250, looks[30], { power: 1.2, life: 1.6 });
      }
      world.flare([1, 0.94, 0.8], big ? 0.5 : 0.34, 0.1);
      world.wave(640, 300, 2);
      world.shake(34);
      done();
    });
    // The number falls out of the flash and lands with the blast.
    hud.pop(value, 640, 344, {
      at: slam,
      height: 240 + value * 0.3,
      hold: 1.05,
      slam: true,
      bend: 30,
    });
    for (let i = 0; i < 3; i++)
      world.land(slam + 0.4 + i * 0.36, "crackle", () => {
        for (let k = 0; k < 22; k++)
          world.grains.add({
            sprite: shapes.star,
            x: 640 + random(-520, 520),
            y: 300 + random(-230, 240),
            life: random(0.2, 0.5),
            from: random(30, 70),
            to: 8,
            tint: [2, 1.7, 1],
            rise: 0.2,
          });
      });
    world.stay(slam + 1.5);
  }

  return {
    rest({ a, turn, stops }) {
      tubes = a.stock.map((shells) =>
        shells.map((value) => ({ value, at: -9 })),
      );
      firing = a.left === 1 && stops < 3;
      tilt = firing ? 1 : 0;
      left = Math.max(0, a.left - 1);
      heat = stops < 3 ? turn.heat : 0;
      falling = [];
      rockets = [];
      kicks = [-9, -9, -9];
      free = world.time;
      lit = { at: -9, power: 0, tint: [1, 1, 1] };
      called = -9;
    },
    lever({ a, turn }, first) {
      // A booked zone may begin with games that nobody has seen.
      if (first) hud.enter(a.left === 1 ? calls.light : calls.lead);
      heat = turn.heat;
      left = Math.max(0, a.left - 1);
      firing = a.left === 1;
      free = world.time;
      tubes = a.stock.map((shells, reel) =>
        shells.map((value, i) => ({ value, at: tubes[reel][i]?.at ?? -9 })),
      );
      // The name of the stage already carries these words.
      called = firing && !hud.naming ? world.time : -9;
      if (firing)
        world.at(world.strike("volley") + fuse, () => world.shake(14));
      else if (heat >= 2) world.strike(heats[heat - 2]);
      world.flare(heatColour(heat, world.time), 0.1 + heat * 0.06);
      if (!first) return;
      world.strike("title");
      world.strike("crash");
      world.flare([1, 1, 1], 0.5, 0.12);
      world.shake(18);
      world.wave(640, 330, 1.6);
    },
    stop({ a, turn, stops }, reel) {
      if (turn.load) {
        // A shell drops into the tube over the pressed button.
        const value = turn.load[stops - 1];
        const { tint } = looks[value];
        world.strike("tomMid", undefined, { gain: 0.7 });
        const landed = world.time + 0.2;
        falling.push({ reel, value, at: world.time, until: landed });
        const cue =
          value === rainbow ? "rainbow" : value >= 100 ? "large" : "chime";
        world.land(landed, "kick");
        world.land(
          landed,
          cue,
          () => {
            kicks[reel] = world.time;
            tubes[reel].push({ value, at: world.time });
            const at = mouth(reel);
            world.burst(at.x, at.y + 40, value >= 100 ? 46 : 14, {
              speed: value >= 100 ? 1100 : 620,
              tint,
              up: 260,
            });
            world.shake(value >= 100 ? 20 : 8);
            if (value < 100) return;
            world.flare(tint, value === rainbow ? 0.4 : 0.26);
            world.wave(at.x, at.y + 120, 1.3);
            if (value === rainbow) world.confetti(120);
          },
          { gain: value >= 50 ? 1 : 0.7, rate: 1 + Math.min(0.5, value / 100) },
        );
        if (stops === 3)
          world.at(landed, () => (left = Math.max(0, a.left - 1)));
        world.stay(landed + (value >= 100 ? 0.6 : 0.12));
        return;
      }
      const shells = turn.gains[stops - 1];
      const loud = shells.some((value) => value >= 100);
      world.strike(loud ? "shotLarge" : "shot", () => {
        kicks[reel] = world.time;
        world.shake(9);
      });
      const from = Math.max(world.time + 0.4, free);
      const { at, step } = world.grid(from, 0.5);
      let next = at;
      for (const [i, value] of shells.entries()) {
        // A large one waits until the sky is clear and keeps it for a moment.
        if (value >= 100) next += step;
        launch(reel, value, next, i);
        next += step * (value === rainbow ? 5 : value >= 100 ? 3 : 1);
      }
      free = next;
      if (stops < 3) return;
      world.answer(world.time + 0.05, () =>
        finale(turn.gains[3][0], () => (left = 0)),
      );
    },
    step(dt) {
      tilt += ((firing ? 1 : 0) - tilt) * Math.min(1, dt * 5);
      falling = falling.filter((one) => world.time < one.until);
      rockets = rockets.filter((one) => world.time < one.until);
      if (world.calm) return;
      for (const rocket of rockets) {
        const share = easeOut(
          span(world.time, rocket.at, rocket.until - rocket.at),
        );
        // A small bright head that trails a long tail of embers.
        for (let i = 0; i < 4; i++)
          world.grains.add({
            sprite: i ? shapes.core : shapes.glow,
            x: mix(rocket.x, rocket.toX, share) + random(-6, 6),
            y: mix(rocket.fromY, rocket.toY, share) + random(-4, 18),
            vx: random(-40, 40),
            vy: random(40, 260),
            life: i ? random(0.25, 0.7) : 0.12,
            from: rocket.size * (i ? random(0.12, 0.34) : 1.5),
            to: 2,
            tint: rocket.tint,
            alpha: i ? 0.8 : 0.22,
          });
      }
      // The fuses are burning.
      if (!firing) return;
      for (const [reel, shells] of tubes.entries()) {
        if (!shells.length || random() < 0.5) continue;
        const { x, y } = mouth(reel);
        world.grains.add({
          sprite: shapes.core,
          x: x + random(-30, 30),
          y: y + random(-4, 8),
          vx: random(-170, 170),
          vy: random(-420, -160),
          fall: 900,
          life: random(0.25, 0.5),
          from: random(8, 16),
          to: 3,
          tint: [2, 1.5, 0.7],
        });
      }
    },
    draw() {
      const { time } = world;
      const glow = decay(time - lit.at, 0.28) * lit.power;
      const pulse = decay(world.beat() % 1, 0.2);
      drawBackdrop(painter, art.get("dusk"), {
        x: drift(time * 0.05, 1) * 20,
        y: tilt * 18 - 8,
        scale: 1.1,
        tint: [
          1 + glow * lit.tint[0] * 0.16,
          1 + glow * lit.tint[1] * 0.16,
          1 + glow * lit.tint[2] * 0.16,
        ],
      });
      const colour = heatColour(heat, time);
      painter.draw(shapes.glow, {
        x: 838,
        y: 420,
        width: 1300 + pulse * 120,
        height: 760 + pulse * 70,
        tint: colour,
        alpha: 0.12 + heat * 0.07,
        add: 1,
      });
      // Lit from the front by every flower.
      const shine: Rgb = [
        0.92 + glow * lit.tint[0] * 0.3,
        0.88 + glow * lit.tint[1] * 0.3,
        0.96 + glow * lit.tint[2] * 0.3,
      ];
      const back = art.get("back");
      if (back)
        painter.draw(back, {
          x: 246,
          y: 734 + tilt * tiltDuo + Math.sin(time * 1.9) * 3,
          width: (470 * back.width) / back.height,
          height: 470,
          ay: 1,
          tint: shine,
        });

      const picture = art.get("tube");
      const ball = art.get("shell");
      for (const [reel, x] of tubeX.entries()) {
        const kick = decay(time - kicks[reel], 0.07);
        const bottom = tube.bottom + tilt * tiltTubes + kick * 12;
        const strain = world.strain * 5;
        const dx = drift(time * 30, reel) * strain;
        if (picture)
          painter.draw(picture, {
            x: x + dx,
            y: bottom,
            width: tube.width * (1 + kick * 0.03),
            height: tube.height * (1 - kick * 0.04),
            ay: 1,
            tint: [1 + glow * 0.3, 1 + glow * 0.3, 1 + glow * 0.3],
          });
        for (const [i, { value, at }] of tubes[reel].entries()) {
          const { tint } = looks[value];
          const age = time - at;
          const own = value === rainbow ? heatColour(4, time + i) : tint;
          const y =
            bottom -
            tube.height * (1 - pane.bottom + 0.09 + i * pane.step) -
            decay(Math.max(0, age), 0.05) * 14;
          const bright =
            value >= 100 ? 0.75 + 0.25 * Math.sin(time * 6 + i) : 0.4;
          painter.draw(shapes.glow, {
            x: x + dx,
            y,
            width: shellSize * (value >= 100 ? 2.9 : 2.1),
            height: shellSize * (value >= 100 ? 2.9 : 2.1),
            tint: own,
            alpha: bright + decay(Math.max(0, age), 0.1),
            add: 1,
          });
          if (ball)
            painter.draw(ball, {
              x: x + dx,
              y,
              width: (shellSize * ball.width) / ball.height,
              height: shellSize,
              ay: 0.58,
              tint: [own[0] * 0.92, own[1] * 0.92, own[2] * 0.92],
            });
        }
      }
      for (const { reel, value, at, until } of falling) {
        if (!ball) break;
        const share = span(time, at, until - at);
        painter.draw(ball, {
          x: tubeX[reel],
          y: mix(-90, mouth(reel).y + 60, share * share),
          width: (132 * ball.width) / ball.height,
          height: 132 * mix(1, 0.7, share),
          tint: value === rainbow ? heatColour(4, time) : looks[value].tint,
        });
      }
      hud.drawCall(calls.light, called, 0.95, 300, 104);
      drawLamps(world, left, hud.drawTitle());
    },
  };
}

/** Stands in for the last game once only its total is saved. */
const idle: SkyTurn = { gains: [[], [], [], []], heat: 0, returns: false };

const isAmount = (run: object): run is SkyAmount => "stock" in run;

export const mineZone: Zone = {
  id: "mine",
  words: { title: "STAR MINE", labels: "", calls },
  art: mineArt,
  later: mineCardArt,
  prepare: () => void prepareSkySong().catch(() => undefined),
  coming: ({ judge }) => judge?.step === "seven" && judge.kind === "blue",
  read(s, last) {
    const { amount, amountResult } = s;
    let a = amount;
    if (!a && amountResult && !s.spin) {
      const { value } = amountResult;
      const known = last?.run;
      a =
        known && isAmount(known) && known.value === value
          ? known
          : { ...openSky(), value, left: 0, turn: idle };
    }
    if (!a) return undefined;
    const turn = structuredClone(a.turn ?? idle);
    const stops = s.spin ? s.spin.stopped.length : 3;
    const view: MineView = {
      a: structuredClone(a),
      turn,
      total: a.value,
      heat: turn.heat,
      stops,
      // Once the tubes have fired.
      over: stops === 3 && !turn.load,
    };
    return { run: a, turn: a.turn, view };
  },
  assemble: (world, hud) => ({
    scene: createMine(world, hud),
    card: createMineCard(world),
  }),
};
