import { clips } from "../collection.ts";
import { asset } from "../files.ts";
import { symbolSource } from "../symbols.ts";
import { flags } from "../engine/rules.ts";
import type { Flag } from "../engine/types.ts";
import type { Film } from "../movie.ts";
import { limits, pauses } from "./preferences.ts";

const presets = [
  ["cz", "session", "CZ"],
  ["at", "stage-red", "AT"],
  ["blue", "stage-blue", "青7"],
  ["legend", "clear", "特化"],
] as const;
const common = [
  ["bell", 1, "ベル"],
  ["replay", 6, "リプレイ"],
  ["cherry", 2, "チェリー"],
  ["melon", 4, "スイカ"],
] as const;
const groups: [string, Flag[]][] = [
  ["CZ・AT", ["cz", "high", "at", "extra", "top"]],
  [
    "ボーナス",
    [
      "bonus",
      "double",
      "episode",
      "blue",
      "countdown",
      "premium",
      "legend",
      "finale",
    ],
  ],
  ["予告・特殊", ["reverse", "lock", "prelude", "hold", "stamp", "boost"]],
  [
    "成立役",
    [
      "miss",
      "bell",
      "common",
      "replay",
      "cherry",
      "middleCherry",
      "melon",
      "chance",
      "strong",
    ],
  ],
];

const option = (value: string | number, text: string) =>
  '<option value="' + value + '">' + text + "</option>";
const backgrounds = new Map([
  ["stage-drum", "session"],
  ["stage-guitar", "frets"],
  ["stage-duo", "clear"],
]);
function poster(id: string) {
  const background = backgrounds.get(id);
  const file = background ? "assets/" + background : "posters/" + id;
  return '<img alt="" src="' + asset(file + ".jpg") + '">';
}
function forcePane() {
  const choices = groups.map(
    ([group, list]) =>
      '<optgroup label="' +
      group +
      '">' +
      list.map((id) => option(id, flags[id])).join("") +
      "</optgroup>",
  );
  return (
    '<label class="debug-row">台設定<select id="setting">' +
    [1, 2, 3, 4, 5, 6].map((n) => option(n, "設定 " + n)).join("") +
    '</select></label><div class="debug-heading"><h3>強制フラグ</h3><span>次の1Gのみ</span></div>' +
    '<div class="debug-presets">' +
    presets
      .map(
        ([flag, file, label]) =>
          '<button data-demo="' +
          flag +
          '" aria-label="次回 ' +
          label +
          ' を予約">' +
          '<img alt="" src="' +
          asset("assets/" + file + ".jpg") +
          '">' +
          "<span>" +
          label +
          "</span></button>",
      )
      .join("") +
    '</div><div class="debug-roles">' +
    common
      .map(
        ([flag, id, label]) =>
          '<button data-demo="' +
          flag +
          '"><img alt="" src="' +
          symbolSource(id) +
          '">' +
          label +
          "</button>",
      )
      .join("") +
    '</div><label class="debug-field">全フラグから選ぶ<select id="force">' +
    option("", "通常抽選") +
    choices.join("") +
    "</select></label>" +
    "<p>抽選結果はメダル・履歴・図鑑に反映されます。</p>"
  );
}

function autoPane() {
  return (
    '<div class="debug-heading"><h3>オート設定</h3><span id="autoStatus"></span></div>' +
    '<label class="debug-check">ウェイト解除<input id="debugFast" type="checkbox"></label>' +
    '<label class="debug-row">回転速度<select id="autoSpeed">' +
    option(1, "標準") +
    option(2, "2倍") +
    option(4, "4倍") +
    '</select></label><p id="speedHint"></p>' +
    '<label class="debug-row">回転上限<select id="autoLimit">' +
    limits
      .map((n) => option(n, n ? n.toLocaleString("ja-JP") + " G" : "上限なし"))
      .join("") +
    '</select></label><label class="debug-field">停止するタイミング<select id="autoPause">' +
    Object.entries(pauses)
      .map(([key, text]) => option(key, text))
      .join("") +
    '</select></label><div id="wakeOption" hidden>' +
    '<label class="debug-check">オート中の画面消灯を防ぐ<input id="keepAwake" type="checkbox"></label>' +
    '<p id="deviceInfo" role="status"></p></div>' +
    "<p>押し順ナビとPUSHも自動で操作します。筐体の設定や履歴を開くか、画面を離れると停止します。</p>"
  );
}

const extras = {
  "stage-drum": "ドラム背景",
  "stage-guitar": "ギター背景",
  "stage-duo": "合奏背景",
};
export function isFilm(id: string): id is Film {
  return (
    id === "opening" || Object.hasOwn(clips, id) || Object.hasOwn(extras, id)
  );
}
function previewPane() {
  const films = {
    opening: "オープニング",
    ...Object.fromEntries(
      Object.entries(clips).map(([id, info]) => [id, info[0]]),
    ),
    ...extras,
  };
  return (
    '<div class="debug-heading"><h3>演出プレビュー</h3><button id="endPreview" disabled>再生停止</button></div>' +
    "<p>選ぶと液晶ですぐに再生します。未解禁の演出も試せます。メダル・履歴・図鑑は変わりません。</p>" +
    '<div class="debug-films">' +
    Object.entries(films)
      .map(
        ([id, title]) =>
          '<button data-preview="' +
          id +
          '">' +
          poster(id) +
          "<span>" +
          title +
          "</span></button>",
      )
      .join("") +
    "</div>"
  );
}

export const tabs = [
  ["draw", "抽選", forcePane],
  ["run", "オート", autoPane],
  ["films", "演出", previewPane],
] as const;
const mixer =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3v6m0 4v8M12 3v10m0 4v4M20 3v3m0 4v11M1 10h6m2 5h6m2-7h6"/></svg>';
export const toggle =
  '<button id="debugToggle" aria-controls="debugPanel" aria-expanded="false">' +
  mixer +
  "デバッグ</button>";

export function markup() {
  return (
    '<div class="debug-title">' +
    mixer +
    '<h2 id="debugTitle">デバッグメニュー</h2>' +
    '<span>ローカル</span><button class="close-button" id="debugClose" aria-label="デバッグを閉じる">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg></button></div>' +
    '<div class="debug-tabs" role="tablist" aria-label="デバッグ機能">' +
    tabs
      .map(
        ([id, title]) =>
          '<button role="tab" id="tab-' +
          id +
          '" aria-controls="debug-' +
          id +
          '">' +
          title +
          "</button>",
      )
      .join("") +
    "</div>" +
    tabs
      .map(
        ([id, , render]) =>
          '<div class="debug-pane" id="debug-' +
          id +
          '" role="tabpanel" aria-labelledby="tab-' +
          id +
          '" hidden>' +
          render() +
          "</div>",
      )
      .join("") +
    '<div class="debug-footer"><div class="debug-next"><span>次回</span>' +
    '<output id="debugQueue"></output><button id="cancelFlag">解除</button></div>' +
    '<button id="auto" aria-pressed="false"><span>オート開始</span><i></i></button></div>'
  );
}
