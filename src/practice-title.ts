import { playSample } from "./audio.ts";
import { drawTitle, titleCard, type PassingCard } from "./title-card.ts";
import { tick } from "./titles/scenes/practice.ts";
import "./styles/practice-title.css";

/** Two sticks meet on a board, and the title jumps out from between them. */
export function practiceTitle(): PassingCard {
  const card = titleCard("practice", ["練習開始！"]);
  card.setAttribute("role", "status");
  const board = document.createElement("div");
  board.className = "lesson-board";
  board.setAttribute("aria-hidden", "true");
  board.append(document.createElement("i"), document.createElement("i"));
  const lesson = document.createElement("em");
  lesson.textContent = "ドラム練習";
  card.prepend(board, lesson);
  const { ms } = drawTitle(card, "practice");
  card.style.setProperty("--tick", tick * 1000 + "ms");
  // The sound lands together with the sticks.
  playSample("practiceStart", tick - 0.317);
  return { card, ms };
}
