import { asset } from "../files.ts";
import { symbolSource } from "../symbols.ts";
import { hasConditions, type Section, type Tile, tiles } from "./catalog.ts";
import { staysInPlay } from "./draw-fields.ts";

// Long compounds have no space to break at. Mark where a narrow tile may.
const seams =
  /(?<=ゲーム)(?=センター)|(?<=レコード)(?=ショップ)|(?<=休日の)(?=おでかけ)|(?<=秘密の)(?=特訓場)|(?<=必殺|轟音|紅蓮|群青|星屑|彗星)(?=[ァ-ン])|(?<=アルティメット)(?=ユニゾン)/g;
export const seamed = (text: string) => text.replace(seams, "<wbr>");

const paths = {
  role: "M8 15a3.5 3.5 0 1 0 .01 0M16.5 14a3.5 3.5 0 1 0 .01 0M8 15C9 9 12 5 17 3M16 14c0-5 0-8 1-11",
  place: "M4 11 12 4l8 7M6 10v10h12V10M10 20v-6h4v6",
  talk: "M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5",
  omen: "M19 14A8 8 0 1 1 10 4a7 7 0 0 0 9 10M17 4v4M15 6h4",
  cz: "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  st: "M13 3 5 14h6l-1 7 8-11h-6z",
  bonus: "M6 5h12c-4 4-6 8-6 15",
  gain: "M12 4v16M4 12h16",
  parody: "M3 5h18v14H3zM3 10h18M8 5l-3 5M14 5l-3 5M20 5l-3 5M10 13l4 2-4 2z",
  films: "M7 4v16l13-8z",
  run: "M4 3v6m0 4v8M12 3v10m0 4v4M20 3v3m0 4v11M1 10h6m2 5h6m2-7h6",
  close: "m5 5 14 14M19 5 5 19",
  back: "M15 5l-7 7 7 7",
} as const;
export const icon = (id: keyof typeof paths) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`;

export const picture = (path: string) =>
  `<img alt="" loading="lazy" src="${asset(path + ".jpg")}">`;

// The mark says that pressing this tile ends the game in progress.
export const resetMark = '<i class="reset-mark" aria-hidden="true"></i>';

const playMark = '<i class="play-mark" aria-hidden="true"></i>';
export function filmTile(
  attribute: string,
  title: string,
  source?: string,
  mark = playMark,
) {
  return (
    `<div class="tile" data-kind="${source ? "photo" : "text"}">` +
    `<button type="button" class="tile-main" ${attribute} aria-pressed="false">` +
    (source ? `<img alt="" loading="lazy" src="${source}">` : "") +
    `<span>${title}</span>${mark}</button></div>`
  );
}
export function editButton(attribute: string, label: string) {
  return (
    `<button type="button" class="tile-edit" ${attribute} ` +
    `aria-label="${label}の条件" title="条件を決めて始める">${icon("run")}</button>`
  );
}
export function tileMarkup(tile: Tile, caption = tile.short) {
  const { key, label, image, symbol, hue, scene } = tile;
  const kind = image ? "photo" : symbol === undefined ? "text" : "symbol";
  const art = image
    ? picture(image)
    : symbol === undefined
      ? hue
        ? `<i class="tile-lamp" style="--hue: ${hue}"></i>`
        : ""
      : `<img alt="" src="${symbolSource(symbol)}">`;
  return (
    `<div class="tile" data-kind="${kind}">` +
    `<button type="button" class="tile-main" data-draw="${key}" ` +
    `aria-label="${label}" aria-pressed="false" title="${scene?.guide ?? label}">` +
    `${art}<span>${seamed(caption)}</span>${staysInPlay(tile.flag) ? "" : resetMark}</button>` +
    (hasConditions(tile) ? editButton(`data-edit="${key}"`, label) : "") +
    "</div>"
  );
}
function tileAt(key: string, caption?: string) {
  const tile = tiles.get(key);
  if (!tile) throw new Error("Missing debug tile " + key);
  return tileMarkup(tile, caption);
}
// A table names its columns, so its tiles only repeat what differs.
function table({ columns, heads, rows = [] }: Section) {
  return (
    `<div class="tile-table" style="--columns: ${columns}">` +
    (heads
      ? "<span></span>" +
        heads.map((text) => `<small>${seamed(text)}</small>`).join("")
      : "") +
    rows
      .map(
        ([title, keys]) =>
          `<b>${title}</b>` +
          Array.from({ length: columns }, (_, i) =>
            keys[i]
              ? tileAt(keys[i], heads ? gameOf(keys[i]) || title : undefined)
              : "<span></span>",
          ).join(""),
      )
      .join("") +
    "</div>"
  );
}
// A practice names its length in its own id.
const gameOf = (key: string) => {
  const left = tiles.get(key)?.scene?.details.left ?? /\d+$/.exec(key)?.[0];
  return left ? left + "G" : "";
};
export function tileGrid(columns: number, content: string) {
  return `<div class="tile-grid" style="--columns: ${columns}">${content}</div>`;
}
export function sectionMarkup(section: Section) {
  const { title, columns, tiles: keys, rows, extra } = section;
  return (
    `<section><h3>${title}</h3>` +
    (keys ? tileGrid(columns, keys.map((key) => tileAt(key)).join("")) : "") +
    (rows ? table(section) : "") +
    (extra ? tileGrid(2, extra.map((key) => tileAt(key)).join("")) : "") +
    "</section>"
  );
}
