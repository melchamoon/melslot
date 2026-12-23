import type { GameState } from "../engine/types.ts";
import type { Art } from "./art.ts";
import type { Card } from "./closing.ts";
import type { Words } from "./faces.ts";
import type { Hud } from "./hud.ts";
import type { World } from "./world.ts";

/** One moment of a zone, as far as the player has seen it. */
export type View = {
  /** Medals that the stops have shown so far. */
  total: number;
  /** The colour that the lever has shown, 0 to 4. */
  heat: number;
  /** Stops made in this turn, 0 to 3. */
  stops: number;
  /** The zone looks over with this turn, whether it is or not. */
  over: boolean;
};
export interface Scene<V extends View = View> {
  /** Puts a settled moment on the stage without playing the way there. */
  rest(view: V): void;
  /** The first lever of a zone also opens it. */
  lever(view: V, first: boolean): void;
  stop(view: V, reel: number): void;
  step(dt: number): void;
  draw(): void;
  /** Words in front of the clouds and sparks, behind the medals. */
  drawCall?(): void;
}
/** A running zone in one saved game. */
export type Act<V extends View = View> = {
  /** The same object for as long as the zone runs. */
  run: object;
  /** The same object for as long as the turn lasts. */
  turn: object | null;
  view: V;
};
/** What a zone brings to the stage. */
export type Zone = {
  id: "mine" | "climb";
  words: Words;
  /** The stage opens with these. The others follow. */
  art: readonly Art[];
  later: readonly Art[];
  /** The game before the zone, in which its pictures can load. */
  coming: (s: GameState) => boolean;
  /** Anything else to fetch ahead of the first lever. */
  prepare?: () => void;
  read: (s: GameState, last?: Act) => Act | undefined;
  assemble: (world: World, hud: Hud) => { scene: Scene; card: Card };
};
