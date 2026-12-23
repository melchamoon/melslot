// Clouds hung in depth. Flying forward streams them past the lens.
import { stageHeight, stageWidth, type Painter, type Sprite } from "./gl.ts";
import { clamp, random, smooth } from "./motion.ts";

type Cloud = {
  x: number;
  y: number;
  z: number;
  kind: number;
  size: number;
  lift: number;
};
export type FlightLook = {
  y: number;
  alpha: number;
  /** Clouds closer than this are left out. */
  near: number;
};

const closest = 0.16;
const farthest = 6;
const breadth = 7.2;
const tall = 4.6;

export function createFlight(count = 34) {
  const clouds: Cloud[] = Array.from({ length: count }, (_, i) => ({
    x: random(-breadth, breadth),
    y: random(-tall, tall),
    z: closest + ((i + Math.random()) / count) * (farthest - closest),
    kind: i,
    size: random(0.8, 1.7),
    lift: random(-0.2, 0.2),
  }));
  const wrap = (value: number, limit: number) =>
    value > limit
      ? value - limit * 2
      : value < -limit
        ? value + limit * 2
        : value;
  return {
    step(dt: number, forward: number, right = 0, up = 0) {
      for (const cloud of clouds) {
        cloud.z -= forward * dt;
        cloud.x = wrap(cloud.x - right * dt, breadth);
        cloud.y = wrap(cloud.y + up * dt, tall);
        if (cloud.z < closest) {
          cloud.z += farthest - closest;
          cloud.x = random(-breadth, breadth);
          cloud.y = random(-tall, tall);
        } else if (cloud.z > farthest) cloud.z -= farthest - closest;
      }
      clouds.sort((a, b) => b.z - a.z);
    },
    draw(painter: Painter, sprites: readonly Sprite[], look: FlightLook) {
      if (!sprites.length) return;
      for (const cloud of clouds) {
        const { z } = cloud;
        if (z < look.near) continue;
        const sprite = sprites[cloud.kind % sprites.length];
        const scale = 1 / z;
        const x = stageWidth / 2 + cloud.x * scale * 330;
        const y = look.y + (cloud.y + cloud.lift) * scale * 330;
        const width = cloud.size * scale * 620;
        const height = (width * sprite.height) / sprite.width;
        if (
          x + width / 2 < 0 ||
          x - width / 2 > stageWidth ||
          y + height / 2 < 0 ||
          y - height / 2 > stageHeight
        )
          continue;
        const arrive = smooth(clamp((farthest - z) / 1.4));
        const leave = smooth(clamp((z - closest) / 0.42));
        painter.draw(sprite, {
          x,
          y,
          width,
          height,
          alpha: look.alpha * arrive * leave,
        });
      }
    },
  };
}
export type Flight = ReturnType<typeof createFlight>;
