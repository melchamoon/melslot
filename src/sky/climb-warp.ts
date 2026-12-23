// The leap from the Earth to the moon. Everything streams out of one point
// ahead of the guitar, a gear faster on every beat, until the light of the
// moon fills the picture.
import type { Rgb } from "./gl.ts";
import {
  backOut,
  clamp,
  decay,
  drift,
  easeOut,
  mix,
  pick,
  random,
  smooth,
  span,
} from "./motion.ts";
import type { World } from "./world.ts";

/** Where the neck of the guitar points to. */
const ahead = { x: 1180, y: 84 };
const heading = { x: 0.898, y: -0.44 };
/** Beats from the ignition to the moon. */
export const leapBeats = 4;
/** Pictures of the sky that grow into each other. */
const copies = 8;
const starTints: readonly Rgb[] = [
  [1.5, 1.7, 2],
  [1.1, 1.6, 2.1],
  [1.9, 1.7, 1.3],
  [1.7, 1.3, 2],
];
const cloudTints: readonly Rgb[] = [
  [0.35, 0.6, 1.2],
  [0.75, 0.4, 1.1],
  [0.2, 0.85, 1],
  [1, 0.45, 0.85],
];

type Mote = {
  angle: number;
  /** Distance from the line of flight. */
  reach: number;
  /** Distance to the picture, 1 far away and 0 at the eye. */
  depth: number;
  cloud: boolean;
  tint: Rgb;
};

