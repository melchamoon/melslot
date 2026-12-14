import { enteringStory } from "./engine/hold-story.ts";
import { stories } from "./st-story.ts";
import { playingResult, useVerdictStill } from "./verdict-still.ts";
import { element } from "./dom.ts";
import type { GameState, Verdict } from "./engine/types.ts";
import "./styles/failure.css";

const screen = element(".lcd");
const captions = {
  song: ["TRACK RESULT", "チャレンジ失敗", "あのフレーズ、もう一度やろう。"],
  cz: ["SESSION RESULT", "セッション失敗", "次は、一緒に息を吸ってから！"],
  high: ["SESSION RESULT", "超セッション失敗", "あと少し。次こそ決めよう！"],
  extra: ["祭りのあと", "和楽器セッション失敗", "次は太鼓の音を合図にしよう。"],
  hold: ["演奏結果", "チャレンジ失敗", "次の一音で合わせよう！"],
} as const;
let visible: { verdict: Verdict; layer: HTMLElement } | undefined;

// The trigger spin of a second ST challenge can also be the result of
// the previous one. The new gold seal must not replace the old illustration.
function showNextV(s: GameState, layer: HTMLElement) {
  if (
    !layer.dataset.story ||
    !s.hold?.guaranteed ||
    enteringStory(s) !== "unison"
  )
    return;
  if (layer.querySelector(".next-v")) return;
  const seal = document.createElement("div");
  seal.className = "next-v";
  seal.innerHTML = "次回 <em>V</em>確定";
  layer.append(seal);
}

// Hold a single card (including its own script) through all three stops.
// A refresh with a partly played game restores the same settled loss.
export function showFailure(s: GameState, fresh = false, held = false) {
  // A lever freeze keeps the result hidden until the reels are released.
  const verdict = held ? null : playingResult(s);
  if (visible && visible.verdict === verdict) {
    showNextV(s, visible.layer);
    return;
  }
  visible?.layer.remove();
  visible = undefined;
  if (!verdict || verdict.won) return;
  const layer = document.createElement("div");
  layer.className = "failure-card";
  layer.id = "failure";
  layer.setAttribute("role", "status");
  layer.dataset.kind = verdict.kind;
  layer.toggleAttribute("data-continued", !!verdict.continued);
  layer.toggleAttribute("data-restored", !fresh);
  useVerdictStill(layer, verdict);
  const [label, title, line] = captions[verdict.kind];
  const story = verdict.story && stories[verdict.story];
  if (verdict.story) layer.dataset.story = verdict.story;
  const run = s.lives[0];
  const afterLive =
    (verdict.kind === "extra" || verdict.kind === "hold") &&
    run?.end === s.games - Number(!s.spin);
  const next = verdict.continued
    ? "練習継続！"
    : verdict.kind === "hold" && !afterLive
      ? "RUSH継続"
      : "";
  const detail = verdict.continued
    ? ""
    : afterLive
      ? "RUSH終了　払出 " + run.paid.toLocaleString("ja-JP") + " 枚"
      : verdict.stamp
        ? "スタンプ開始！"
        : line;
  for (const [tag, text] of [
    ["span", story?.title ?? label],
    ["b", title],
    ["strong", story?.miss ?? next],
    ["small", story && !afterLive ? next : detail],
  ]) {
    if (!text) continue;
    const part = document.createElement(tag);
    part.textContent = text;
    layer.append(part);
  }
  const echo = document.createElement("div");
  echo.className = "last-echo";
  echo.setAttribute("aria-hidden", "true");
  layer.append(echo);
  showNextV(s, layer);
  screen.append(layer);
  visible = { verdict, layer };
}
