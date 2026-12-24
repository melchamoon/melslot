// SKY CLIMB. The two ride a guitar up through the sky, from inside the clouds
// to the moon. The camera only ever rises. Nothing takes them down again.
import type { Climb, ClimbTurn } from "../engine/climb.ts";
import { awardAmountTier } from "../engine/award-amount.ts";
import { flightOver } from "../engine/legend.ts";
import { cloudArt } from "./art.ts";
import { createCall } from "./climb-call.ts";
import { createClimbCard } from "./climb-card.ts";
import { createCount } from "./climb-count.ts";
import { altitude, createSky, isTop, storey } from "./climb-sky.ts";
import { createWarp, leapBeats } from "./climb-warp.ts";
import { createFlight } from "./flight.ts";
import { heatColour, type Hud } from "./hud.ts";
import {
  backOut,
  clamp,
  decay,
  drift,
  easeIn,
  easeOut,
  mix,
  quintOut,
  random,
  smooth,
  span,
} from "./motion.ts";
import type { Finish } from "./numerals.ts";
import { createGrains } from "./particles.ts";
import type { Scene, View, Zone } from "./scene.ts";
import type { SkyCue } from "./sound.ts";
import type { World } from "./world.ts";

export type ClimbView = View & {
  stage: number;
  /** Games since they entered the stage, with the stops of this one. */
  stay: number;
  /** Certain games to go. */
  left: number;
  /** Only a small role keeps them in the air. */
  extra: boolean;
  turn: Readonly<ClimbTurn> | null;
};

const finishes = { small: "diamond", medium: "gold", large: "prism" } as const;
const foil = (value: number): Finish => finishes[awardAmountTier(value)];
/** Semitones into the key of the song. */
const tune = (steps: number) => 2 ** (steps / 12);
const chord = tune(6);
/** What the lever sounds like from green on. */
const heats = ["climbGreen", "climbRed", "climbRainbow"] as const;
const home = { x: 540, y: 404, width: 800 };
/** Where the guitar burns, from its middle. */
const nozzle = { x: -318, y: 214 };
const big = { x: 968, y: 464 };
/** From this stage on they fly among the stars. */
const starry = 4;
/** The moon comes into the picture from this far below its place. */
const approach = 760;

