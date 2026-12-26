import type { GameState } from "../engine/types.ts";
import { isBonusNotice } from "../engine/verdict.ts";

export const stopOptions = {
  bonus: "ボーナス当選",
  premium: "プレミア演出",
  session: "セッション突入",
  rush: "RUSH突入",
  // Keep the saved key for players who selected the original stage.
  drive: "上乗せステージ突入",
} as const;
export type AutoStop = keyof typeof stopOptions;
export const isAutoStop = (id: unknown): id is AutoStop =>
  typeof id === "string" && Object.hasOwn(stopOptions, id);

// A verdict from the previous game becomes public on this lever. Do not
// stop on an internal win or on a cherry waiting for its parody to start.
export function pauseOnLever(s: GameState) {
  const stops = s.skills?.autoStops;
  if (!stops?.length) return false;
  const win = s.spin?.verdict;
  // A rare picture on a bonus card still follows the bonus setting.
  if (stops.includes("premium") && s.parody?.turn === 1) return true;
  if (!win?.won) return false;
  if (stops.includes("bonus") && isBonusNotice(win)) return true;
  if (stops.includes("session") && win.clip === "session") return true;
  // A direct hit opens a live with a bonus card instead of a RUSH card.
  // An additional bonus in the same live must not trigger this stop.
  return (
    stops.includes("rush") &&
    (win.clip === "live" ||
      !!win.session ||
      ((win.kind === "judge" || win.kind === "legend") &&
        s.live?.game === s.games))
  );
}

// Stop on the decision lever, before the first STAR MINE or DUAL DRIVE spin.
export function pauseOnJudge(s: GameState) {
  return (
    !!s.skills?.autoStops?.includes("drive") &&
    (s.mode === "legend" || s.judge?.kind === "blue")
  );
}
