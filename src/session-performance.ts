import { prepareFocusLines } from "./focus-lines.ts";
import { playingResult } from "./verdict-still.ts";
import { $ } from "./dom.ts";
import { instrumentFrame } from "./session-instruments.ts";
import type { GameState } from "./engine/types.ts";
const screen = document.createElement("div");
screen.className = "performance";
const lines = document.createElement("i");
lines.className = "focus-lines";
let last: GameState | undefined;
let frame = "";

export function showPerformance(
  s: GameState,
  view: GameState,
  aligning: boolean,
) {
  const live = last === s && !screen.closest("main[data-calm]");
  last = s;
  if (
    aligning &&
    s.spin?.verdict?.won &&
    s.spin.verdict.session &&
    screen.isConnected
  ) {
    screen.dataset.beat = "reveal";

    return;
  }
  const run = s.run;
  if (
    !run ||
    (view.mode !== "cz" && view.mode !== "extra") ||
    (playingResult(s) && !aligning)
  ) {
    if (!screen.isConnected) return;
    screen.remove();
    screen.replaceChildren();

    frame = "";
    return;
  }
  const entering = !screen.isConnected;
  if (entering) $("stage").before(screen);
  const kind = view.mode === "extra" ? "extra" : view.high ? "high" : "cz";
  if (entering || kind !== screen.dataset.kind) {
    screen.dataset.kind = kind;
    screen.replaceChildren(lines);
    frame = "";
  }
  const step = view.spin?.stopped.length ?? 3;
  const { part } = run;
  const previous = Number(screen.dataset.part);
  const judging =
    live &&
    !entering &&
    step === 0 &&
    screen.dataset.beat === "3" &&
    !s.spin?.sessionOrigin;
  const result = step === 3;
  const key = [s.games, part, step, kind].join("/");
  if (key === frame) return;
  frame = key;

  screen.dataset.part = String(part);
  screen.dataset.beat = String(step);
  if (result) prepareFocusLines();
  instrumentFrame(
    screen,
    kind,
    part,
    step,
    live,
    judging ? previous : undefined,
  );
}
