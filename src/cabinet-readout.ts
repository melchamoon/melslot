import { $ } from "./dom.ts";
import { bonusCaption } from "./bonus-caption.ts";
import { bonusNames } from "./engine/bonus-names.ts";
import type { GameState } from "./engine/types.ts";
import { shownOmen } from "./engine/pledge.ts";
import { practiceDisplay } from "./engine/practice.ts";
import { practiceStage, practiceCount } from "./practice-scene.ts";
import { locations, screenPlace } from "./story.ts";

const count = $("count");
const countAmount = document.createElement("span");
const countDigits = document.createElement("span");
countAmount.className = "medal-digits";
countAmount.append(countDigits);
let left = 0;
let flying = 0;
function paintLeft() {
  const digits = String(Math.max(0, left - flying));
  if (countDigits.textContent !== digits)
    countDigits.dataset.digit = countDigits.textContent = digits;
}
/** Keeps medals out of the readout that are still on their way to it. */
export function holdMedals(medals: number) {
  flying = medals;
  paintLeft();
}

// Keep the type and payout out of the HUD until the sevens land.
// A restored seven is already settled and does not need another reveal.
export function cabinetReadout(
  view: GameState,
  s: GameState,
  turning: boolean,
) {
  const cue = practiceDisplay(view);
  $("stage").textContent = {
    normal: cue ? practiceStage(cue) : locations[screenPlace(view)],
    cz: view.high ? "超セッション" : "セッション",
    extra: "和楽器セッション",
    legend: "DUAL DRIVE",
    finale: "ENDING",
    rush:
      view.phase === "st"
        ? "アンコールRUSH"
        : (view.upper ? "超" : "") +
          (view.track === "drum" ? "ドラムRUSH" : "ギターRUSH"),
    bonus:
      view.bonusType === "opening"
        ? bonusNames.opening
        : view.bonusType === "legend"
          ? bonusNames.legend
          : view.bonusType
            ? {
                bonus: bonusNames.bonus,
                double: bonusCaption(
                  "double",
                  view.bonusNotice?.clip ??
                    view.bonusProgress?.clip ??
                    view.lastClip,
                ),
                blue: bonusNames.blue,
              }[view.bonusType]
            : "ボーナス",
  }[view.mode];
  // The upper RUSH lights both V floors and leads with a red 超.
  const stageText = $("stage").textContent ?? "";
  if (view.mode === "rush" && stageText.startsWith("超")) {
    const mark = document.createElement("span");
    mark.className = "stage-super";
    mark.textContent = "超";
    $("stage").replaceChildren(mark, stageText.slice(1));
  }
  const step = s.judge?.step;
  if (view.mode === "finale")
    count.textContent =
      "LAST " + Math.max(0, view.left - Number(!!view.spin)) + "G";
  else if (
    step === "live" ||
    step === "ready" ||
    (step === "seven" && turning)
  ) {
    $("stage").textContent = "LIVE JUDGE";
    count.textContent = "";
  } else if (
    s.bonusNotice?.kind === "judge" ||
    s.bonusNotice?.kind === "legend"
  ) {
    $("stage").textContent = "ボーナス";
    count.textContent = "";
  } else if ((step === "seven" && !s.left) || s.amount || s.amountResult) {
    // The payout stays unmentioned until its first lever. A zone that only
    // looks over must not differ from one that is.
    count.textContent = "枚数決定";
  } else if (view.mode === "bonus") {
    ({ left } = view);
    paintLeft();
    if (countAmount.parentNode !== count)
      count.replaceChildren("LAST ", countAmount);
  } else {
    count.textContent =
      view.mode === "normal"
        ? cue
          ? // A held scene keeps the cue from before its finished game. An
            // omen has left the practice, so nothing counts down any more.
            shownOmen(s)
            ? ""
            : practiceCount(cue, !!(view.spin || s.scene), view)
          : (s.scene?.readout
              ? view.since + 1
              : s.since + Number(!!view.spin)) + " G"
        : "残り " +
          Math.max(
            0,
            view.left - Number(view.mode === "legend" && !!view.spin),
          ) +
          " G";
  }
}
