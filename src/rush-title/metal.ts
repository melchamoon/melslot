import { rgb } from "./math.ts";
import type { Layer, Metal } from "./stage.ts";

const ramp = (...colors: [string, string, string, string, string]) =>
  new Float32Array(colors.flatMap(rgb));
const gold = ramp("#3a0e02", "#9c400a", "#ee9114", "#ffca3a", "#fff6cf");
const paleGold = ramp("#4a1804", "#b8600e", "#ffae24", "#ffe074", "#fffbe6");
const crimson = ramp("#1c0208", "#4a0614", "#860d22", "#c93345", "#ff9f9a");
const royal = ramp("#020a34", "#0a1f78", "#183fc0", "#5a8cff", "#d8e6ff");

const face: Layer = {
  slab: [0, 0.12, -0.1, 0.045],
  chamfer: 0.75,
  ramp: gold,
  polish: [1, 0.75, 1.2, 0.22],
  dome: [0.3, 0.35],
  rainbow: 0,
};
/** The colored plate that sets the face off from its rim. */
const plate = (color: Float32Array, growth: number): Layer => ({
  slab: [growth, 0, -0.2, 0.012],
  chamfer: 0,
  ramp: color,
  polish: [0.9, 0, 0.7, 0],
  dome: [0.25, 0.3],
  rainbow: 0,
});
const rim = (color: Float32Array, growth: number): Layer => ({
  slab: [growth, -0.05, -0.36, 0.028],
  chamfer: 0.5,
  ramp: color,
  polish: [1, 0.15, 1.2, 0],
  dome: [0.25, 0.3],
  rainbow: 0,
});

export const goldOnCrimson: Metal = [
  face,
  plate(crimson, 0.05),
  rim(gold, 0.088),
];
export const goldOnRoyal: Metal = [face, plate(royal, 0.052), rim(gold, 0.09)];
export const rainbowFoil: Metal = [
  { ...face, polish: [1, 0.85, 1.5, 0.35], rainbow: 1 },
  plate(crimson, 0.045),
  rim(paleGold, 0.09),
];
