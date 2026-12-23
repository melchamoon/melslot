// The running total, the games left and the numbers that fly into the total.
import { awardAmountTier } from "../engine/award-amount.ts";
import { stageWidth, type Rgb } from "./gl.ts";
import { measure, write } from "./lettering.ts";
import { backOut, clamp, decay, easeIn, mix, smooth, span } from "./motion.ts";
import { drawNumber, numberLength, type Finish } from "./numerals.ts";
import type { World } from "./world.ts";

export const heatTint: readonly Rgb[] = [
  [0.75, 0.93, 1],
  [0.25, 0.62, 1],
  [0.25, 1, 0.5],
  [1, 0.22, 0.24],
  [1, 0.8, 0.3],
];
/** The top colour runs through the rainbow. */
export function heatColour(heat: number, time: number): Rgb {
  if (heat < 4) return heatTint[heat] ?? heatTint[0];
  const wave = (shift: number) =>
    0.62 + 0.38 * Math.sin(time * 5 + (shift * Math.PI * 2) / 3);
  return [wave(0), wave(1), wave(2)];
}
/** From 300 on, one gain and a total alike shine in every colour. */
const rich = (value: number) => awardAmountTier(value) === "large";
/** Silver, gold and rainbow foil for small, middle and large numbers. */
export const foil = (value: number): Finish =>
  rich(value) ? "prism" : value >= 50 ? "gold" : "diamond";

// The total waits in its corner and comes to the middle when the zone closes.
const corner = { x: stageWidth - 34, y: 88, height: 98 };
const centre = { x: stageWidth / 2, height: 270 };
const titleAt = { x: 34, y: 60, size: 46 };
/** Room that a number keeps to both sides of the glass. */
const rim = 30;
/** The nearest place at which the whole number is in the picture. */
export function inside(text: string, x: number, height: number) {
  const half = rim + numberLength(text, height) / 2;
  return clamp(x, half, stageWidth - half);
}
/** The bend that takes a number from `y` over the picture, not across it. */
export const above = (y: number, lane = 135) =>
  mix(y, corner.y, easeIn(0.5)) - lane;

type Pop = {
  text: string;
  value: number;
  x: number;
  y: number;
  height: number;
  at: number;
  /** Seconds on the spot before it leaves for the total. */
  hold: number;
  finish: Finish;
  /** Falls onto its place and lands exactly at `at`. */
  slam: boolean;
  credited: boolean;
  travel: number;
  bend: number;
};

