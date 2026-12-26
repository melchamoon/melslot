import { choices } from "./parody.ts";
import { challengeArt, isChallenge } from "../challenge-intro.ts";
import { challenges } from "../engine/practice.ts";
import { settings } from "../engine/settings.ts";
import { asset } from "../files.ts";
import { premiereIds, premieres } from "../premiere.ts";
import type { Film } from "../movie.ts";
import { type DrawPage, pages } from "./catalog.ts";
import { drawSheet } from "./draw-sheet.ts";
import { footerMarkup, resetNote } from "./draw-view.ts";
import { placePane } from "./place-view.ts";
import { autoSpeeds, limits, pauses } from "./preferences.ts";
import { segments } from "./segments.ts";
import { talkPane, talkSheet } from "./talk-view.ts";
import { stagePanes } from "./stage-view.ts";
import { startupLengths } from "./startup.ts";
import { filmTile, icon, sectionMarkup, tileGrid } from "./tiles.ts";
import { waitSection } from "./wait.ts";

export const films = {
  drum: challenges.drum[0],
  guitar: challenges.guitar[0],
  duo: challenges.duo[0],
  session: "セッション突入",
  "high-session": "超セッション突入",
  "wa-session": "和楽器セッション突入",
  live: "ライブ開幕",
  finale: "NEXT STAGE",
  "stage-drum": "ドラム背景",
  "stage-guitar": "ギター背景",
  "stage-duo": "合奏背景",
};
export type Preview = Film | "session" | "high-session" | "wa-session";
export function isPreview(id: string): id is Preview {
  return Object.hasOwn(films, id);
}
export const sessionPreviews: Record<string, [string, string]> = {
  opening: ["ユニゾン→ボーナス", "assets/cz-win"],
  upper: ["合奏→上位RUSH", "assets/wa-win"],
  high: ["超ユニゾン→ボーナス", "assets/high-win"],
  legend: ["合奏→DUAL DRIVE", "posters/sky-climb"],
};
export const notices: Record<string, [string, string]> = {
  none: ["告知・通常", "assets/bonus-celebrate"],
  ...Object.fromEntries(
    premiereIds.map((id) => [
      id,
      ["告知・" + premieres[id].title, premieres[id].art],
    ]),
  ),
};

function poster(id: Preview) {
  if (isChallenge(id)) return challengeArt(id);
  const stills: Partial<Record<Preview, string>> = {
    session: "assets/cz-entry",
    "high-session": "assets/high-entry",
    "wa-session": "assets/wa-entry",
    finale: "assets/finale",
  };
  return asset((stills[id] ?? "posters/" + id) + ".jpg");
}
const filmGrid = (columns: number, ids: Preview[]) =>
  tileGrid(
    columns,
    ids
      .map((id) => filmTile(`data-preview="${id}"`, films[id], poster(id)))
      .join(""),
  );
const pictureGrid = (
  attribute: string,
  columns: number,
  entries: Record<string, [string, string]>,
) =>
  tileGrid(
    columns,
    Object.entries(entries)
      .map(([id, [title, art]]) =>
        filmTile(`${attribute}="${id}"`, title, asset(art + ".jpg")),
      )
      .join(""),
  );
