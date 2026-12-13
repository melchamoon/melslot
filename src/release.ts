import type { GameState } from "./engine/types.ts";
import { restoreSession } from "./engine/session-origin.ts";
import { defaultSetting } from "./engine/rules.ts";

// A legacy save may have a debug roll already on the reels. Keep the
// original stake (including a free replay), never pay the debug result,
// and let the next lever make a regular draw. Settled history is intact.
export function lockCabinet(s: GameState) {
  const roll = s.spin;
  // In saves from before the per-setting counters the only setting
  // recorded for an in-progress game is the cabinet's own selector.
  const settingAtDraw = roll?.setting ?? s.setting;
  s.setting = defaultSetting;
  if (!roll || (!roll.forced && settingAtDraw === defaultSetting)) return;
  if (roll.forced && roll.sessionOrigin !== undefined)
    restoreSession(s, roll.sessionOrigin);
  if (roll.forced && s.forced > 0) s.forced--;
  s.spin = null;
  s.replay = roll.betCost === 0;
  s.bet = !s.replay;
}
