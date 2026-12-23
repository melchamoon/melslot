import type { SkyAmount, SkyTurn } from "../engine/sky.ts";

/** One moment of the booked game, as far as the player has seen it. */
export type View = {
  a: Readonly<SkyAmount>;
  turn: Readonly<SkyTurn>;
  /** Stops made in this turn, 0 to 3. */
  stops: number;
};
export type Scene = {
  /** Puts a settled moment on the stage without playing the way there. */
  rest: (view: View) => void;
  lever: (view: View) => void;
  stop: (view: View, reel: number) => void;
  step: (dt: number) => void;
  draw: () => void;
};
