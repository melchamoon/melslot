import { strike } from "./sky/sound.ts";

// The rhythm that the two can no longer hold back. One chord swells under
// every press, and it grows with each game.
const swells = ["beatOne", "beatTwo", "beatThree"] as const;

export const strikeBeat = (turn: number, stops: number) =>
  void strike(stops ? swells[turn - 1] : "beatLever");
