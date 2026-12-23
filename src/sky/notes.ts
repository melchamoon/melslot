// The medals that a rare role adds while DUAL BONUS pays out. The first two
// stops gather light over the film. The third turns it into a number, which
// flies into the medals that are left.
import { awardAmountTier } from "../engine/award-amount.ts";
import { stageWidth, type Rgb } from "./gl.ts";
import { heatColour } from "./hud.ts";
import {
  backOut,
  decay,
  easeIn,
  easeOut,
  mix,
  pick,
  random,
  span,
} from "./motion.ts";
import { drawNumber, type Finish } from "./numerals.ts";
import type { World } from "./world.ts";

type Tier = ReturnType<typeof awardAmountTier>;
type Desk = {
  /** Middle and height of the medals that are left, on the stage. */
  aim: () => { x: number; y: number; height: number };
  /** Medals that have not reached the readout yet. */
  hold: (medals: number) => void;
  /** The first of them have arrived. */
  arrive: () => void;
  /** Colour of the number that has just landed. */
  shine: (tier?: Tier) => void;
};

const foils: Record<Tier, Finish> = {
  small: "diamond",
  medium: "gold",
  large: "prism",
};
const silver: Rgb = [0.55, 0.85, 1.25];
const gold: Rgb = [1.25, 0.84, 0.3];
/** The number stands below the faces of the two players. */
const spot = { x: stageWidth / 2, y: 462 };
/** Where the plate of each reel lies. */
const plates = [341, 640, 933] as const;
const plateY = 616;
/** Beads need this long from their plate to the middle. */
const gathering = 0.24;
const travel = 0.4;
const roll = 0.34;
const foilTints: readonly Rgb[] = [
  [1, 0.97, 0.9],
  [0.86, 0.93, 1],
  [1, 0.8, 0.3],
  [1, 0.42, 0.6],
  [0.4, 0.85, 1],
];

const heightOf = (value: number) =>
  value < 100 ? 140 + value : 236 + (value - 100) * 0.19;

