import { element } from "./dom.ts";
import type { GameState, Spin } from "./engine/types.ts";
import { inPractice } from "./engine/practice.ts";
import "./styles/failure.css";

const screen = element(".lcd");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const captions = {
  song: ["TRACK RESULT", "チャレンジ失敗", "最後のフレーズ、難しかったね。"],
  cz: ["SESSION RESULT", "セッション失敗", "最後の一音、ずれちゃったね。"],
  high: ["SESSION RESULT", "超セッション失敗", "あと少し、息が合えば…"],
  extra: [
    "祭りのあと",
    "和楽器セッション失敗",
    "太鼓の音、遠くなっちゃったね。",
  ],
  hold: ["HOLD RESULT", "HOLD失敗", "ロングノーツが切れちゃった。"],
} as const;
let visible: { spin: Spin; layer: HTMLElement } | undefined;
let fading: HTMLElement | undefined;
function clearFailure(s: GameState) {
  if (!visible) return;
  const { layer, spin } = visible;
  visible = undefined;
  if (
    s.spin !== spin ||
    spin.stopped.length !== 1 ||
    screen.closest("[data-calm]") ||
    reduced.matches
  ) {
    layer.remove();
    return;
  }
  layer.removeAttribute("id");
  layer.setAttribute("aria-hidden", "true");
  fading = layer;
  const fade = layer.animate(
    [{ opacity: getComputedStyle(layer).opacity }, { opacity: 0 }],
    { duration: 110, easing: "ease-out" },
  );
  const finish = () => {
    layer.remove();
    if (fading === layer) fading = undefined;
  };
  fade.onfinish = fade.oncancel = finish;
}

// A negative result belongs to the spin *after* the teaser. The first real
// stop dismisses it. A menu repaint or a restored turn must not resample it.
export function showFailure(s: GameState) {
  const spin = s.spin;
  const verdict = spin?.verdict;
  if (
    !spin ||
    !verdict ||
    verdict.won ||
    verdict.continued ||
    spin.stopped.length ||
    (verdict.kind === "song" &&
      s.cue &&
      inPractice(s.cue) &&
      s.cue.course?.continued === "retry")
  ) {
    if (spin?.stopped.length !== 1) fading?.remove();
    return clearFailure(s);
  }
  if (visible?.spin === spin) return;
  clearFailure(s);
  fading?.remove();
  const layer = document.createElement("div");
  layer.className = "failure-card";
  layer.id = "failure";
  layer.setAttribute("role", "status");
  layer.dataset.kind = verdict.kind;
  const [label, title, line] = captions[verdict.kind];
  const run = s.lives[0];
  const afterLive =
    (verdict.kind === "extra" || verdict.kind === "hold") &&
    run?.end === s.games;
  const next = afterLive || s.mode === "normal" ? "通常ステージへ" : "RUSH継続";
  const detail = afterLive
    ? "RUSH終了　払出 " + run.paid.toLocaleString("ja-JP") + " 枚"
    : verdict.kind === "song" && s.stamps === 0
      ? "スタンプ開始！"
      : line;
  for (const [tag, text] of [
    ["span", label],
    ["b", title],
    ["strong", next],
    ["small", detail],
  ]) {
    const part = document.createElement(tag);
    part.textContent = text;
    layer.append(part);
  }
  screen.append(layer);
  visible = { spin, layer };
}