function parodyPane() {
  return (
    "<section><h3>中段チェリー・パロディ</h3>" +
    tileGrid(
      3,
      Object.entries(choices)
        .map(([id, title]) => filmTile('data-parody="' + id + '"', title))
        .join(""),
    ) +
    "</section>"
  );
}
function filmPane() {
  return (
    "<section><h3>楽曲チャレンジ</h3>" +
    filmGrid(3, ["drum", "guitar", "duo"]) +
    '</section><section><h3>セッション</h3><div class="tile-stack">' +
    filmGrid(3, ["session", "high-session", "wa-session"]) +
    pictureGrid("data-session-preview", 2, sessionPreviews) +
    '</div></section><section><h3>ボーナス</h3><div class="tile-stack">' +
    pictureGrid("data-notice", 4, notices) +
    filmGrid(3, ["stage-drum", "stage-guitar", "stage-duo"]) +
    "</div></section><section><h3>ライブ・完走</h3>" +
    filmGrid(2, ["live", "finale"]) +
    "</section><section><h3>起動画面</h3>" +
    tileGrid(
      3,
      Object.entries(startupLengths)
        .map(([seconds, title]) => filmTile(`data-startup="${seconds}"`, title))
        .join(""),
    ) +
    "</section>"
  );
}
function runPane() {
  return (
    '<section class="debug-inline"><h3>台設定</h3>' +
    segments(
      "setting",
      "台設定",
      settings.map((n) => [n, String(n)] as const),
    ) +
    "</section>" +
    waitSection() +
    '<section><div class="debug-heading"><h3>スキル</h3><span id="skillStatus"></span></div>' +
    '<div class="skill-debug"><button type="button" class="debug-key" id="unlockSkills">スキル全開放</button>' +
    '<button type="button" class="debug-key" id="resetSkills" aria-label="スキル取得状態をリセット">取得状態をリセット</button></div>' +
    "<p>リセットしても購入分のメダルは戻りません。</p></section>" +
    '<section><div class="debug-heading"><h3>オート</h3><span id="autoStatus"></span></div>' +
    '<div class="debug-options"><span>速度</span>' +
    segments(
      "autoSpeed",
      "回転速度",
      autoSpeeds.map((n) => [n, "×" + n] as const),
    ) +
    "<span>上限</span>" +
    segments(
      "autoLimit",
      "回転上限",
      limits.map((n) => [n, n ? String(n) : "なし"] as const),
    ) +
    '<label for="autoPause">停止</label><select id="autoPause">' +
    Object.entries(pauses)
      .map(([key, text]) => `<option value="${key}">${text}</option>`)
      .join("") +
    '</select></div><div id="wakeOption" hidden>' +
    '<label class="debug-check">オート中の画面消灯を防ぐ<input id="keepAwake" type="checkbox"></label>' +
    '<p id="deviceInfo" role="status"></p></div>' +
    "<p>ナビは自動。メニューや画面移動で停止します。</p></section>" +
    '<section class="debug-inline"><h3>内部状態</h3>' +
    '<button type="button" class="debug-key debug-wide" id="resetState" aria-describedby="resetStateNote">通常時0Gにリセット</button>' +
    '<p id="resetStateNote">累計・メダル・履歴を残し、ボーナスと予約を解除。</p></section>' +
    '<div class="debug-data"><button type="button" class="debug-key" id="addGames">総回転数を追加</button>' +
    '<button type="button" class="debug-key" id="resetData">データの完全リセット</button></div>' +
    "<section><h3>そのほかの試写</h3>" +
    tileGrid(
      2,
      filmTile('id="previewGuide"', "擬似導光板") +
        filmTile('id="previewCredit"', "追加貸し出し") +
        filmTile('id="previewShrine"', "めるちゃも神社") +
        filmTile('id="showWhole"', "筐体全体"),
    ) +
    "</section>"
  );
}

const page = (id: DrawPage) => () => pages[id].map(sectionMarkup).join("");
export const tabs = [
  ["role", "役", page("role")],
  ["place", "日常", placePane],
  ["talk", "会話", talkPane],
  ["omen", "高確・練習", page("omen")],
  ["cz", "セッション", page("cz")],
  ["st", "ST", page("st")],
  ["bonus", "ボーナス", page("bonus")],
  ["gain", "上乗せ", stagePanes],
  ["films", "試写", filmPane],
  ["parody", "パロディ", parodyPane],
  ["run", "台", runPane],
] as const;
export type TabId = (typeof tabs)[number][0];
export const toggle =
  '<button id="debugToggle" class="inner-key" aria-label="デバッグ" title="デバッグ" aria-controls="debugPanel" aria-expanded="false">' +
  icon("run") +
  "</button>";

export function markup() {
  return (
    '<div class="debug-title"><h2 id="debugTitle">デバッグ</h2>' +
    resetNote() +
    '<button class="close-button" id="debugClose" aria-label="デバッグを閉じる">' +
    icon("close") +
    '</button></div><div class="debug-middle">' +
    '<div class="debug-tabs" role="tablist" aria-orientation="vertical" aria-label="デバッグ機能">' +
    tabs
      .map(
        ([id, title]) =>
          `<button type="button" role="tab" id="tab-${id}" aria-controls="debug-${id}">` +
          `${icon(id)}<span>${title}</span></button>`,
      )
      .join("") +
    '</div><div id="debugMain">' +
    tabs
      .map(
        ([id, , render]) =>
          `<div class="debug-pane" id="debug-${id}" role="tabpanel" aria-labelledby="tab-${id}" hidden>` +
          render() +
          "</div>",
      )
      .join("") +
    "</div>" +
    drawSheet() +
    talkSheet() +
    '</div><div class="debug-footer">' +
    footerMarkup() +
    '<div class="debug-auto-actions"><button id="auto" aria-pressed="false"><span>オート開始</span></button>' +
    '<button id="autoSpeedStep" type="button"><span>速度</span><strong>×1</strong></button></div></div>'
  );
}
