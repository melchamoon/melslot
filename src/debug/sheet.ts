import { $, element } from "../dom.ts";
import { icon } from "./tiles.ts";

const ids = ["drawSheet", "talkSheet"] as const;
type SheetId = (typeof ids)[number];

export function sheetMarkup(id: SheetId, content: string) {
  return (
    `<section class="debug-sheet" id="${id}" aria-labelledby="${id}Title" hidden>` +
    `<div class="sheet-title"><button type="button" class="sheet-back" aria-label="戻る">${icon("back")}</button>` +
    `<h3 id="${id}Title"></h3></div>${content}</section>`
  );
}
let opener: HTMLElement | null = null;

// A sheet covers the tiles, which keep their place underneath. The tabs stay
// in reach. Reserving leaves it open, so the same conditions can run again.
// After a reload the keys stay with the cabinet, so the caller names the button
// that gets the focus back.
export function openSheet(id: SheetId, title: string, from?: HTMLElement) {
  if (from) opener = from;
  else if (document.activeElement instanceof HTMLElement && $(id).hidden)
    opener = document.activeElement;
  for (const other of ids) $(other).hidden = other !== id;
  $(id + "Title").textContent = title;
  $("debugMain").inert = true;
  if (!from) element(".sheet-back", $(id)).focus({ preventScroll: true });
}
export function closeSheet({ refocus = true } = {}) {
  const open = ids.some((id) => !$(id).hidden);
  if (!open) return false;
  for (const id of ids) $(id).hidden = true;
  $("debugMain").inert = false;
  if (refocus) opener?.focus({ preventScroll: true });
  opener = null;
  return true;
}
export function setupSheets(panel: HTMLElement) {
  for (const button of panel.querySelectorAll<HTMLElement>(".sheet-back"))
    button.onclick = () => closeSheet();
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !closeSheet()) return;
    event.preventDefault();
    event.stopPropagation();
  });
}
