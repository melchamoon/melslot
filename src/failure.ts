import { playSample } from "./audio.ts";
import { stories } from "./st-story.ts";
import { playingResult, useVerdictStill } from "./verdict-still.ts";
import { element } from "./dom.ts";
import { primePortraits } from "./portrait-cut.ts";
import type { GameState, Verdict } from "./engine/types.ts";
import type { QuestionCrop } from "./suspense.ts";
import "./styles/failure.css";

const screen = element(".lcd");
const captions = {
  song: ["", "チャレンジ失敗", "あのフレーズ、もう一度やろう。"],
  cz: ["SESSION RESULT", "セッション失敗", "次は、一緒に息を吸ってから！"],
  high: ["SESSION RESULT", "超セッション失敗", "あと少し。次こそ決めよう！"],
  extra: ["祭りのあと", "和楽器セッション失敗", "次は太鼓の音を合図にしよう。"],
  hold: ["演奏結果", "チャレンジ失敗", "次の一音で合わせよう！"],
} as const;
let visible: { verdict: Verdict; layer: HTMLElement; key: string } | undefined;

// Hold a single card (including its own script) through all three stops.
// A refresh with a partly played game restores the same settled loss.
// The story's last game runs behind its failure card. Its third stop
// can add the RUSH result. A new win is shown on the next lever.
export function showFailure(
  s: GameState,
  fresh: boolean,
  held: boolean,
  crop?: QuestionCrop,
) {
  // A lever freeze keeps the result hidden until the reels are released.
  const verdict = held ? null : playingResult(s);
  const run = s.lives[0];
  const afterLive =
    !!verdict &&
    (verdict.kind === "extra" || verdict.kind === "hold") &&
    run?.end === s.games - Number(!s.spin);
  const storyFailure = verdict?.kind === "hold" && verdict.story;
  // A story loss keeps the same caption even when the live ends behind it.
  const key = afterLive && !storyFailure ? "end" : "next";
  if (visible && visible.verdict === verdict && visible.key === key) return;
  const sameCard = visible?.verdict === verdict;
  visible?.layer.remove();
  visible = undefined;
  if (!verdict || verdict.won) return;
  if (fresh && !sameCard) playSample("failure");
  const layer = document.createElement("div");
  layer.className = "failure-card";
  layer.id = "failure";
  layer.setAttribute("role", "status");
  layer.dataset.kind = verdict.kind;
  layer.toggleAttribute("data-restored", sameCard || !fresh);
  useVerdictStill(layer, verdict);
  if (fresh && !sameCard && crop) {
    layer.dataset.questionCrop = "";
    layer.style.setProperty("--outgoing-scale", crop.scale);
    layer.style.setProperty("--outgoing-transform", crop.transform);
    layer.style.setProperty("--outgoing-origin", crop.transformOrigin);
  }
  if (verdict.kind === "song") {
    challengeCard(layer, captions.song[2], "small");
    screen.append(layer);
    visible = { verdict, layer, key };
    // Every branch decodes the same close-ups while the card holds.
    primePortraits();
    return;
  }
  if (storyFailure) {
    layer.dataset.story = storyFailure;
    challengeCard(layer, stories[storyFailure].miss, "strong");
    screen.append(layer);
    visible = { verdict, layer, key };
    return;
  }
  const [label, title, line] = captions[verdict.kind];
  const detail = afterLive
    ? "RUSH終了　払出 " + run.paid.toLocaleString("ja-JP") + " 枚"
    : line;
  const parts = [
    ["span", label],
    ["b", title],
    ["small", detail],
  ];
  for (const [tag, text] of parts) {
    if (!text) continue;
    const part = document.createElement(tag);
    part.textContent = text;
    layer.append(part);
  }
  const echo = document.createElement("div");
  echo.className = "last-echo";
  echo.setAttribute("aria-hidden", "true");
  layer.append(echo);
  screen.append(layer);
  visible = { verdict, layer, key };
}

// Song and story losses share the title and veil. The next accepted lever
// announces the branch, so the held card only describes the played result.
function challengeCard(
  layer: HTMLElement,
  line: string,
  tag: "small" | "strong",
) {
  const veil = document.createElement("i");
  veil.className = "failure-veil";
  veil.setAttribute("aria-hidden", "true");
  const title = document.createElement("b");
  const miss = document.createElement("em");
  miss.textContent = "失敗";
  title.append("チャレンジ", miss);
  const words = document.createElement(tag);
  words.textContent = line;
  layer.append(veil, title, words);
}
