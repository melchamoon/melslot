import { $, element } from "../dom.ts";
import type { Flag } from "../engine/types.ts";
import {
  hasConditions,
  isPreset,
  presetOf,
  type Tile,
  tiles,
} from "./catalog.ts";
import { categoryOf, type Draft } from "./draw-fields.ts";
import { startsAtLever } from "./draw.ts";
import { describe, firstPracticeEnd, practiceEnd } from "./draw-plans.ts";
import { lastDetails } from "./recent.ts";
import { remembered } from "./selection.ts";
import { segments } from "./segments.ts";
import { openSheet, sheetMarkup } from "./sheet.ts";

type Field = ReturnType<typeof describe>["fields"][number];
const colorNames = ["白", "青", "緑", "赤"];
const groupNames = ["開始", "結果", "演出", "STランプ"] as const;
type Group = (typeof groupNames)[number];
const groupOf: Record<string, Group> = Object.fromEntries([
  ..."songGame game rank phase left track route gate boostPhase boost"
    .split(" ")
    .map((id) => [id, "開始"]),
  ..."result prize hold destination kind premiere boostEnd"
    .split(" ")
    .map((id) => [id, "結果"]),
  ..."points doubleNext stLamp0 stLamp1 stLamp2 stLamp3"
    .split(" ")
    .map((id) => [id, "STランプ"]),
]);
const partOf = ({ id, mark }: Field) =>
  mark ? "開始" : (groupOf[id] ?? "演出");
const crowded = 8;

export function drawSheet() {
  return sheetMarkup(
    "drawSheet",
    '<form id="drawForm" novalidate><div class="sheet-tabs" id="drawGroups" role="group" aria-label="条件の種類" hidden></div>' +
      '<div class="sheet-body"><p id="drawGuide"></p><div id="drawFields"></div></div>' +
      '<div class="sheet-actions"><button type="button" id="resetDraft">初期値に戻す</button>' +
      '<button type="submit" class="debug-gold" id="queueFlag">この条件で始める</button></div></form>',
  );
}

function readDraft(form: HTMLFormElement) {
  const data: Draft = {};
  for (const [key, value] of new FormData(form))
    if (typeof value === "string") data[key] = value;
  // A length fixed by the technique still decides what follows from it.
  const total = form.querySelector<HTMLSelectElement>("#draw-holdTotal");
  if (total) data.holdTotal = total.value;
  return data;
}
// The form keeps its saved field names, but colors follow the game number.
function practiceColors(form: HTMLFormElement) {
  const colors = new Map<number, string>();
  for (const mark of form.querySelectorAll<HTMLInputElement>(
    "[data-mark-game]",
  ))
    colors.set(Number(mark.dataset.markGame), mark.value);
  return colors;
}
function numberField({ id, value, min = 0, max = 0 }: Field, label: string) {
  const step = max > 100 ? 100 : 1;
  const button = (by: number, sign: string, name: string) =>
    `<button type="button" data-step="${by}" aria-label="${label}を${name}">${sign}</button>`;
  return (
    '<div class="draw-number">' +
    button(-step, "-", "減らす") +
    `<input type="number" inputmode="numeric" required id="draw-${id}" name="${id}" ` +
    `min="${min}" max="${max}" value="${value}" title="${min}〜${max}">` +
    button(step, "＋", "増やす") +
    "</div>"
  );
}
function fieldMarkup(field: Field) {
  const { id, label, value, options } = field;
  const part = partOf(field);
  const lengths = (options ?? []).map(([, text]) => text.length);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const short = lengths.length > 1 && lengths.length <= 4 && total <= 24;
  const wide = short ? total > 11 : Math.max(0, ...lengths) > 11;
  const control = !options
    ? numberField(field, label)
    : short
      ? segments("draw-" + id, label, options, value, id)
      : `<select id="draw-${id}" name="${id}" data-level="${value}"` +
        `${options.length < 2 ? " disabled" : ""}>` +
        options
          .map(
            ([key, text]) =>
              `<option value="${key}"${String(key) === value ? " selected" : ""}>${text}</option>`,
          )
          .join("") +
        "</select>";
  return (
    `<div class="draw-field" data-part="${part}"${wide ? " data-wide" : ""}>` +
    (short
      ? `<span>${label}</span>`
      : `<label for="draw-${id}">${label}</label>`) +
    control +
    "</div>"
  );
}
const markTitles = {
  previous: `前半の目盛り（${firstPracticeEnd}G目は白固定）`,
  later: "後半の目盛り",
  current: "消化済みの目盛り",
};
function markBlock(block: keyof typeof markTitles, fields: Field[]) {
  const marks = fields.filter(({ mark }) => mark?.block === block);
  if (!marks.length) return "";
  return (
    `<div class="draw-field" data-part="開始" data-wide><span>${markTitles[block]}` +
    '<small>押すたびに 白→青→緑→赤</small></span><div class="draw-marks">' +
    marks
      .map(
        ({ id, label, value, mark }) =>
          `<button type="button" class="draw-mark" id="draw-${id}" data-level="${value}" ` +
          `aria-label="${label} ${colorNames[Number(value)]}"><i></i>${label}` +
          `<input type="hidden" name="${id}" value="${value}" data-mark-game="${mark?.game}"></button>`,
      )
      .join("") +
    "</div></div>"
  );
}
const bounded = (value: number, { min, max }: HTMLInputElement) =>
  String(Math.min(Number(max), Math.max(Number(min), value)));

