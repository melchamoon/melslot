import { white, type Painter, type Rgb, type Sprite } from "./gl.ts";
import { clamp } from "./motion.ts";

export type Grain = {
  sprite: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Downward pull in stage units per second squared. */
  fall: number;
  /** Share of the speed lost in one second, 0..1. */
  drag: number;
  life: number;
  age: number;
  from: number;
  to: number;
  /** Length to width. Sparks lean along their own path. */
  stretch: number;
  angle: number;
  spin: number;
  flutter: number;
  tint: Rgb;
  alpha: number;
  add: number;
  /** Shares of the life spent appearing and vanishing. */
  rise: number;
  fade: number;
  follow: boolean;
  /** Flickers this many times a second towards the end. */
  twinkle: number;
};
export type Seed = Partial<Grain> & Pick<Grain, "sprite" | "x" | "y">;

export function createGrains(limit = 1400) {
  let live: Grain[] = [];
  return {
    get count() {
      return live.length;
    },
    clear() {
      live = [];
    },
    add(seed: Seed) {
      if (live.length >= limit) live.shift();
      const grain: Grain = {
        vx: 0,
        vy: 0,
        fall: 0,
        drag: 0,
        life: 1,
        age: 0,
        from: 16,
        to: seed.from ?? 16,
        stretch: 1,
        angle: 0,
        spin: 0,
        flutter: 0,
        tint: white,
        alpha: 1,
        add: 1,
        rise: 0,
        fade: 0.5,
        follow: false,
        twinkle: 0,
        ...seed,
      };
      live.push(grain);
      return grain;
    },
    step(dt: number) {
      for (const g of live) {
        g.age += dt;
        if (g.age < 0) continue;
        const keep = (1 - g.drag) ** dt;
        g.vx *= keep;
        g.vy = g.vy * keep + g.fall * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.angle += g.spin * dt;
      }
      live = live.filter((g) => g.age < g.life);
    },
    draw(painter: Painter) {
      for (const g of live) {
        if (g.age < 0) continue;
        const share = g.age / g.life;
        const alpha =
          g.alpha *
          (g.rise ? clamp(share / g.rise) : 1) *
          (g.fade ? clamp((1 - share) / g.fade) : 1);
        const size = g.from + (g.to - g.from) * share;
        const flicker =
          g.twinkle && share > 0.4
            ? 0.45 + 0.55 * Math.sin(g.age * g.twinkle * 6.28 + g.spin * 9)
            : 1;
        // A flat scrap turns over by squeezing its width, never by mirroring.
        const turn = g.flutter
          ? 0.25 + 0.75 * Math.abs(Math.cos(g.age * g.flutter))
          : 1;
        painter.draw(g.sprite, {
          x: g.x,
          y: g.y,
          width: size * g.stretch * turn,
          height: size,
          angle: g.follow ? Math.atan2(g.vy, g.vx) : g.angle,
          alpha: alpha * Math.max(0, flicker),
          add: g.add,
          tint: g.tint,
        });
      }
    },
  };
}
export type Grains = ReturnType<typeof createGrains>;
