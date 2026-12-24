import type { Line } from "./play-lines.ts";

export interface CueShot {
  art: string;
  beat: "show" | "count" | "reply";
}

// Work from the words already on screen. No wager, role, destination or
// hidden counter is available here.
export function shotFor(
  { speaker, park, art }: Pick<Line, "speaker" | "park" | "art">,
  stops: number,
): CueShot | undefined {
  if (stops < 0) return undefined;
  if (park)
    return speaker === "MN" && park === "special" && stops
      ? { art: "park", beat: stops === 1 ? "count" : "reply" }
      : undefined;
  return art ? { art, beat: "show" } : undefined;
}

// Moments shared by several stages keep their own framing. The pictures of a
// single conversation are named after it.
const moments = [
  "listen",
  "glance",
  "hands",
  "stick",
  "count",
  "park",
  "vow-drum",
  "vow-guitar",
  "vow-duo",
  "omen-phone",
  "omen-call",
  "omen-tap",
  "omen-map",
  "omen-curtain",
];
// The wings of the stage, drawn for the songs, already have a file.
const stageWing = "cut-duo";
export const isMoment = (art: string) =>
  art === stageWing || moments.includes(art);
export const shotFile = (art: string) =>
  "assets/" +
  (art === stageWing ? "" : isMoment(art) ? "cue-" : "talk-") +
  art +
  ".jpg";