export function setupDrawSheet(
  reserved: () => { tile?: Tile; details?: Draft },
  reserve: (tile: Tile, details: Draft) => void,
) {
  const form = element(HTMLFormElement, "#drawForm");
  const container = $("drawFields");
  const groups = $("drawGroups");
  let tile: Tile | undefined;
  let part: Group = "開始";

  function select(next: Group) {
    part = next;
    for (const button of groups.querySelectorAll("button"))
      button.setAttribute("aria-pressed", String(button.value === part));
    for (const field of container.querySelectorAll<HTMLElement>("[data-part]"))
      field.hidden = !groups.hidden && field.dataset.part !== part;
  }
  function show(
    flag: Flag,
    details?: Draft,
    markColors?: ReadonlyMap<number, string>,
  ) {
    const { fields } = describe(flag, details, markColors);
    const plain = fields.filter(({ mark }) => !mark);
    container.innerHTML =
      plain.map(fieldMarkup).join("") +
      (["previous", "current", "later"] as const)
        .map((block) => markBlock(block, fields))
        .join("");
    const parts = groupNames.filter((name) =>
      fields.some((field) => partOf(field) === name),
    );
    groups.hidden = plain.length <= crowded;
    groups.innerHTML = parts
      .map((name) => `<button type="button" value="${name}">${name}</button>`)
      .join("");
    select(parts.includes(part) ? part : parts[0]);
  }
  groups.onclick = (event) => {
    if (!(event.target instanceof HTMLButtonElement)) return;
    const { value } = event.target;
    const next = groupNames.find((name) => name === value);
    if (next) select(next);
  };
  container.onclick = (event) => {
    if (!(event.target instanceof Element)) return;
    const mark = event.target.closest<HTMLElement>(".draw-mark");
    if (mark) {
      const input = element("input", mark);
      if (!(input instanceof HTMLInputElement)) return;
      const level = (Number(input.value) + 1) % colorNames.length;
      input.value = mark.dataset.level = String(level);
      mark.setAttribute(
        "aria-label",
        (mark.textContent ?? "") + " " + colorNames[level],
      );
      return;
    }
    const step = event.target.closest<HTMLElement>("[data-step]");
    const input = step?.parentElement?.querySelector("input");
    if (input)
      input.value = bounded(
        Number(input.value) + Number(step?.dataset.step),
        input,
      );
  };
  container.onchange = (event) => {
    const node = event.target;
    if (
      !tile ||
      !(
        node instanceof HTMLSelectElement ||
        (node instanceof HTMLInputElement && node.type === "radio")
      )
    )
      return;
    const id = node.name;
    const draft = readDraft(form);
    if (id === "songGame" && draft.songGame !== "0")
      draft.game = String(practiceEnd(Number(draft.game)));
    // A new section or new story length starts from its first game.
    if (id === "phase" || (id === "rank" && draft.phase === "intro")) {
      if (categoryOf(tile.flag) === "at") delete draft.left;
      else delete draft.resume;
    }
    if (id === "holdTotal") delete draft.holdLeft;
    show(
      tile.flag,
      draft,
      id === "game" || id === "songGame" ? practiceColors(form) : undefined,
    );
    const next = container.querySelector<HTMLElement>(
      `select[name="${id}"], input[name="${id}"]:checked`,
    );
    next?.focus({ preventScroll: true });
  };
  $("resetDraft").onclick = () => {
    if (tile) show(tile.flag, presetOf(tile));
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!tile) return;
    const wrong = form.querySelector<HTMLInputElement>("input:invalid");
    if (wrong) {
      const name = wrong.closest<HTMLElement>("[data-part]")?.dataset.part;
      select(groupNames.find((group) => group === name) ?? part);
      wrong.reportValidity();
      return;
    }
    const { data } = describe(tile.flag, readDraft(form));
    reserve(tile, data);
  };
  function open(
    next: Tile,
    details: Draft | undefined,
    from: HTMLElement,
    focus = true,
  ) {
    tile = next;
    show(next.flag, details);
    const { plan } = describe(next.flag, details);
    $("drawGuide").textContent =
      next.scene?.guide ??
      (startsAtLever(next.flag, plan)
        ? "遊技をリセットし、次のレバーから指定した場面を始めます。"
        : "遊技をリセットし、指定した状態へすぐに移ります。");
    openSheet("drawSheet", next.label, from, { focus });
  }
  const visible = () => !$("drawSheet").hidden;
  const last = remembered("sheet", () =>
    tile && visible() ? { key: tile.key, part } : {},
  );
  const draft = remembered("draft", () => (visible() ? readDraft(form) : {}));
  const opened = tiles.get(last.key ?? "");
  if (opened && hasConditions(opened)) {
    part = groupNames.find((name) => name === last.part) ?? part;
    const button = document.querySelector<HTMLElement>(
      `[data-edit="${opened.key}"]`,
    );
    const { data } = describe(opened.flag, draft);
    open(opened, data, button ?? $("debugPanel"), false);
  }
  return (next: Tile, from: HTMLElement) => {
    if (!hasConditions(next)) return;
    part = "開始";
    const waiting = reserved();
    open(
      next,
      waiting.tile?.key === next.key && waiting.details
        ? waiting.details
        : (lastDetails(next.key) ?? presetOf(next)),
      from,
    );
  };
}

export function detailSummary(tile: Tile, details?: Draft) {
  if (tile.scene && isPreset(tile, details)) return tile.scene.guide;
  if (!details) return "";
  const { fields } = describe(tile.flag, details);
  // Keep the selected color visible even when the summary spans several lines.
  for (const id of ["move", "holdPeak"]) {
    const index = fields.findIndex((field) => field.id === id);
    if (index > 0) fields.unshift(...fields.splice(index, 1));
  }
  return fields
    .filter((f) => !f.mark && !f.id.startsWith("stLamp") && f.value !== "auto")
    .map(({ options, label, value, id }) => {
      const caption = options?.find(([key]) => String(key) === value)?.[1];
      return ["game", "songGame", "track", "phase"].includes(id)
        ? caption
        : label + " " + (caption ?? value);
    })
    .join(" ・ ");
}
