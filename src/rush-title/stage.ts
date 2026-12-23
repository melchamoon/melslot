import type { Matrix, Placement, Vec3 } from "./math.ts";

/** One slab of metal, cut along the outline of a letter. Lengths are in em. */
export type Layer = {
  /** Growth of the outline, front, back and bevel. */
  slab: readonly [number, number, number, number];
  /** 0 is a round bevel and 1 a flat cut. */
  chamfer: number;
  /** Five colors from the darkest reflection to the brightest. */
  ramp: Float32Array;
  /** Reflections, painted gradient, highlights and bright edge. */
  polish: readonly [number, number, number, number];
  /** How far the face leans outwards at its rim. */
  dome: readonly [number, number];
  /** Share of rainbow foil over the ramp. */
  rainbow: number;
};
/** The face, then the plates behind it. */
export type Metal = readonly Layer[];

/** A letter set in its place. Positions are in LCD units, sixteen across. */
export type Letter = {
  character: string;
  x: number;
  y: number;
  em: number;
};
export type Setting = {
  x?: number;
  y: number;
  /** Space between letters in em. */
  gap?: number;
} & ({ em: number } | { width: number });

/** Movement away from the letter's place. Heat makes the metal glow. */
export type Pose = Pick<Placement, "x" | "y" | "z" | "swing" | "roll"> & {
  scale?: number;
  alpha?: number;
  heat?: number;
  white?: number;
};
/** How a letter moves. A letter without a pose is not there yet. */
export type Motion = (letter: Letter, i: number) => Pose | undefined;
export type Arrangement = {
  motion?: Motion;
  /** Moves the whole line. */
  group?: Matrix;
  skew?: number;
  alpha?: number;
};
export type Sweep = { x: number; width: number; strength: number };
export type Finish = Arrangement & {
  heat?: number;
  white?: number;
  light?: number;
  hue?: number;
  sweep?: Sweep;
};
export type Aura = Arrangement & {
  color: string;
  /** Growth of the outline and softness, in em. */
  spread: readonly [number, number];
};

export type SpriteKind = "dot" | "star" | "streak" | "paper";
export type Sprite = {
  kind: SpriteKind;
  x: number;
  y: number;
  z: number;
  size: number;
  color: Vec3;
  alpha: number;
  roll?: number;
  wide?: number;
  high?: number;
  /** Brightness and sheen of paper. */
  shade?: number;
  sheen?: number;
};

/** What a title can draw. Each call paints over the ones before it. */
export type Stage = {
  line: (text: string, setting: Setting) => Letter[];
  letters: (line: readonly Letter[], metal: Metal, look?: Finish) => void;
  halo: (line: readonly Letter[], look: Aura) => void;
  shadow: (line: readonly Letter[], look: Aura) => void;
  sprite: (sprite: Sprite) => void;
  glow: (
    x: number,
    y: number,
    radius: number,
    color: string | Vec3,
    alpha: number,
  ) => void;
  flash: (color: string, alpha: number) => void;
  ring: (
    at: { x?: number; y: number; radius: number; width: number },
    color: string,
    alpha: number,
  ) => void;
  /** A soft spotlight. The angle turns it from straight down. */
  beam: (
    at: { x: number; y: number; angle: number; spread: number },
    color: string,
    alpha: number,
  ) => void;
  curtain: (open: number, spotlight: { x: number; y: number }) => void;
  /** Streaks the whole frame towards the glass from one point. */
  rush: (y: number, amount: number) => void;
};

/** When it hits, how hard, and how fast it settles. */
export type Shake = readonly [at: number, amount: number, decay?: number];
export type Scene = {
  words: readonly string[];
  seconds: number;
  /** A moment with every letter in place, for a title that must not move. */
  pose: number;
  shakes: readonly Shake[];
  /** Sets the type once, and returns the painter of any moment. */
  compose: (stage: Stage) => (t: number) => void;
};
