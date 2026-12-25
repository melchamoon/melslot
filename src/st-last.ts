import type { GameState } from "./engine/types.ts";
import { maps, type ConcertShot } from "./concert-map.ts";

type Phase = GameState["phase"];
export interface LastBeat {
  style: "close" | "pass";
  stage: "hush" | "gather" | "last";
  beat: "lift" | "pick" | "strike" | "rest";
  focus: number;
}

// The stopped picture (also after BET) belongs to the lever that produced
// it. A developing story hasn't spent that game yet.
export function gameOnStage(
  s: Pick<GameState, "spin" | "hold" | "rematch" | "left">,
) {
  return s.left + Number(!s.spin && !s.hold && !s.rematch);
}

// The light desk knows only the public segment, game and accepted stops.
// No result, role, order, ST lamp, guarantee or future story is passed in.
export function lastBeat(
  phase: Phase,
  remaining: number,
  stops: number,
): LastBeat | undefined {
  if (!phase || remaining < 1 || remaining > 3) return undefined;
  const beat = (["lift", "pick", "strike", "rest"] as const)[stops];
  if (!beat) return undefined;
  const stage = (["last", "gather", "hush"] as const)[remaining - 1];
  const focus = (3 - remaining) * 0.35 + Math.min(2, stops) * 0.15;
  return { style: phase === "main" ? "pass" : "close", stage, beat, focus };
}

// The last two strokes show the pick going out and coming back. Do not
// repeat the stroke if the same frame is redrawn, restored or uncovered.
export function reflection(last: LastBeat | undefined, next: LastBeat) {
  if (
    last?.stage !== "last" ||
    next.stage !== "last" ||
    last.style !== "close" ||
    next.style !== "close"
  )
    return undefined;
  if (last.beat === "lift" && next.beat === "pick") return "up";
  if (last.beat === "pick" && next.beat === "strike") return "down";
  return undefined;
}

// The actual brass rim or a fret under the player's hand, on each plate.
const centres: Record<ConcertShot, [number, number]> = {
  "stage-red": [136, 470],
  "stage-blue": [813, 397],
  "rush-drum": [172, 334],
  "rush-guitar": [675, 358],
  "rush-band": [574, 419],
  drum: [941, 382],
  guitar: [818, 429],
  duet: [577, 261],
};

export function instrument(shot: ConcertShot) {
  const [x, y] = centres[shot];
  const plate = maps[shot];
  if (shot === "duet") return { x, y, trace: "M497 288Q589 238 661 251" };
  return { x, y, trace: "frets" in plate ? plate.frets : plate.brass };
}

// Two lamp blades pivot at their real sources on the upper truss.
// In the connecting set the light comes from the footlights instead.
export function followSpots(shot: ConcertShot, cue: LastBeat) {
  const { x, y } = instrument(shot);
  return maps[shot].lamps.map(([lx, ly], i) => {
    const pass = cue.style === "pass";
    const originX = pass ? (i ? 1093 : 59) : lx;
    const originY = pass ? 648 : ly;
    const destination = pass ? (i ? 875 : 277) : x;
    const targetX =
      destination + ((i ? 1020 : 132) - destination) * (1 - cue.focus);
    const height = pass ? 450 : y - originY;
    const tilt = Math.atan2(targetX - originX, height);
    return { originX, originY, height, tilt };
  });
}