export function createClimb(world: World, hud: Hud): Scene<ClimbView> {
  const { painter, shapes, art } = world;
  const flight = createFlight(36);
  // These burn and drift behind the guitar, everything else in front of it.
  const jet = createGrains(460);
  const dust = createGrains(220);
  let view: ClimbView | undefined;
  let alt = altitude(1, 0);
  let goal = alt;
  /** The way through the ceiling into the next stage. */
  let leg:
    | {
        from: number;
        to: number;
        start: number;
        burst: number;
        end: number;
        /** The guitar shoots off to the moon at this moment. */
        leap?: number;
      }
    | undefined;
  /** Another height that this one takes over from without a journey. */
  let ghost = { alt, at: -9 };
  const drawSky = createSky(world);
  const warp = createWarp(world);
  const call = createCall(world);
  const drawLeft = createCount(world);
  let drawn = false;
  let exit = Infinity;
  let entry = -9;
  let gone = false;
  let heat = 0;
  let thrust = 0;
  let speed = 0.5;

  const heightOf = ({ stage, stay }: ClimbView) => altitude(stage, stay);
  /** Share of the way out of the clouds and into space. */
  const space = () => clamp((alt - storey * 2.4) / (storey * 1.2));
  function enter(next: ClimbView) {
    view = next;
    world.airless = next.stage >= starry;
  }
  function boost(power: number) {
    thrust = Math.min(2.4, thrust + power);
    world.shake(5 + power * 5);
  }
  /** Where the guitar flies, from its usual place. */
  function ride() {
    const { time } = world;
    const bob = Math.sin(time * 2.1) * 8 - thrust * 15;
    const back = backOut(span(time, entry, 0.75), 1.1);
    const away = time - exit;
    const dip = smooth(span(away, 0, 0.22));
    const go = easeIn(span(away, 0.12, 1.05));
    const shove = warp.shove();
    return {
      x:
        home.x +
        shove.x +
        drift(time * 0.8, 5) * 10 +
        mix(-1180, 0, back) -
        46 * dip +
        1500 * go,
      y: home.y + shove.y + bob + mix(620, 0, back) + 30 * dip - 1050 * go,
      angle: -0.05 - thrust * 0.03 - 0.16 * go,
    };
  }
  function puffs(count: number) {
    if (world.calm) return;
    for (let i = 0; i < count; i++)
      world.grains.add({
        sprite: shapes.puff,
        x: random(-100, 1380),
        y: random(-260, 420),
        vx: random(-120, 120),
        vy: random(900, 1700),
        life: random(0.45, 0.85),
        from: random(280, 440),
        to: random(420, 720),
        angle: random(0, 6),
        alpha: 0.7,
        add: 0,
        fade: 0.7,
      });
  }
  /** Beads of light that rush down past the guitar. */
  function rain(count: number) {
    if (world.calm) return;
    for (let i = 0; i < count; i++) {
      const near = Math.random();
      dust.add({
        sprite: i % 4 ? shapes.core : shapes.star,
        x: random(-20, 1300),
        y: random(-60, -10),
        vx: random(-14, 14),
        vy: (110 + speed * 210) * mix(0.5, 1.7, near),
        life: 4.2 / (0.6 + speed * 0.5),
        from: mix(7, 20, near) * (i % 4 ? 1 : 2.2),
        tint: [0.9 + near * 0.5, 1.2, 1.6],
        alpha: mix(0.4, 0.9, near),
        fade: 0.2,
      });
    }
  }
  /** A number under the pressed button, a step higher with every stop. All of
      its sounds start with the finger, and it shows when they are heard. The
      last stop brings a sound of its own. */
  function add(value: number, reel: number, step: number, final?: SkyCue) {
    const tier = awardAmountTier(value);
    const small = tier === "small";
    const at = final
      ? world.strike(final)
      : world.strike("chime", undefined, {
          gain: 0.7,
          rate: tune([2, 5][step - 1]),
        });
    if (!small) world.strike(tier === "large" ? "rainbow" : "large");
    else if (value >= 50 && !final) world.strike("small");
    const x = 900 + reel * 62;
    // Even a quick hand never covers the number before.
    const y = 660 - step * 112;
    hud.pop(value, x, y, {
      at,
      height: small ? 124 + Math.min(value, 50) * 0.5 : 186,
      hold: small ? 0.34 : 0.62,
      finish: foil(value),
      bend: 40,
    });
    world.at(at, () => {
      boost(small ? 0.8 : 1.4);
      world.burst(x, y, value >= 50 ? 24 : 10, { speed: 700 });
      if (small) return;
      world.flare([1, 0.92, 0.7], 0.24);
      world.wave(big.x, big.y, 1);
    });
  }
  /** The great number of a third stop falls onto the music. A run of notes
      leads up to it from 100 medals on. */
  function slam(value: number) {
    const tier = awardAmountTier(value);
    const loud = tier === "large";
    const long = tier !== "small";
    const { at } = long
      ? world.grid(world.time + 0.32, 0.5)
      : world.grid(world.time + 0.16, 1);
    world.land(at, loud ? "slamTop" : long ? "slam" : "gain", () => {
      boost(loud ? 2 : 1.3);
      world.flare([1, 0.94, 0.78], loud ? 0.5 : 0.28, 0.12);
      world.wave(big.x, big.y, loud ? 1.8 : 1.1);
      world.shake(loud ? 24 : 14);
      world.burst(big.x, big.y, loud ? 90 : 40, { speed: 1300 });
      if (loud) world.confetti(90);
    });
    hud.pop(value, big.x, big.y, {
      at,
      slam: true,
      height: loud ? 224 : tier === "medium" ? 200 : 176,
      hold: loud ? 1 : tier === "medium" ? 0.66 : 0.46,
      finish: foil(value),
      bend: 40,
    });
    return at;
  }
  /** Off to the moon, a gear higher on every beat. */
  function shoot(leap: number, burst: number, step: number) {
    warp.begin(leap, burst, home.x + nozzle.x, home.y + nozzle.y);
    world.land(leap, "boom");
    world.land(leap, "crash", undefined, { gain: 0.8 });
    world.land(leap, "power", undefined, { rate: chord });
    world.land(leap, "soar", () => {
      dust.clear();
      world.flare([0.85, 0.95, 1], 0.42, 0.1);
      world.wave(home.x, home.y, 1.8, 2100);
      world.shake(26);
    });
    for (let gear = 1; gear < leapBeats; gear++) {
      const at = leap + gear * step;
      world.land(at, "kick");
      world.land(
        at,
        "tomMid",
        () => {
          world.wave(home.x, home.y, 0.7 + gear * 0.2, 2100);
          world.shake(12 + gear * 5);
        },
        { rate: tune(gear * 2) },
      );
    }
  }
  /** Through the ceiling and out into the next stage. */
  function rise(next: ClimbView) {
    const { stage } = next;
    const top = isTop(stage);
    // The run of notes up to the ceiling needs its time.
    const { at, step } = world.grid(world.time + (top ? 0.24 : 0.36), 1);
    // Space keeps them waiting in silence. The moon is a journey of its own.
    const high = stage > 4;
    const leap = top && !world.calm ? at : undefined;
    const burst = at + step * (leap ? leapBeats : top ? 2 : high ? 1 : 0);
    leg = {
      from: alt,
      to: heightOf(next),
      start: world.time,
      burst,
      end: burst + 1.05,
      leap,
    };
    goal = leg.to;
    if (leap) shoot(leap, burst, step);
    else {
      boost(1.7);
      if (top) world.strike("soar", undefined, { gain: 0.9 });
    }
    if (high) world.silence(at, burst);
    if (top) {
      world.land(burst, "riser", undefined, { rate: tune(-4) });
      world.land(burst, "crash");
      world.land(burst, "boom");
      world.land(burst, "power", undefined, { gain: 0.8, rate: chord });
      world.land(burst, "jackpot");
    }
    // Three ranks: the sky, space and the moon.
    world.land(burst, top ? "rainbow" : high ? "space" : "rise", () => {
      thrust = 2.4;
      world.flare([1, 1, 1], 0.6, 0.14);
      world.wave(home.x, home.y, 1.7);
      world.shake(24);
      world.burst(home.x, 300, high ? 90 : 40, {
        speed: 1500,
        tint: [0.8, 0.95, 1.2],
      });
      if (high) world.confetti(top ? 200 : 110);
    });
    // The climb pays nothing by itself. The next game has the better odds.
    const rest = burst + step * 3;
    call.begin(burst, rest);
    world.stay(rest);
  }
  /** The guitar carries the two out of the picture. */
  function depart() {
    const { at } = world.grid(world.time + 0.2, 1);
    world.land(at, "depart", () => {
      exit = world.time;
      thrust = 2.4;
      world.shake(14);
      world.wave(home.x, home.y, 1.1);
    });
    world.stay(at + 1.35);
  }

  /** Games to go. Its end must not show before the guitar itself moves off. */
  function drawCount(next: ClimbView) {
    const { time } = world;
    const alpha = gone ? 0 : hud.clear * (1 - span(time, exit, 0.25));
    drawLeft(next, { time, alpha, pulse: decay(world.beat() % 1, 0.18) });
  }

  return {
    rest(next) {
      enter(next);
      const before = alt;
      alt = goal = heightOf(next);
      // A quick jump still melts from one sky into the other.
      if (drawn && Math.abs(before - alt) > 1)
        ghost = { alt: before, at: world.time };
      leg = undefined;
      warp.end();
      gone = next.over;
      exit = Infinity;
      entry = -9;
      heat = next.stops < 3 ? next.heat : 0;
      thrust = 0;
      call.leave();
      jet.clear();
    },
    lever(next, first) {
      if (gone || exit < Infinity) {
        gone = false;
        exit = Infinity;
        entry = world.time;
      }
      enter(next);
      heat = next.heat;
      call.leave();
      const { time } = world;
      let at = time;
      if (heat >= 2) at = world.strike(heats[heat - 2]);
      if (first) {
        at = world.strike("title");
        world.strike("crash");
        world.strike("power", undefined, { gain: 0.8, rate: chord });
      }
      world.at(at, () => {
        world.flare(heatColour(heat, at), 0.1 + heat * 0.06);
        boost(0.6 + heat * 0.2);
        if (!first) return;
        world.flare([1, 1, 1], 0.45, 0.12);
        world.shake(18);
        world.wave(home.x, home.y, 1.5);
        thrust = 2.2;
      });
    },
    stop(next, reel) {
      enter(next);
      const { turn, stops } = next;
      if (!turn) return;
      const { gains, ends, rise: rises } = turn;
      const value = gains[stops - 1];
      const extra = !gains[0];
      // The press itself never tells what the stop will bring.
      if (stops < 3) {
        world.strike("stop", () => {
          goal = heightOf(next);
          // Without a promise the engine only roars louder.
          if (!value) boost(0.5 + stops * 0.4);
        });
        if (value) add(value, reel, stops);
        return;
      }
      const struck = world.strike("stop", () => boost(0.8));
      world.answer(struck + 0.08, () => {
        if (ends) return depart();
        if (rises) {
          // The engine lights up before they leave for the moon.
          const moon = isTop(next.stage);
          if (value >= 100)
            // A great number has the picture to itself before they climb.
            return world.at(slam(value) + 0.9, () => {
              if (moon) world.strike("ignite");
              rise(next);
            });
          add(value, reel, 3, moon ? "ignite" : "gain");
          return rise(next);
        }
        goal = heightOf(next);
        if (extra || value >= 100) slam(value);
        else add(value, reel, 3, "gain");
      });
    },
    step(dt) {
      const { time, calm } = world;
      thrust *= 0.5 ** (dt / 0.6);
      const rush = leg ? 1.6 * decay(Math.abs(time - leg.burst), 0.4) : 0;
      speed += (0.55 + thrust * 2.4 + rush - speed) * Math.min(1, dt * 7);
      const leaping = warp.power();
      if (leaping) thrust = Math.max(thrust, 1.5 + leaping);
      if (leg) {
        const { from, to, start, burst, end, leap } = leg;
        const over = span(time, burst, end - burst);
        if (leap)
          alt =
            time < burst
              ? mix(from, to - approach, easeIn(span(time, leap, burst - leap)))
              : mix(to - approach, to, quintOut(over));
        else
          alt = mix(
            from,
            to,
            time < burst
              ? 0.46 * easeIn(span(time, start, burst - start))
              : 0.46 + 0.54 * easeOut(over),
          );
        if (time > end) {
          leg = undefined;
          warp.end();
        } else if (time > burst - (leap ? 0 : 0.3) && time < burst + 0.2) {
          if (alt < storey * 2.6) puffs(Math.random() < dt * 60 ? 3 : 2);
          else rain(6);
        }
      } else alt += (goal - alt) * Math.min(1, dt * 4.5);
      if (exit < Infinity && time > exit + 1.3) gone = true;
      if (calm) return;
      flight.step(dt, 0.22, 0.3, speed);
      jet.step(dt);
      dust.step(dt);
      warp.step(dt);
      if (!leaping && Math.random() < space() * dt * (14 + speed * 12)) rain(1);
      if (gone) return;
      // Glowing beads stream out of the guitar, in the colour of the lever.
      const colour = heatColour(heat, time);
      const force = 1 + thrust * 0.45;
      const at = ride();
      for (let i = 0; i < 2 + thrust * 3; i++) {
        const soft = i % 3 === 0;
        jet.add({
          sprite: soft ? shapes.glow : shapes.core,
          x: at.x + nozzle.x + random(-28, 28),
          y: at.y + nozzle.y + random(-24, 24),
          vx: random(-520, -260) * force,
          vy: random(240, 460) * force,
          life: random(0.22, 0.5),
          from: (soft ? random(90, 150) : random(18, 34)) * force,
          to: 8,
          tint: [
            0.12 + colour[0] * 0.9,
            0.2 + colour[1] * 0.85,
            0.3 + colour[2] * 1.05,
          ],
          alpha: soft ? 0.26 : 0.7,
        });
      }
      // The way out stays in the sky for a moment.
      if (time > exit)
        for (let i = 0; i < 4; i++)
          world.grains.add({
            sprite: i % 2 ? shapes.star : shapes.core,
            x: at.x + random(-260, 60),
            y: at.y + random(-60, 200),
            vx: random(-60, 60),
            vy: random(20, 140),
            life: random(0.6, 1.3),
            from: random(26, 74),
            to: 6,
            tint: [1.4, 1.3, 1],
          });
    },
    draw() {
      const { time, calm } = world;
      drawn = true;
      // Less movement: one sky melts into the next instead of rushing by.
      const still = calm && leg;
      const melt = still
        ? smooth(span(time, still.burst - 0.2, 0.5))
        : smooth(span(time, ghost.at, 0.3));
      if (still) drawSky(still.from, 1);
      else if (melt < 1)
        warp.past((alpha, zoom, eye) => drawSky(ghost.alt, alpha, zoom, eye));
      if (melt < 1 || still) drawSky(still ? still.to : alt, melt);
      else warp.sky((alpha, zoom, eye) => drawSky(alt, alpha, zoom, eye));
      const thick = 1 - space();
      if (thick > 0)
        flight.draw(painter, art.clouds(), {
          y: 260,
          near: 1.05,
          alpha: thick * (alt < storey ? 0.95 : 0.7),
        });
      dust.draw(painter);
      warp.draw();
      const at = ride();
      const picture = art.get("ride");
      if (!gone && picture) {
        if (heat > 1)
          painter.draw(shapes.glow, {
            x: at.x,
            y: at.y,
            width: 1240,
            height: 900,
            tint: heatColour(heat, time),
            alpha: 0.42 + 0.1 * Math.sin(time * 6),
            add: 1,
          });
        jet.draw(painter);
        const body = {
          width: home.width,
          height: (home.width * picture.height) / picture.width,
          angle: at.angle,
        };
        warp.trail((x, y, alpha) =>
          painter.draw(picture, {
            ...body,
            x: at.x + x,
            y: at.y + y,
            tint: [0.5, 0.85, 1.3],
            fill: 1,
            alpha,
            add: 1,
          }),
        );
        painter.draw(picture, { ...body, x: at.x, y: at.y });
      } else jet.draw(painter);
      hud.drawTitle();
      if (view) drawCount(view);
    },
    drawCall: () => call.draw(),
  };
}

export const climbZone: Zone = {
  id: "climb",
  words: { title: "DUAL DRIVE", labels: "", calls: { saved: "復活！" } },
  art: ["ride", "climbCall", "climbCloud", "climbBlue", ...cloudArt],
  later: ["climbDusk", "climbStars", "climbEarth", "climbMoon"],
  coming: ({ judge }) => judge?.drive === true && judge.step === "ready",
  read(s) {
    const { legend, spin, judge, left } = s;
    const climb: Climb | undefined = legend?.climb;
    if (!legend || !climb || judge) return undefined;
    const stops = spin ? spin.stopped.length : 3;
    const { stage, stay, turn } = climb;
    const over = flightOver(s);
    const view: ClimbView = {
      total: legend.total,
      heat: turn?.heat ?? 0,
      stops,
      over,
      stage,
      stay: stay + (stops % 3) / 3,
      // The third stop has already booked what follows an ending. That must
      // not show before the guitar leaves.
      left: over ? 0 : Math.max(0, left - Number(!!spin)),
      extra: over || !left,
      turn: turn && structuredClone(turn),
    };
    return { run: climb, turn, view };
  },
  assemble: (world, hud) => ({
    scene: createClimb(world, hud),
    card: createClimbCard(world),
  }),
};
