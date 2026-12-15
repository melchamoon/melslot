import { asset } from "./files.ts";

function scene(title: string, image: string, hint = "") {
  return (
    '<figure><img alt="" src="' +
    asset("assets/" + image + ".jpg") +
    '"><figcaption><strong>' +
    title +
    "</strong>" +
    (hint ? "<small>" + hint + "</small>" : "") +
    "</figcaption></figure>"
  );
}

function arrow(label: string, branch = "") {
  return (
    '<div class="flow-arrow"><span aria-hidden="true">↓</span>' +
    label +
    (branch ? "<small>" + branch + "</small>" : "") +
    "</div>"
  );
}

export function playGuide() {
  return (
    '<div id="howto">' +
    "<h3>基本的なゲームの流れ</h3>" +
    scene(
      "通常ゲーム",
      "arcade",
      "レバーで回転 → 左から停止（ナビが出たら数字順）",
    ) +
    arrow("練習へ") +
    scene("練習・楽曲チャレンジ", "rehearsal") +
    arrow("クリア", "↩ 通常ゲームへ戻ることも") +
    '<div class="flow-pair">' +
    scene("セッション", "session") +
    scene("超セッション", "session", "成功期待度アップ") +
    "</div>" +
    arrow("成功", "↩ 失敗で通常ゲームへ") +
    scene("プロローグBONUS", "prologue-sing", "100枚") +
    arrow("消化後") +
    '<section class="flow-rush"><h4>ライブRUSH</h4>' +
    scene("初回ST", "rush-drum", "20G") +
    arrow("ボーナス当選", "↩ 駆け抜けで通常ゲームへ") +
    scene("前半ST", "rush-band", "50G") +
    arrow("前半ST終了") +
    scene("アンコールST", "st-duet", "10G") +
    '<p class="flow-repeat">↻ ボーナス後はSTへ</p></section>' +
    arrow("1,000pt到達がチャンス") +
    scene("和楽器セッション", "wagakki") +
    arrow("成功") +
    scene("上位ライブ", "wagakki-win") +
    "</div>"
  );
}
