import { $, element } from "./dom.ts";
import {
  challenges,
  hintColors,
  hints,
  inPractice,
} from "./engine/practice.ts";
import type { Cue, GameState } from "./engine/types.ts";

const phrases = {
  drum: ["ビート", "フィル", "シンバル"],
  guitar: ["リフ", "ソロ", "ワイリング"],
  duo: ["ドラム", "ギター", "ユニゾン"],
};
const rail = $("practiceRail");
const lamps = Array.from({ length: 8 }, () => {
  const lamp = document.createElement("span");
  lamp.setAttribute("role", "listitem");
  rail.append(lamp);
  return lamp;
});
const result = $("practiceResult");
const sub = element("span", result);
const title = element("b", result);
const steps = $("songSteps");

export function practiceStage(c: Cue) {
  if (inPractice(c))
    return c.course?.target === 16 ? "前兆　ギター練習" : "前兆　ドラム練習";
  const [song, , stars] = challenges[c.track];
  return "♪ " + song + "　" + "★".repeat(stars) + "☆".repeat(3 - stars);
}
export function practiceCount(c: Cue, running: boolean) {
  if (!c.course || !inPractice(c)) return "残り " + c.left + " G";
  const { target } = c.course;
  return target - c.left + Number(running) + " / " + target + " G";
}

function lightRail(c: Cue, running: boolean) {
  const stage = c.course;
  rail.hidden = !stage;
  if (!stage) return;
  // Show the complete 1–8 record during the transition. The next lever
  // changes all eight positions together and starts at number 9.
  const back = !running && !stage.marks.length && stage.continued;
  const marks = (back && stage.previous) || stage.marks;
  const offset = back ? 0 : stage.target - 8;
  for (const [i, lamp] of lamps.entries()) {
    const n = i + offset + 1;
    const mark = marks[i];
    const color = hintColors[mark] ?? "";
    const active = running && i === marks.length;
    const name = hints[mark] === "" ? "予告なし" : hints[mark];
    lamp.textContent = String(n);
    lamp.dataset.color = color;
    lamp.classList.toggle("playing", active);
    lamp.setAttribute(
      "aria-label",
      n + "G　" + (name ?? (active ? "練習中" : "未消化")),
    );
  }
}
function review(c: Cue) {
  const stage = c.course!;
  const mark = stage.marks.at(-1);
  if (mark)
    return [
      hintColors[mark],
      hints[mark],
      ["", "SKILL UP", "FULL COMBO", "EXCELLENT"][mark],
    ];
  if (stage.marks.length) return undefined;
  if (stage.continued === "retry")
    return ["retry", "もう一曲！", "1曲目  未クリア"];
  if (stage.continued === "skip") return ["skip", "練習続行！", "8G 通過"];
  return ["entry", "練習開始！", "DRUM"];
}
export function displayPractice(cabinet: HTMLElement, s: GameState) {
  const c = s.mode === "normal" && s.cue;
  const training = c && inPractice(c);
  const badge = training && !s.spin && review(c);
  result.hidden = !badge;
  steps.hidden = !c || !!training;
  rail.hidden = !c;
  cabinet.dataset.practice = training
    ? String(c.course?.target)
    : c
      ? "song"
      : "";
  if (!c) return;
  lightRail(c, !!s.spin);
  if (badge) {
    result.dataset.color = badge[0];
    title.textContent = badge[1];
    sub.textContent = badge[2];
  }
  if (!training) {
    const turn = 3 - c.left;
    const labels = phrases[c.track];
    steps.setAttribute("aria-label", "楽曲チャレンジ　" + (turn + 1) + "G目");
    for (const [i, node] of [...steps.children].entries()) {
      node.textContent = labels[i];
      node.classList.toggle("done", i < turn);
      node.classList.toggle("active", i === turn);
    }
  }
}
