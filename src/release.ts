import { beforeExtension } from "./engine/hold-story.ts";
import type { GameState } from "./engine/types.ts";
import { restoreSession } from "./engine/session-origin.ts";
import { defaultSetting } from "./engine/rules.ts";

// A local save may have a debug roll already on the reels. Keep the
// original stake (including a free replay), never pay the debug result,
// and let the next lever make a regular draw. Settled history is intact.
export function lockCabinet(s: GameState) {
  const roll = s.spin;
  s.setting = defaultSetting;
  if (!roll || (!roll.forced && roll.setting === defaultSetting)) return;
  if (roll.forced && roll.sessionOrigin !== undefined)
    restoreSession(s, roll.sessionOrigin);
  if (roll.forced && s.forced > 0) s.forced--;
  // Restore the paid round's entry, not its forced role or increments.
  // The next accepted lever uses the original stake, including a replay.
  if (s.judge?.step === "live") {
    s.judge.step = "win";
    s.bonusNotice = { won: true, kind: "judge", clip: "bonus" };
  } else if (s.judge?.step === "win" && roll.verdict?.kind === "judge") {
    s.verdict = roll.verdict;
    s.lastClip = "bonus";
    s.bonusNotice = null;
  }
  if (s.amount?.kind === "blue") {
    const a = s.amount;
    if ("games" in a) {
      a.gain = 0;
      if (roll.forced && !s.bonusProgress?.games) {
        a.games = 0;
        a.value = 0;
      }
    } else {
      if (!Array.isArray(a.hits) || a.step !== roll.stopped.length + 1)
        throw Error("invalid amount roll");
      const prior = s.bonusProgress;
      if (roll.forced && !(prior?.kind === "blue" && prior.games > 0))
        a.value = 0;
      else
        a.value -= a.hits.slice(0, a.step).reduce((sum, hit) => sum + hit, 0);
      a.hits = [0, 0, 0, 0];
      a.step = 0;
      a.done = false;
    }
  }
  if (s.hold) s.hold = beforeExtension(s.hold);
  s.spin = null;
  s.replay = roll.betCost === 0;
  s.bet = !s.replay;
}