export function createNotes(world: World, desk: Desk) {
  const { shapes, grains } = world;
  /** The light that the stops have gathered, 0 to 2. */
  const dark = { from: 0, to: 0, at: -9, rich: Infinity, burst: Infinity };
  let orb = { ...dark };
  /** What the number reads from each moment on. */
  let steps: { at: number; value: number }[] = [];
  let total = 0;
  let leave = Infinity;
  let landed = Infinity;
  let falls = false;
  let nest = desk.aim();

  const charge = () =>
    mix(orb.from, orb.to, easeOut(span(world.time, orb.at, 0.3)));
  const present = () => steps.findLast(({ at }) => world.time >= at);

  /** Light runs from the plate of a reel into the middle. */
  function gather(reel: number, tint: Rgb) {
    if (world.calm) return;
    const x = plates[reel];
    world.burst(x, plateY, 14, { speed: 520, size: 20, tint });
    for (let i = 0; i < 26; i++) {
      const life = gathering + random(0, 0.14);
      const from = { x: x + random(-60, 60), y: plateY + random(-34, 34) };
      grains.add({
        sprite: i % 3 ? shapes.core : shapes.star,
        ...from,
        vx: (spot.x + random(-34, 34) - from.x) / life,
        vy: (spot.y + random(-34, 34) - from.y) / life,
        life,
        from: i % 3 ? random(14, 26) : random(40, 66),
        to: 8,
        fade: 0.2,
        tint: [tint[0] * 1.6, tint[1] * 1.6, tint[2] * 1.6],
      });
    }
  }
  /** Silver tape shot over the players from both sides. */
  function tape(count: number) {
    if (world.calm) return;
    for (let i = 0; i < count * 2; i++) {
      const left = i % 2 === 0;
      const angle = random(-1.3, -0.7);
      const pace = random(1100, 2300);
      grains.add({
        sprite: shapes.scrap,
        x: left ? -20 : stageWidth + 20,
        y: 730,
        vx: Math.cos(angle) * pace * (left ? 1 : -1),
        vy: Math.sin(angle) * pace,
        fall: 560,
        drag: 0.72,
        life: random(1.7, 3),
        from: random(8, 12),
        stretch: random(8, 17),
        angle: random(0, 6.28),
        spin: random(-4, 4),
        flutter: random(2.5, 6),
        tint: pick(foilTints),
        add: 0,
        fade: 0.25,
      });
    }
  }
  function small(value: number) {
    desk.shine("small");
    const more = value >= 50;
    world.burst(spot.x, spot.y, more ? 44 : 26, {
      speed: more ? 1050 : 820,
      tint: silver,
    });
    world.wave(spot.x, spot.y, more ? 0.9 : 0.6);
  }
  function slam() {
    desk.shine("medium");
    world.flare([1, 0.92, 0.72], 0.24, 0.07);
    world.shake(15);
    world.wave(spot.x, spot.y, 1.3);
    world.burst(spot.x, spot.y, 72, { speed: 1350, tint: gold });
    tape(20);
    world.confetti(40);
  }
  function grow(turn: number) {
    world.flare([1, 0.92, 0.72], 0.2, 0.07);
    world.shake(12 + turn * 4);
    world.wave(spot.x, spot.y, 1.2 + turn * 0.2);
    world.burst(spot.x, spot.y, 48 + turn * 14, { speed: 1300, tint: gold });
  }
  function crown() {
    desk.shine("large");
    world.flare([1, 0.96, 0.9], 0.42, 0.1);
    world.shake(30);
    world.wave(spot.x, spot.y, 1.9);
    for (const heat of [2, 3, 4, 1])
      world.burst(spot.x, spot.y, 34, {
        speed: 1650,
        tint: heat === 4 ? gold : heatColour(heat, 0),
      });
    tape(54);
    world.confetti(170);
  }

  /** The number leaves for the readout and rolls into it. */
  function book(from: number, length = travel) {
    leave = from;
    landed = from + length;
    world.stay(landed + roll);
  }
  function clear() {
    world.clear();
    steps = [];
    leave = landed = Infinity;
    total = 0;
    desk.hold(0);
    desk.shine();
  }

  return {
    /** Nothing moves and nothing waits for the next stop. */
    get idle() {
      return !steps.length && !orb.to && !world.busy && !grains.count;
    },
    /** The first and the second stop of a game that adds medals. */
    charge(reel: number, stops: number, amount: number) {
      const rich = stops > 1 && amount >= 100;
      const heard = world.strike(stops > 1 ? "tomMid" : "tomLow", () =>
        gather(reel, rich ? gold : silver),
      );
      if (rich) world.strike("clap", undefined, { gain: 0.6 });
      orb = {
        from: charge(),
        to: stops,
        at: heard + gathering * 0.7,
        rich: rich ? heard + gathering * 0.7 : Infinity,
        burst: Infinity,
      };
    },
    /** The third stop. Every larger amount starts out as the smaller one. */
    award(reel: number, amount: number) {
      clear();
      total = amount;
      desk.hold(amount);
      const tier = awardAmountTier(amount);
      if (tier === "small") {
        const heard = world.strike("small", () => small(amount));
        world.strike("kick");
        if (amount >= 50) world.strike("clap", undefined, { gain: 0.7 });
        falls = false;
        steps = [{ at: heard, value: amount }];
        orb.burst = heard;
        book(heard + 0.8);
        return;
      }
      const heard = world.strike("kick", () => gather(reel, gold));
      const hit = world.grid(heard + 0.15, 0.5).at;
      orb.burst = hit;
      falls = true;
      steps = [{ at: hit, value: 100 }];
      world.silence(heard + 0.02, hit);
      world.land(hit, "clap");
      world.land(hit, "crash", undefined, { gain: 0.8 });
      world.land(hit, "boom", undefined, { gain: 0.6 });
      world.land(hit, "large", slam);
      if (tier === "medium") {
        world.land(hit + 1.45 + travel, "chime", undefined, { gain: 0.6 });
        return book(hit + 1.45);
      }
      // Just when it seems to be over, the number grows on the beat.
      const { at, step } = world.grid(hit + 0.62, 1);
      let last = at;
      for (let value = 200; value < amount; value += 100) {
        const turn = value / 100 - 2;
        last = at + turn * step;
        steps.push({ at: last, value });
        const tone = { rate: 2 ** (turn / 6) };
        world.land(last, "tomMid", undefined, tone);
        world.land(last, "clap");
        world.land(last, "power", () => grow(turn), tone);
      }
      const final = last + step * 2;
      steps.push({ at: final, value: amount });
      world.at(last, () => {
        world.land(final, "riser", undefined, { gain: 0.9 });
        world.silence(final - step * 1.2, final);
      });
      world.land(final, "crash");
      world.land(final, "boom");
      world.land(final, "jackpot");
      world.land(final, "rainbow", crown);
      const most = amount >= 500;
      for (const wait of most ? [0.75, 1.5] : [0.75])
        world.land(final + wait, "crackle", () => {
          world.confetti(110);
          tape(16);
          world.flare([1, 0.9, 0.7], 0.18, 0.1);
        });
      const stay = most ? 2.7 : 2;
      world.land(final + stay + travel, "chime", undefined, { gain: 0.8 });
      book(final + stay);
    },
    /** The next lever does not wait. What is still due arrives at once. */
    finish() {
      orb = { ...dark };
      if (!steps.length || world.time >= leave) return;
      const shown = present()?.value;
      world.clear();
      const { time } = world;
      falls = false;
      if (shown !== total) steps = [{ at: time, value: total }];
      book(time + (shown === total ? 0 : 0.16), 0.28);
    },
    /** Shows the medals that are left, without the way there. */
    rest() {
      clear();
      world.still();
      orb = { ...dark };
    },
    step() {
      const { time } = world;
      if (time >= orb.burst) orb = { ...dark };
      if (landed === Infinity) return;
      if (steps.length && time < leave) nest = desk.aim();
      if (steps.length && time >= landed) {
        steps = [];
        desk.arrive();
        desk.shine();
        world.burst(nest.x, nest.y, 18, { speed: 460, size: 18 });
      }
      if (time < landed) return;
      const share = span(time, landed, roll);
      desk.hold(Math.round(total * (1 - easeOut(share))));
      if (share === 1) landed = leave = Infinity;
    },
    /** The gathered light, behind the sparks. */
    drawLight() {
      const { painter, time } = world;
      const due =
        orb.burst === Infinity ? 0 : span(time, orb.burst - 0.16, 0.16);
      const level = time < orb.burst ? charge() : 0;
      if (level <= 0) return;
      const rich = span(time, orb.rich, 0.18);
      const tint: Rgb = [
        mix(silver[0], gold[0], rich),
        mix(silver[1], gold[1], rich),
        mix(silver[2], gold[2], rich),
      ];
      const beat = decay(((world.beat() % 1) + 1) % 1, 0.3);
      const size = (180 + level * 130) * (1 + beat * 0.12) * (1 - due * 0.7);
      for (const [wide, alpha] of [
        [2.8, 0.3],
        [1.3, 0.5],
        [0.6, 0.9],
      ] as const)
        painter.draw(shapes.glow, {
          ...spot,
          width: size * wide * 1.25,
          height: size * wide,
          tint,
          alpha: Math.min(1, level) * alpha * (1 + due),
          add: 1,
        });
      painter.draw(shapes.glow, {
        ...spot,
        width: size * 0.52,
        height: size * 0.52,
        tint: [1.6, 1.6, 1.6],
        alpha: Math.min(1, level) * (0.7 + beat * 0.3),
        add: 1,
      });
      if (!world.calm && random() < level * 0.22)
        grains.add({
          sprite: shapes.star,
          x: spot.x + random(-1, 1) * size * 0.7,
          y: spot.y + random(-1, 1) * size * 0.5,
          life: random(0.25, 0.5),
          from: random(26, 60),
          to: 6,
          rise: 0.3,
          tint,
        });
    },
    drawNumber() {
      const { painter, numerals, time, calm } = world;
      const first = steps[0];
      if (!numerals || !first) return;
      const early = falls && !calm ? 0.1 : 0;
      if (time < first.at - early) return;
      const step = present() ?? first;
      const before = steps[steps.indexOf(step) - 1];
      const age = time - step.at;
      const tier = awardAmountTier(step.value);
      const finish = foils[tier];
      const text = "+" + step.value;
      const height = heightOf(step.value);

      let size = height;
      let alpha = 1;
      if (calm) alpha = before ? 1 : span(age, 0, 0.16);
      else if (age < 0) {
        size *= mix(2.7, 1, easeIn(span(age, -early, early)));
        alpha = span(age, -early, 0.06);
      } else if (before)
        size = mix(
          heightOf(before.value),
          height,
          backOut(span(age, 0, 0.14), 5),
        );
      else if (falls) size *= 1 + 0.16 * decay(age, 0.05);
      else size *= mix(0.35, 1, backOut(span(age, 0, 0.13), 2.6));

      const fly = span(time, leave, landed - leave);
      const pull = calm ? 0 : easeIn(fly);
      if (calm) alpha *= 1 - fly;
      const beat = decay(((world.beat() % 1) + 1) % 1, 0.16);
      if (!calm && age > 0.2) size *= 1 + 0.035 * beat * (1 - fly);
      size = mix(size, nest.height * 1.3, pull);
      const x = mix(spot.x, nest.x, pull);
      const y = mix(spot.y, nest.y, pull) - Math.sin(fly * Math.PI) * 60;
      // It melts into the readout instead of covering it.
      alpha *= 1 - span(pull, 0.8, 0.2);

      const glow = calm || age < 0 ? 0 : decay(age, 0.12);
      const aura =
        tier === "large"
          ? heatColour(4, time)
          : tier === "medium"
            ? gold
            : silver;
      for (const [wide, light] of [
        [1.7, 0.26],
        [1.1, 0.34],
      ] as const)
        painter.draw(shapes.glow, {
          x,
          y,
          width: size * (text.length + 1) * 0.8 * wide,
          height: size * 1.7 * wide,
          tint: aura,
          alpha: alpha * light * (1 - pull) * (1 + 0.25 * beat + glow),
          add: 1,
        });
      // A gleam runs over the digits again and again.
      const sweep = ((age - 0.24) % 0.95) * 11 - 1;
      drawNumber(painter, numerals, text, {
        x,
        y,
        height: size,
        finish,
        look: { alpha, skew: fly * 0.18 },
        each(i) {
          const gleam =
            calm || age < 0.24 ? 0 : Math.exp(-(((sweep - i) / 0.75) ** 2));
          const lit = 1 + glow + gleam * 0.75;
          return { look: { alpha, skew: fly * 0.18, tint: [lit, lit, lit] } };
        },
      });
      if (!calm && fly > 0 && fly < 1)
        for (let i = 0; i < 3; i++)
          grains.add({
            sprite: i ? shapes.core : shapes.star,
            x: x + random(-0.8, 0.8) * size,
            y: y + random(-0.4, 0.4) * size,
            vy: random(-40, 40),
            life: random(0.25, 0.5),
            from: i ? random(10, 20) : random(30, 54),
            to: 4,
            tint: [aura[0] * 1.6, aura[1] * 1.6, aura[2] * 1.6],
          });
    },
  };
}
export type Notes = ReturnType<typeof createNotes>;
