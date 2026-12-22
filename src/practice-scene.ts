import { $, element } from "./dom.ts";
import { challengeFrame } from "./challenge-scenes.ts";
import { stageChallenge } from "./challenge-view.ts";
import { showPracticeCamera } from "./practice-camera.ts";
import "./styles/practice-score.css";
import { symbolNames, symbolSource } from "./symbols.ts";
import {
  challenges,
  cheers,
  cheerSpeaker,
  hintColors,
  hintNames,
  inPractice,
  practiceChange,
  practiceCheckpoint,
  songEnded,
} from "./engine/practice.ts";
import type { Cue, GameState, Hint } from "./engine/types.ts";

const phrases = {
  drum: ["ビート", "フィル", "シンバル"],
  guitar: ["リフ", "ソロ", "ラストリフ"],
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
const result = $("practiceResult");
const sub = element("span", result);
// Color and instrument in words, for anyone who cannot see the plate.
const spoken = document.createElement("i");
spoken.className = "practice-spoken";
result.prepend(spoken);
const title = element("b", result);
const steps = $("songSteps");
const bloom = document.createElement("img");
bloom.src = symbolSource(7);
bloom.alt = symbolNames[7];

export function practiceStage(c: Cue) {
  if (inPractice(c))
    return c.course?.target === 16 ? "ギター練習" : "ドラム練習";
  const [song, , stars] = challenges[c.track];
  return "♪ " + song + "　" + "★".repeat(stars) + "☆".repeat(3 - stars);
}
export function practiceCount(c: Cue, running: boolean, s?: GameState) {
  if (s && songEnded(s)) return "3 / 3 G";
  if (!c.course || !inPractice(c)) return "残り " + c.left + " G";
  const { target } = c.course;
  if (s && practiceCheckpoint(s)) return target + " / " + target + " G";
  const next = running && (!s || !practiceChange(s));
  return target - c.left + Number(next) + " / " + target + " G";
}

// The checkpoint is a hint, independent of the settled lamp and the draw.
// Only the last lamp on the live row gets a marker. The older row stays blank.
function checkpoint(lamp: HTMLElement, secondHalf: boolean) {
  const marker = secondHalf ? "session" : "question";
  if (lamp.dataset.marker !== marker) {
    lamp.dataset.marker = marker;
    lamp.replaceChildren(secondHalf ? bloom : "？");
  }
  return secondHalf ? "　" + bloom.alt : "　？";
}

function lightRow(
  { lamps, root }: ReturnType<typeof row>,
  marks: Hint[],
  offset: 0 | 8,
  running: boolean,
) {
  root.setAttribute("aria-label", offset ? "練習 後半" : "練習 前半");
  for (const [i, lamp] of lamps.entries()) {
    const n = i + offset + 1;
    const mark = marks[i];
    const color = hintColors[mark] ?? "";
    const active = running && i === marks.length;
    const name =
      mark === undefined
        ? undefined
        : mark
          ? hintNames[mark] + "・" + cheers[offset ? "guitar" : "drum"][mark]
          : "予告なし";
    const marker =
      i === 7 && root === rail.root ? checkpoint(lamp, !!offset) : "";
    lamp.dataset.color = color;
    lamp.classList.toggle("playing", active);
    lamp.setAttribute(
      "aria-label",
      n + "番　" + (name ?? (active ? "練習中" : "未消化")) + marker,
    );
  }
}
function lightRail(stage: Cue["course"], running: boolean) {
  board.hidden = !stage;
  if (!stage) return;
  const first = stage.previous;
  board.classList.toggle("double", !!first);
  previous.root.hidden = !first;
  lightRow(rail, stage.marks, first ? 8 : 0, running);
  if (!first) return;
  lightRow(previous, first, 0, false);
}
function review(c: Cue) {
  const stage = c.course!;
  const mark = stage.marks.at(-1);
  const guitar = !!stage.previous;
  if (mark)
    return [
      hintColors[mark],
      cheers[guitar ? "guitar" : "drum"][mark],
      cheerSpeaker(guitar, mark),
      (guitar ? "ギター" : "ドラム") + "練習・" + hintNames[mark] + "　",
    ];
  if (stage.marks.length) return undefined;
  if (stage.continued === "retry") return ["retry", "もう一回！", "ギター練習"];
  if (stage.continued === "skip") return ["skip", "練習続行！", ""];
  return ["entry", "練習開始！", "ドラム練習"];
}
function notice(s: GameState, c: Cue) {
  if (s.resultNotice || !$("suspense").hidden) return undefined;
  // The next lever announces a new stamp card after the common failure.
  if (songEnded(s)) return ["failed", "もう一歩…", ""];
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
const spark = document.createElement("i");
spark.className = "practice-spark";
spark.setAttribute("aria-hidden", "true");
let watching = false;
function strike(c: Cue | null, stopped: boolean, calm: boolean) {
  const marks = c?.course?.marks;
  const mark = marks?.at(-1);
  if (!marks || !mark || calm) {
    result.removeAttribute("data-hit");
    spark.remove();
  } else if (watching && stopped) {
    result.setAttribute("data-hit", "");
    spark.dataset.color = hintColors[mark];
    spark.style.setProperty("--index", String(marks.length - 1));
    result.after(spark);
  }
  watching = !stopped;
}
export function displayPractice(
  cabinet: HTMLElement,
  s: GameState,
  c: Cue | null,
) {
  const training = c && inPractice(c);
  const atEnd = practiceCheckpoint(s);
  const badge = c && !atEnd && notice(s, c);
  // Reveal only a settled hint. Restoring an existing badge shows its
  // finished pose, without striking the lamp again on BET or menu close.
  const calm = cabinet.hasAttribute("data-calm");
  strike(badge && training ? c : null, !s.spin, calm);
  const lesson = training && !atEnd && !practiceChange(s) && (s.spin || badge);
  showPracticeCamera(
    s,
    s.spin?.stopped.length,
    lesson ? c.course : undefined,
    calm,
  );
  result.hidden = !badge;
  stageChallenge(
    challengeFrame(c, s.spin?.stopped.length, songEnded(s)),
    calm,
    !!training,
  );
  steps.hidden = !c || !!training || !$("suspense").hidden;
  const stage = c?.course;
  lightRail(
    atEnd && stage ? { ...stage, marks: [...stage.marks, 0] } : stage,
    !!s.spin && !practiceChange(s),
  );
  if (!c) return;
  if (badge) {
    result.dataset.color = badge[0];
    title.textContent = badge[1];
    sub.hidden = !badge[2];
    sub.textContent = badge[2];
    spoken.textContent = badge[3] ?? "";
  }
  if (!steps.hidden) {
    const turn = songEnded(s) ? 3 : 3 - c.left;
    const labels = phrases[c.track];
    steps.setAttribute(
      "aria-label",
      turn === 3 ? "楽曲チャレンジ終了" : "楽曲チャレンジ　" + labels[turn],
    );
    for (const [i, node] of [...steps.children].entries()) {
      node.textContent = labels[i];
      node.classList.toggle("done", i < turn);
      node.classList.toggle("active", i === turn);
    }
  }
}
