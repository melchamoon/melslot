import { $ } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { aimSymbol } from "./engine/reels.ts";
import { symbolNames, symbolSource } from "./symbols.ts";

// The lever owns this cue. Stopping the left reel ends a BAR instruction.
// Neither a pair of sevens nor a first-stop comparison can create one.
export function showAim(s: GameState) {
  const panel = $("aim");
  const spin = s.spin;
  const id = spin ? aimSymbol(spin.role, 0) : null;
  if (!spin || id === null || (id === 5 && spin.stopped.includes(0))) {
    panel.hidden = true;
    return false;
  }
  if (panel.hidden || panel.dataset.aim !== String(id)) {
    panel.dataset.aim = String(id);
    $("target").src = symbolSource(id);
    $("target").alt = symbolNames[id];
    $("guideLine").textContent =
      id === 5 ? "左リール中段を狙え！" : "右下がりに狙え！";
    panel.hidden = false;
  }
  return true;
}
