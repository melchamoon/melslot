import { $, element } from "../dom.ts";
import { asset } from "../files.ts";
import { shotFile } from "../cue-shot.ts";
import { symbolSource } from "../symbols.ts";
import { talkArt, talks } from "../talks.ts";
import type { GameState } from "../engine/types.ts";
import type { Booking } from "./booking.ts";
import { presetOf, tiles } from "./catalog.ts";
import { flagLabel } from "./draw-fields.ts";
import { detailSummary, setupDrawSheet } from "./draw-sheet.ts";
import type { DebugPreferences } from "./preferences.ts";
import { type Recent, recents } from "./recent.ts";
import { needsSceneReset } from "./scenes.ts";
import { closeSheet } from "./sheet.ts";
import { talkLabel } from "./talk-view.ts";
import { resetMark } from "./tiles.ts";

export function footerMarkup() {
  return (
    '<div class="debug-undo" id="undoRow" role="status" hidden><span id="undoText"></span>' +
    '<button type="button" id="undoReset">元に戻す</button></div>' +
    '<div class="debug-next" data-state="idle"><img id="nextImage" alt="" hidden>' +
    '<div class="next-text"><small id="nextNote"></small><output id="debugQueue"></output><p id="drawSummary"></p></div>' +
    '<div class="debug-recents" id="recentDraws" role="group" aria-label="最近の予約"></div>' +
    '<button type="button" class="debug-key" id="editNext">条件</button>' +
    '<button type="button" class="debug-key" id="cancelFlag">解除</button>' +
    '<button type="button" class="debug-key" id="endPreview" disabled>停止</button></div>'
  );
}
export const resetNote = () =>
  `<p id="resetNote" hidden>${resetMark}は遊技をリセット</p>`;

const shownRecents = 3;
function recentLabel(entry: Recent) {
  if ("draw" in entry) return tiles.get(entry.draw)?.label ?? "";
  const talk = talks.get(entry.talk.id);
  return talk ? talkLabel(talk) : "";
}
// An ordinary spin ends by itself. Only a zone in progress is worth a mark.
const interrupts = (s: GameState) =>
  needsSceneReset({ ...s, spin: null, bet: false, replay: false });

export function setupDraw(
  prefs: DebugPreferences,
  booking: Booking,
  commit: () => void,
) {
  const panel = $("debugPanel");
  const edit = setupDrawSheet(
    () => ({ tile: booking.tile, details: prefs.details }),
    (tile, details) => booking.take(tile, details),
  );
  const buttons = panel.querySelectorAll<HTMLButtonElement>("[data-draw]");
  for (const button of buttons)
    button.onclick = () => {
      const tile = tiles.get(button.dataset.draw ?? "");
      if (tile) booking.take(tile);
    };
  for (const button of panel.querySelectorAll<HTMLElement>("[data-edit]"))
    button.onclick = () => {
      const tile = tiles.get(button.dataset.edit ?? "");
      if (tile) edit(tile);
    };
  $("editNext").onclick = () => {
    if (booking.tile) edit(booking.tile);
  };
  $("undoReset").onclick = () => booking.undo();
  $("cancelFlag").onclick = () => {
    booking.cancel();
    closeSheet();
    commit();
  };
  function again(entry: Recent) {
    if ("talk" in entry) return booking.takeTalk(entry.talk);
    const tile = tiles.get(entry.draw);
    if (tile) booking.take(tile, entry.details ?? presetOf(tile));
  }
  function showRecents() {
    const list = recents().slice(0, shownRecents);
    if (!list.length) {
      $("recentDraws").textContent =
        "項目を押すと、次のレバーで始まるように予約します。";
      return;
    }
    $("recentDraws").replaceChildren(
      ...list.map((entry) => {
        const button = document.createElement("button");
        button.type = "button";
        const label = document.createElement("span");
        label.textContent = recentLabel(entry);
        button.append(label);
        button.title = label.textContent + "をもう一度予約";
        button.onclick = () => again(entry);
        return button;
      }),
    );
  }
  const nextImage = element(HTMLImageElement, "#nextImage");
  function showImage(source?: string, symbol = false) {
    nextImage.hidden = !source;
    if (source && nextImage.getAttribute("src") !== source)
      nextImage.src = source;
    nextImage.dataset.kind = symbol ? "symbol" : "photo";
  }
  function showNext(playing?: string) {
    const { force, details, talk: choice } = prefs;
    const tile = booking.tile;
    const talk = choice && talks.get(choice.id);
    const waiting = !!(tile ?? talk);
    const title = tile?.label ?? (talk ? "会話　" + talkLabel(talk) : "");
    $("queued").textContent = waiting
      ? "次回　" + (force ? flagLabel(force) : title)
      : "";
    element(".debug-next", panel).dataset.state = playing
      ? "playing"
      : waiting
        ? "waiting"
        : "idle";
    $("nextNote").textContent = playing
      ? "試写中・記録は変わりません"
      : waiting
        ? "次のレバーで"
        : "次回";
    $("debugQueue").textContent = playing ?? (title || "通常抽選");
    $("drawSummary").textContent =
      !playing && tile ? detailSummary(tile, details) : "";
    const art = talk && talkArt(talk)[0];
    if (playing) showImage();
    else if (tile?.symbol !== undefined)
      showImage(symbolSource(tile.symbol), true);
    else
      showImage(
        tile?.image ? asset(tile.image + ".jpg") : art && asset(shotFile(art)),
      );
    $("editNext").hidden = !tile || !details || !!playing;
    $("cancelFlag").hidden = !waiting || !!playing;
    $("cancelFlag").disabled = !waiting;
    $("endPreview").hidden = !playing;
    $("endPreview").disabled = !playing;
    $("recentDraws").hidden = waiting || !!playing;
    if (!waiting && !playing) showRecents();
    for (const button of buttons)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.draw === tile?.key),
      );
  }
  let last: string | undefined;
  return (s: GameState, playing?: string) => {
    const busy = interrupts(s);
    panel.toggleAttribute("data-busy", busy);
    $("resetNote").hidden = !busy;
    const { undoText } = booking;
    $("undoRow").hidden = !undoText;
    if (undoText && $("undoText").textContent !== undoText)
      $("undoText").textContent = undoText;
    const { force, details, talk } = prefs;
    const state = JSON.stringify([
      force,
      details,
      talk,
      booking.tile?.key,
      playing,
    ]);
    if (state === last) return;
    last = state;
    showNext(playing);
  };
}
