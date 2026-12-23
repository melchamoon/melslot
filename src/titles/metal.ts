import { rgb } from "./math.ts";
import type { Layer, Metal } from "./stage.ts";

/** From the darkest reflection to the brightest. */
export type Colors = readonly [string, string, string, string, string];

export const gold: Colors = [
  "#3a0e02",
  "#9c400a",
  "#ee9114",
  "#ffca3a",
  "#fff6cf",
];
export const paleGold: Colors = [
  "#4a1804",
  "#b8600e",
  "#ffae24",
  "#ffe074",
  "#fffbe6",
];
const crimson: Colors = ["#1c0208", "#4a0614", "#860d22", "#c93345", "#ff9f9a"];
const royal: Colors = ["#020a34", "#0a1f78", "#183fc0", "#5a8cff", "#d8e6ff"];
export const navy: Colors = [
  "#020618",
  "#06123c",
  "#0d2468",
  "#2c55b0",
  "#9cc6ff",
];
export const ink: Colors = [
  "#03050d",
  "#070c1c",
  "#0f1830",
  "#2b3a66",
  "#8fa6e0",
];
export const silver: Colors = [
  "#1b2333",
  "#5a6880",
  "#a9b8cc",
  "#e6eef8",
  "#ffffff",
];
export const white: Colors = [
  "#dfe6f5",
  "#eef2fb",
  "#ffffff",
  "#ffffff",
  "#ffffff",
];

type Look = Partial<
  {
    /** Growth of the outline, front, back and bevel in em. */
    growth: number;
    front: number;
    back: number;
    bevel: number;
    /** Strength of the reflections, painted gradient, highlights and edge. */
    reflection: number;
    gradient: number;
    highlight: number;
    edge: number;
  } & Pick<Layer, "chamfer" | "dome" | "rainbow" | "glow">
>;
export const layer = (
  colors: Colors,
  {
    growth = 0,
    front = 0,
    back = -0.1,
    bevel = 0.02,
    reflection = 1,
    gradient = 0,
    highlight = 1.2,
    edge = 0,
    ...look
  }: Look,
): Layer => ({
  slab: [growth, front, back, bevel],
  ramp: new Float32Array(colors.flatMap(rgb)),
  polish: [reflection, gradient, highlight, edge],
  chamfer: 0,
  dome: [0.25, 0.3],
  rainbow: 0,
  glow: 0,
  ...look,
});
export const face = (colors: Colors, look?: Look) =>
  layer(colors, {
    front: 0.12,
    bevel: 0.045,
    chamfer: 0.75,
    gradient: 0.75,
    edge: 0.22,
    dome: [0.3, 0.35],
    ...look,
  });
/** The colored plate that sets the face off from its rim. */
export const plate = (colors: Colors, look?: Look) =>
  layer(colors, {
    growth: 0.05,
    back: -0.2,
    bevel: 0.012,
    reflection: 0.9,
    highlight: 0.7,
    ...look,
  });
export const rim = (colors: Colors, look?: Look) =>
  layer(colors, {
    growth: 0.088,
    front: -0.05,
    back: -0.36,
    bevel: 0.028,
    chamfer: 0.5,
    gradient: 0.15,
    ...look,
  });
/** A flat plate of paint, for lettering that is not all metal. */
export const paint = (colors: Colors, look: Look) =>
  layer(colors, { reflection: 0.5, highlight: 0.3, ...look });

/** Bright letters on a white and a dark border, like a sticker. */
export const sticker = (colors: Colors, dark: Colors, look?: Look): Metal => [
  face(colors, {
    bevel: 0.028,
    chamfer: 0.35,
    gradient: 0.7,
    highlight: 0.9,
    edge: 0.1,
    ...look,
  }),
  paint(white, { growth: 0.055, back: -0.12 }),
  paint(dark, {
    growth: 0.11,
    front: -0.07,
    back: -0.26,
    reflection: 0.8,
    highlight: 0.5,
  }),
];

export const goldOnCrimson: Metal = [face(gold), plate(crimson), rim(gold)];
export const goldOnRoyal: Metal = [
  face(gold),
  plate(royal, { growth: 0.052 }),
  rim(gold, { growth: 0.09 }),
];
export const rainbowFoil: Metal = [
  face(gold, { gradient: 0.85, highlight: 1.5, edge: 0.35, rainbow: 1 }),
  plate(crimson, { growth: 0.045 }),
  rim(paleGold, { growth: 0.09 }),
];
