import { challengeArt, isChallenge } from "../challenge-intro.ts";
import { challenges } from "../engine/practice.ts";
import { asset } from "../files.ts";
import { premiereIds, premieres } from "../premiere.ts";
import { drawPane } from "./draw-view.ts";
import type { Film } from "../movie.ts";
import { autoSpeeds, limits, pauses } from "./preferences.ts";

const option = (value: string | number, text: string) =>
  '<option value="' + value + '">' + text + "</option>";
function poster(id: string) {
  const picture = isChallenge(id)
    ? challengeArt(id)
    : id === "session"
      ? asset("assets/session-entry.jpg")
      : id === "high-session"
        ? asset("assets/high-session.jpg")
        : id === "finale"
          ? asset("assets/finale.jpg")
          : asset("posters/" + id + ".jpg");
  return '<img alt="" src="' + picture + '">';
}
function autoPane() {
  return (
    '<div class="debug-heading"><h3>オート設定</h3><span id="autoStatus"></span></div>' +
    '<label class="debug-row">回転速度<select id="autoSpeed">' +
    autoSpeeds.map((n) => option(n, n === 1 ? "標準" : n + "倍")).join("") +
    "</select></label>" +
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
    "<p>押し順ナビも自動で操作します。筐体の設定や履歴を開くか、画面を離れると停止します。</p>"
  );
}

const films = {
  drum: challenges.drum[0],
  guitar: challenges.guitar[0],
  duo: challenges.duo[0],
  session: "セッション",
  "high-session": "超セッション",
  live: "ライブ開幕",
  finale: "NEXT STAGE",
  "stage-drum": "ドラム背景",
  "stage-guitar": "ギター背景",
  "stage-duo": "合奏背景",
};
export type Preview = Film | "session" | "high-session";
export function isPreview(id: string): id is Preview {
  return Object.hasOwn(films, id);
}
function previewPane() {
  return (
    '<div class="debug-heading"><h3>演出プレビュー</h3><button id="endPreview" disabled>再生停止</button></div>' +
    "<p>選ぶと液晶ですぐに再生します。メダル・履歴は変わりません。</p>" +
    `<h4>SESSIONランプ・BAR揃い</h4>
    <label>告知音 <select id="sessionChime">
      <option value="on">キュイン4</option><option value="off">無音</option>
    </select></label>
    <div class="debug-films">
    <button data-session-preview="opening">プロローグBONUS</button>
    <button data-session-preview="upper">上位ライブRUSH</button>
    <button data-session-preview="revive">和楽器・復活</button>
    <button data-session-preview="legend">DUAL DRIVE</button></div>` +
    '<button id="previewCredit">追加貸し出し<span>安心めるちゃもクレジット</span></button>' +
    '<button id="previewGuide">擬似導光板</button>' +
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
    "</div>" +
    '<div class="debug-heading"><h3>ボーナス告知の絵</h3></div>' +
    "<p>複製した台で、当選を告知するレバーまで進めます。告知の時点と文字は4つとも同じです。「再生停止」か次のレバーで元の台に戻ります。</p>" +
    '<div class="debug-films">' +
    [
      ["none", "通常", "assets/bonus-celebrate"],
      ...premiereIds.map((id) => [id, premieres[id].title, premieres[id].art]),
    ]
      .map(
        ([id, title, art]) =>
          '<button data-notice="' +
          id +
          '"><img alt="" loading="lazy" src="' +
          asset(art + ".jpg") +
          '"><span>' +
          title +
          "</span></button>",
      )
      .join("") +
    "</div>"
  );
}

export const tabs = [
  ["draw", "抽選", drawPane],
  ["run", "オート", autoPane],
  ["films", "演出", previewPane],
] as const;
const mixer =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3v6m0 4v8M12 3v10m0 4v4M20 3v3m0 4v11M1 10h6m2 5h6m2-7h6"/></svg>';
export const toggle =
  '<button id="debugToggle" aria-label="デバッグ" title="デバッグ" aria-controls="debugPanel" aria-expanded="false">' +
  mixer +
  "</button>";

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
    '<div class="draw-queued"><output id="debugQueue"></output><small id="drawSummary"></small></div><button id="cancelFlag">解除</button></div>' +
    '<div class="debug-auto-actions"><button id="auto" aria-pressed="false"><span>オート開始</span></button>' +
    '<button id="autoSpeedStep" type="button"><span>速度</span><strong>×1</strong></button></div></div>'
  );
}