export function createHud(world: World) {
  const { title } = world.words;
  let goal = 0;
  let shown = 0;
  let bump = -9;
  let pops: Pop[] = [];
  let lift = { from: 0, to: 0, at: -9, length: 0 };
  /** Height at which the total stands in the middle. */
  let middle = 360;
  let entrance = { at: -9, leave: -9, words: "" };
  /** 0 behind a title that covers the glass, 1 when it is gone. */
  let clear = 1;
  /** Rises faster and faster, so that it strikes its place on the way in. */
  const lifted = () => {
    const share = span(world.time, lift.at, lift.length);
    const curve = lift.to > lift.from ? easeIn : smooth;
    return mix(lift.from, lift.to, curve(share));
  };
  /** Middle and height of the total between its corner and the centre. */
  function place(text: string) {
    const share = lifted();
    const small = numberLength(text, corner.height);
    const large = Math.min(
      centre.height,
      (centre.height * 1080) / numberLength(text, centre.height),
    );
    return {
      share,
      x: mix(corner.x - small / 2, centre.x, share),
      y: mix(corner.y, middle, share),
      height: mix(corner.height, large, share),
    };
  }
  /** Where a flying number arrives: the middle of the total. */
  const nest = () => place(String(Math.max(goal, 100)));
  function drawEntrance(home: number) {
    const { painter, faces, shapes, time } = world;
    const { gold, label, shout } = faces;
    const age = time - entrance.at;
    if (!gold || !label || age < 0) return;
    const full = Math.min(176, 1120 / measure(gold, title, 1));
    const size = mix(full, titleAt.size, home);
    const left = titleAt.x + measure(label, title, titleAt.size) / 2;
    const x = mix(centre.x, left, home);
    const y = mix(306, titleAt.y, home);
    painter.draw(shapes.glow, {
      x,
      y: y + 40,
      width: 1500,
      height: 620,
      tint: [0.7, 1, 1.5],
      alpha: 0.5 * (1 - home) * span(age, 0, 0.12),
      add: 1,
    });
    // The letters fall in one after the other.
    write(painter, gold, title, {
      x,
      y,
      size,
      each(i, count) {
        const own = span(age, i * 0.022, 0.13);
        const flash = decay(age - i * 0.022 - 0.1, 0.09);
        return {
          dx: (i - (count - 1) / 2) * mix(46, 0, own),
          scale: mix(2.6, 1, backOut(own, 1.5)),
          look: {
            alpha: own * (1 - home),
            tint: [1 + flash * 1.5, 1 + flash * 1.5, 1 + flash * 1.5],
          },
        };
      },
    });
    write(painter, label, title, { x, y, size, look: { alpha: home } });
    if (shout)
      write(painter, shout, entrance.words, {
        x: centre.x,
        y: 486,
        size: 88,
        each(i) {
          const own = span(age, 0.26 + i * 0.026, 0.12);
          return {
            scale: mix(1.8, 1, backOut(own, 1.6)),
            look: { alpha: own * (1 - home) },
          };
        },
      });
  }
  const hud = {
    get goal() {
      return goal;
    },
    /** How much of the corners is to be seen. */
    get clear() {
      return clear;
    },
    /** Shows a settled total. */
    set(value: number) {
      goal = shown = value;
      pops = [];
      bump = -9;
    },
    add(value: number) {
      goal += value;
      bump = world.time;
    },
    /** Moves the total to a height in the middle, or back to its corner. */
    lift(to: number | null, length: number) {
      if (to !== null) middle = to;
      const share = Number(to !== null);
      lift = { from: lifted(), to: share, at: world.time, length };
    },
    /** The name of the stage fills the screen, then takes its corner. */
    enter(words: string) {
      entrance = { at: world.time, leave: world.time + 1.1, words };
    },
    /** The name of the stage still stands in the middle. */
    get naming() {
      return world.time < entrance.leave;
    },
    /** A stop does not wait for the name. */
    hurry() {
      entrance.leave = Math.min(entrance.leave, world.time);
    },
    /** Throws a number up at a moment and carries it into the total. */
    pop(
      value: number,
      x: number,
      y: number,
      {
        at = world.time,
        height = 150,
        hold = 0.34,
        slam = false,
        finish = foil(value),
        travel = 0.36,
        bend = 120,
      } = {},
    ) {
      const text = "+" + value;
      pops.push({
        text,
        value,
        x: inside(text, x, height),
        y,
        height,
        at,
        hold,
        finish,
        slam,
        credited: false,
        travel,
        bend,
      });
      // The game rests only when its last number has reached the total.
      world.stay(at + hold + travel);
    },
    step(dt: number, covered = false) {
      clear = covered ? 0 : Math.min(1, clear + dt / 0.25);
      const gap = goal - shown;
      if (gap > 0)
        shown = Math.min(goal, shown + Math.max(dt * 60, gap * dt * 13));
      for (const pop of pops) {
        if (pop.credited || world.time < pop.at + pop.hold + pop.travel)
          continue;
        pop.credited = true;
        hud.add(pop.value);
        const { x, y } = nest();
        world.burst(x, y, 7, { speed: 380, size: 18 });
      }
      pops = pops.filter((pop) => !pop.credited);
    },
    drawPops() {
      const { painter, numerals, time, shapes } = world;
      if (!numerals) return;
      const goalAt = nest();
      for (const pop of pops) {
        const age = time - pop.at;
        const early = pop.slam ? 0.1 : 0;
        if (age < -early) continue;
        const landing = pop.slam
          ? mix(2.7, 1, easeIn(span(age, -early, early)))
          : 1;
        const arrival = mix(0.35, 1, backOut(span(age, 0, 0.13), 2.6));
        const settle = pop.slam
          ? 1 + 0.16 * decay(Math.max(0, age), 0.05) * (age > 0 ? 1 : 0)
          : arrival;
        const fly = span(age, pop.hold, pop.travel);
        const pull = easeIn(fly);
        const size = pop.height * landing * settle * mix(1, 0.42, pull);
        const way = mix(pop.x, goalAt.x, pull);
        // A number that still falls may be larger than the glass.
        const x = pull ? inside(pop.text, way, size) : way;
        const y =
          mix(pop.y, goalAt.y, pull) - Math.sin(fly * Math.PI) * pop.bend;
        const glow = decay(Math.max(0, age), 0.12);
        painter.draw(shapes.glow, {
          x,
          y,
          width: size * (pop.text.length + 1) * 0.95,
          height: size * 2.1,
          tint: [0.5, 0.75, 1.2],
          alpha: 0.32 * (1 - pull) * clamp(age / 0.05),
          add: 1,
        });
        drawNumber(painter, numerals, pop.text, {
          x,
          y,
          height: size,
          finish: pop.finish,
          look: {
            // It melts into the total instead of covering it.
            alpha:
              (pop.slam ? span(age, -early, 0.06) : 1) *
              (1 - span(pull, 0.62, 0.34)),
            tint: [1 + glow, 1 + glow, 1 + glow],
            skew: fly * 0.18,
          },
        });
      }
    },
    drawTotal() {
      const { painter, numerals, faces, time, shapes } = world;
      if (!clear) return;
      const hit = decay(time - bump, 0.07);
      const text = String(Math.round(shown));
      const { share, x, y, height } = place(text);
      const length = numberLength(text, height);
      painter.draw(shapes.glow, {
        x,
        y,
        width: length + mix(420, 760, share),
        height: height * mix(3, 2.5, share),
        tint: [0.1, 0.2, 0.42],
        alpha: clear * mix(0.34, 0.5, share),
      });
      if (share > 0.02)
        painter.draw(shapes.glow, {
          x,
          y,
          width: length + 620,
          height: height * 2.6,
          tint: [1.2, 0.86, 0.36],
          alpha: share * (0.34 + 0.08 * Math.sin(time * 4)),
          add: 1,
        });
      if (faces.label) {
        const size = mix(38, 72, share);
        const beside =
          x - length / 2 - 18 - measure(faces.label, "TOTAL", size) / 2;
        write(painter, faces.label, "TOTAL", {
          x: mix(beside, centre.x, share),
          y: mix(y + 22, y - height * 0.5 - 40, share),
          size,
          look: { alpha: clear },
        });
      }
      if (!numerals) return;
      drawNumber(painter, numerals, text, {
        x,
        y,
        height: height * (1 + hit * mix(0.16, 0.1, share)),
        finish: rich(Number(text)) ? "prism" : "gold",
        look: { alpha: clear, tint: [1 + hit * 1.4, 1 + hit * 1.2, 1 + hit] },
      });
    },
    /** Name of the stage in its corner, or on the way there. Returns how far
        it has come, for what stands below it. */
    drawTitle() {
      const { painter, faces, time } = world;
      const home = smooth(span(time, entrance.leave, 0.3));
      if (faces.label && home >= 1)
        write(painter, faces.label, title, {
          ...titleAt,
          align: "left",
          look: { alpha: clear },
        });
      if (home < 1) drawEntrance(home);
      return home;
    },
    /** A phrase that slams in, stays and slides away. */
    drawCall(text: string, from: number, stay: number, y = 360, size = 104) {
      const { painter, faces, time } = world;
      const age = time - from;
      if (!faces.shout || age < 0 || age > stay + 0.2) return;
      const out = smooth(span(age, stay, 0.2));
      write(painter, faces.shout, text, {
        x: stageWidth / 2 + out * 90,
        y,
        size,
        look: { alpha: 1 - out },
        each(i, count) {
          const own = span(age, i * 0.018, 0.13);
          return {
            dx: (i - (count - 1) / 2) * mix(34, 0, own),
            scale: mix(2.1, 1, backOut(own, 1.4)),
            look: { alpha: own * (1 - out) },
          };
        },
      });
    },
  };
  return hud;
}
export type Hud = ReturnType<typeof createHud>;
