import { mix, scatter, wander, type Vec3 } from "./math.ts";
import type { Stage } from "./stage.ts";

type Point = readonly [x: number, y: number];
/** A path that strays from the straight line, most of all in its middle. */
function jagged(from: Point, to: Point, seed: number, look: Path): Vec3[] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy) || 1;
  return Array.from({ length: look.steps + 1 }, (_, i) => {
    const along = i / look.steps;
    let [offset, frequency, amplitude] = [0, 0.272, 1];
    for (let octave = 0; octave < 4; octave++) {
      const at = i * frequency + seed * 13.7 + octave * 31;
      offset += wander(at) * amplitude;
      frequency *= 2.1;
      amplitude *= 0.56;
    }
    const taper = Math.sin(Math.PI * along) ** 0.6;
    const away = (offset * look.stray * taper) / length;
    return [
      from[0] + dx * along - dy * away,
      from[1] + dy * along + dx * away,
      0.3,
    ];
  });
}

type Path = {
  /** How far it strays, in LCD units. */
  stray: number;
  steps: number;
};
type Bolt = Path & {
  seed: number;
  width: number;
  color: Vec3;
  alpha: number;
  branches: number;
};
/** A bolt of lightning between two points. A new seed makes it flicker. */
export function bolt(stage: Stage, from: Point, to: Point, look: Bolt) {
  const { seed, width, color, alpha } = look;
  const trunk = jagged(from, to, seed, look);
  stage.ribbon(trunk, {
    kind: "haze",
    width: (along) => width * 4.5 * (1 - along * 0.3),
    color,
    alpha: alpha * 0.42,
  });
  stage.ribbon(trunk, {
    kind: "light",
    width: (along) => width * (1 - along * 0.35),
    color,
    alpha,
    core: 1.6,
  });
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  for (let i = 0; i < look.branches; i++) {
    const chance = (k: number) => scatter(seed, i, k);
    const [x, y] = trunk[Math.floor(mix(0.15, 0.8, chance(1)) * look.steps)];
    const angle = Math.atan2(dy, dx) + (chance(2) - 0.5) * 2.1;
    const length = Math.hypot(dx, dy) * mix(0.12, 0.3, chance(3));
    const tip: Point = [
      x + Math.cos(angle) * length,
      y + Math.sin(angle) * length,
    ];
    const branch = jagged([x, y], tip, seed + i * 3 + 50, {
      stray: look.stray * 0.4,
      steps: 9,
    });
    stage.ribbon(branch, {
      kind: "haze",
      width: (along) => width * 2.6 * (1 - along),
      color,
      alpha: alpha * 0.3,
    });
    stage.ribbon(branch, {
      kind: "light",
      width: (along) => width * 0.6 * (1 - along),
      color,
      alpha: alpha * 0.8,
      core: 1.4,
    });
  }
}