export function createWarp(world: World) {
  const { painter, shapes } = world;
  let plan: { start: number; leap: number; burst: number } | undefined;
  /** What was in motion when another game cut the flight short. */
  let cut: { at: number; speed: number; way: number } | undefined;
  let stream = 0;
  const launch = (cloud: boolean, depth: number): Mote => ({
    angle: random(0, Math.PI * 2),
    reach: cloud ? random(160, 620) : random(30, 640),
    depth,
    cloud,
    tint: pick(cloud ? cloudTints : starTints),
  });
  const motes = Array.from({ length: 230 }, (_, i) =>
    launch(i < 26, random(0.1, 1)),
  );

  /** Speed from 0 to 1. It rises with every beat and breaks off at the moon. */
  function power() {
    const { time } = world;
    if (cut)
      return time < cut.at + 0.5 ? cut.speed * decay(time - cut.at, 0.08) : 0;
    if (!plan) return 0;
    const { leap, burst } = plan;
    if (time < leap) return 0;
    const beats = (leapBeats * (Math.min(time, burst) - leap)) / (burst - leap);
    const gear = Math.floor(beats);
    const kick = easeOut(clamp((beats - gear) / 0.4));
    const speed = clamp((gear + kick) / leapBeats);
    return mix(0.3, 1, speed) * span(time, leap, 0.1) * decayed(time, burst);
  }
  const decayed = (time: number, burst: number) =>
    time < burst ? 1 : decay(time - burst, 0.1);

  /** How far the guitar is along its heading. */
  function progress() {
    const { time } = world;
    if (cut) return cut.way * (1 - smooth(span(time, cut.at, 0.4)));
    if (!plan) return 0;
    const { start, leap, burst } = plan;
    if (time < leap) return -62 * smooth(span(time, start, leap - start));
    return (
      mix(-62, 54, backOut(span(time, leap, 0.24), 2.2)) *
      (1 - smooth(span(time, burst + 0.1, 0.7)))
    );
  }
  type Show = (alpha: number, zoom: number, eye: typeof ahead) => void;
  /** One picture that comes closer without end. Every copy grows, and fades
      in and out on its way, so none of them ever has to shrink again. */
  function rush(range: number, draw: Show) {
    if (!range) return draw(1, 1, ahead);
    let sum = 0;
    for (let i = 0; i < copies; i++) {
      const way = (i + stream) / copies;
      const weight = Math.sin(Math.PI * way) ** 2 + 0.001;
      sum += weight;
      draw(weight / sum, 2 ** (range * way * 1.1), ahead);
    }
  }

  return {
    power,
    /** The guitar draws back, leaps on the beat and arrives on another. */
    begin(leap: number, burst: number, x: number, y: number) {
      cut = undefined;
      plan = { start: world.time, leap, burst };
      // Light runs into the engine from all around.
      for (let i = 0; i < 46; i++) {
        const angle = random(0, Math.PI * 2);
        const far = random(190, 420);
        const wait = random(0, Math.max(0.02, leap - world.time - 0.26));
        const life = 0.26;
        world.grains.add({
          sprite: i % 4 ? shapes.core : shapes.star,
          x: x + Math.cos(angle) * far,
          y: y + Math.sin(angle) * far,
          vx: (-Math.cos(angle) * far) / life,
          vy: (-Math.sin(angle) * far) / life,
          age: -wait,
          life,
          from: i % 4 ? random(14, 26) : random(40, 70),
          to: 8,
          rise: 0.3,
          fade: 0.15,
          tint: [1, 1.5, 2],
        });
      }
    },
    end() {
      const { time } = world;
      const early = plan && time < plan.burst;
      cut = early ? { at: time, speed: power(), way: progress() } : undefined;
      plan = undefined;
    },
    /** How far the guitar stands from its usual place. */
    shove() {
      const { time } = world;
      const way = progress();
      const shiver = 5 * power();
      return {
        x: heading.x * way + drift(time * 34, 21) * shiver,
        y: heading.y * way + drift(time * 37, 22) * shiver,
      };
    },
    step(dt: number) {
      const speed = power();
      if (!speed) return;
      stream = (stream + dt * mix(0.5, 2.1, speed)) % 1;
      for (const [i, mote] of motes.entries()) {
        mote.depth -= dt * mix(0.25, 1.9, speed) * (mote.cloud ? 0.7 : 1);
        if (mote.depth < 0.05) motes[i] = launch(mote.cloud, random(0.8, 1.05));
      }
    },
    sky: (draw: Show) =>
      rush(plan && world.time < plan.burst ? power() : 0, draw),
    /** The sky as it stood when the flight was cut short. */
    past: (draw: Show) => rush(cut?.speed ?? 0, draw),
    /** Stars and clouds of light that rush by behind the guitar. */
    draw() {
      const speed = power();
      if (!speed) return;
      const { time } = world;
      const trail = 0.018 + 0.15 * speed;
      painter.draw(shapes.glow, {
        ...ahead,
        width: 1500,
        height: 1500,
        tint: [0.35, 0.75, 1.2],
        alpha: 0.5 * speed,
        add: 1,
      });
      for (const { angle, reach, depth, cloud, tint } of motes) {
        const near = (0.55 * reach) / depth;
        const far = (0.55 * reach) / (depth + trail);
        const long = near - far;
        const middle = (near + far) / 2;
        const x = ahead.x + Math.cos(angle) * middle;
        const y = ahead.y + Math.sin(angle) * middle;
        if (Math.max(Math.abs(x - 640) - 640, Math.abs(y - 360) - 360) > long)
          continue;
        const seen = clamp((1.05 - depth) / 0.35) * Math.min(1, speed * 1.6);
        if (cloud) {
          const wide = 150 / depth;
          painter.draw(shapes.glow, {
            x,
            y,
            width: wide * 1.5 + long,
            height: wide,
            angle,
            tint,
            alpha: seen * 0.3,
            add: 1,
          });
          continue;
        }
        // A bead of light with a soft tail, and no hard edge anywhere.
        const size = clamp(7 / depth, 9, 34);
        painter.draw(shapes.glow, {
          x,
          y,
          width: size + long * 1.9,
          height: size * 1.7,
          angle,
          tint,
          alpha: seen * 0.62,
          add: 1,
        });
        painter.draw(shapes.core, {
          x: ahead.x + Math.cos(angle) * near,
          y: ahead.y + Math.sin(angle) * near,
          width: size * (1 + speed),
          height: size * 0.62,
          angle,
          tint,
          alpha: seen * 0.8,
          add: 1,
        });
      }
      // The moon is a light far ahead that suddenly is everywhere.
      if (!plan) return;
      const { leap, burst } = plan;
      const close = span(time, leap, burst - leap);
      const size = mix(260, 760, close) + 4200 * close ** 14;
      for (const [wide, alpha] of [
        [1, 0.62],
        [0.4, 0.5],
      ] as const)
        painter.draw(shapes.glow, {
          ...ahead,
          width: size * wide,
          height: size * wide,
          tint: [1.3, 1.02, 0.56],
          alpha: alpha * decayed(time, burst),
          add: 1,
        });
    },
    /** The colour that the guitar leaves behind, the far end first. */
    trail(draw: (x: number, y: number, alpha: number) => void) {
      const speed = power();
      const veils = 9;
      if (speed > 0.02)
        for (let i = veils; i > 0; i--)
          draw(
            -heading.x * i * 15 * speed,
            -heading.y * i * 15 * speed,
            0.075 * (1 - (i - 1) / veils) * speed,
          );
    },
  };
}
