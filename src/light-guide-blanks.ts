import { drawBurst } from "./light-guide-burst.ts";
import { reflection, whiteLines, type Brush } from "./light-guide-paint.ts";

/** The layers that no outcome changes, in the order the lever needs them. */
export const blanks = {
  "guide-mask": (ctx: Brush) => whiteLines(ctx, false),
  "guide-core": (ctx: Brush) => whiteLines(ctx, true),
  "guide-current": reflection,
  "guide-burst": (ctx: Brush) => drawBurst(ctx, true),
};
export type BlankName = keyof typeof blanks;
export const blankNames: readonly BlankName[] = [
  "guide-mask",
  "guide-core",
  "guide-current",
  "guide-burst",
];
export type Blank = {
  name: BlankName;
  pixels: Uint8ClampedArray<ArrayBuffer>;
};
