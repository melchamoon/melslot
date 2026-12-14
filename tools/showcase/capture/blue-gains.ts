import assert from "node:assert/strict";
import { blueGainCue, blueTotal } from "../../../src/engine/signal.ts";
import type { GameState } from "../../../src/engine/types.ts";
import type { Controls, Evidence } from "./plan.ts";

// Advance from saved totals only after a real lever or stop. The final
// increment moves to amountResult and the next lever clears it silently.
export function blueGains(
  start: GameState,
  effects: Controls["effects"],
  evidence: Evidence[],
) {
  let previous = blueTotal(start);
  return (s: GameState, step: number, time: number) => {
    const key = blueGainCue(s, previous);
    const value = blueTotal(s);
    const added = value - previous;
    previous = value;
    if (!key) return;
    if (s.amount) {
      assert.equal(s.amount.step, step);
      assert.equal(s.amount.hits[step - 1], added);
    } else {
      assert.equal(step, 4);
      assert.equal(s.amountResult?.last, added);
    }
    effects.push({ key, time, trigger: "blue-add" });
    evidence.push({ kind: "blue-add", time, step, added, value });
  };
}

// Run in the silent browser. Intermediate flights can arrive too, so
// listen to the final counter only, never a clone in a scene transition.
export function observeBlueCredit() {
  const marks: Evidence[] = [];
  const medals = document.querySelector<HTMLElement>(
    "#judgeView .judge-medals",
  )!;
  const observer = new MutationObserver(() => {
    if (
      !medals.matches(
        '#judgeView[data-step="result"][data-kind="blue"]:not([hidden]) .judge-medals[data-credited]',
      )
    )
      return;
    const time = (performance.timeOrigin + performance.now()) / 1000;
    const value = Number(
      medals.querySelector(".judge-value")!.textContent?.replaceAll(",", ""),
    );
    marks.push({ kind: "blue-total", time, value });
  });
  observer.observe(medals, {
    attributes: true,
    attributeFilter: ["data-credited"],
  });
  return () => {
    observer.disconnect();
    return marks;
  };
}
