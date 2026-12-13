import { $, element } from "./dom.ts";
import {
  challenges,
  hintColors,
  hints,
  inPractice,
  practiceChange,
  practiceDisplay,
  practiceTotal,
  songEnded,
} from "./engine/practice.ts";
import type { Cue, GameState, Hint } from "./engine/types.ts";

const phrases = {
  drum: ["ビート", "フィル", "シンバル"],
  guitar: ["リフ", "ソロ", "ワイリング"],
  duo: ["ドラム", "ギター", "ユニゾン"],
};
function row(id: string) {
  const root = $(id);
  const lamps = Array.from({ length: 8 }, () => {
    const lamp = document.createElement("span");
    lamp.setAttribute("role", "listitem");
    root.append(lamp);
    return lamp;
  });
  return { root, lamps };
}
const board = $("practiceBoard");
const previous = row("practicePrevious");
const rail = row("practiceRail");
const total = $("practiceTotal");
const totalCount = element("b", total);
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
export function practiceCount(c: Cue, running: boolean, s?: GameState) {
  if (s && songEnded(s)) return "3 / 3 G";
  if (!c.course || !inPractice(c)) return "残り " + c.left + " G";
  const { target } = c.course;
  const next = running && (!s || !practiceChange(s));
  return target - c.left + Number(next) + " / " + target + " G";
}

function lightRow(
  { lamps, root }: ReturnType<typeof row>,
  marks: Hint[],
  offset: 0 | 8,
  running: boolean,
) {
  root.setAttribute("aria-label", offset ? "練習 9〜16G" : "練習 1〜8G");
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
function lightRail(stage: Cue["course"], running: boolean) {
  board.hidden = !stage;
  if (!stage) return;
  const first = stage.previous;
  board.classList.toggle("double", !!first);
  previous.root.hidden = total.hidden = !first;
  lightRow(rail, stage.marks, first ? 8 : 0, running);
  if (!first) return;
  lightRow(previous, first, 0, false);
  const { count, peak } = practiceTotal(stage.marks, first);
  totalCount.textContent = count + "回";
  total.dataset.color = hintColors[peak];
  total.setAttribute(
    "aria-label",
    "チャンスアップ合計" + count + "回" + (peak ? "　最高 " + hints[peak] : ""),
  );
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
  if (stage.continued === "retry") return ["retry", "練習継続！", "GUITAR"];
  if (stage.continued === "skip") return ["skip", "練習続行！", "8G 通過"];
  return ["entry", "練習開始！", "DRUM"];
}
function notice(s: GameState, c: Cue) {
  if (!$("suspense").hidden) return undefined;
  if (songEnded(s))
    return [
      "failed",
      "チャレンジ失敗",
      c.card && s.stamps === 0 ? "スタンプ開始！" : "演奏終了",
    ];
  if (!inPractice(c)) return undefined;
  if (!s.spin || practiceChange(s)) return review(c);
  // The opening badge now belongs to the first lever. The 8G pass
  // already showed its message on that checkpoint, not on the 9G lever.
  if (
    !s.spin.stopped.length &&
    !c.course?.marks.length &&
    c.course?.continued !== "skip"
  )
    return review(c);
  return undefined;
}
export function displayPractice(cabinet: HTMLElement, s: GameState) {
  const c = practiceDisplay(s);
  const training = c && inPractice(c);
  const badge = c && notice(s, c);
  result.hidden = !badge;
  steps.hidden = !c || !!training || !$("suspense").hidden;
  lightRail(c?.course, !!s.spin && !practiceChange(s));
  cabinet.dataset.practice = training
    ? String(c.course?.target)
    : c
      ? "song"
      : "";
  if (!c) return;
  if (badge) {
    result.dataset.color = badge[0];
    title.textContent = badge[1];
    sub.textContent = badge[2];
  }
  if (!steps.hidden) {
    const turn = songEnded(s) ? 3 : 3 - c.left;
    const labels = phrases[c.track];
    steps.setAttribute(
      "aria-label",
      turn === 3
        ? "楽曲チャレンジ終了"
        : "楽曲チャレンジ　" + (turn + 1) + "G目",
    );
    for (const [i, node] of [...steps.children].entries()) {
      node.textContent = labels[i];
      node.classList.toggle("done", i < turn);
      node.classList.toggle("active", i === turn);
    }
  }
}
