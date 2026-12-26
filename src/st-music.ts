import type { GameState } from "./engine/types.ts";

// The seven-second ST sample has a quiet tail. Hand off once that tail
// reaches -42 dBFS RMS over 50 ms, measured after the cue's own gain.
export const stMusicDelay = 5250;

export function stOpening(resume: (s: GameState) => void) {
  let owner: GameState | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    owner = undefined;
  }

  function begin(game: GameState) {
    cancel();
    owner = game;
    // Consult the current game at the hand-off. Stops,
    // stories and menu changes must neither restart nor extend the timer.
    timer = setTimeout(() => {
      cancel();
      resume(game);
    }, stMusicDelay);
  }

  function waiting(s: GameState, audible: boolean) {
    if (!owner) return false;
    if (
      audible &&
      owner === s &&
      !s.parody &&
      (owner.scene ?? owner).mode === "rush"
    )
      return true;
    cancel();
    return false;
  }

  return { begin, cancel, waiting };
}
