import { asset } from "./files.ts";
import { driveLabel } from "./engine/bonus-names.ts";
import { rushGames } from "./engine/rush.ts";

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

function arrow(label: string) {
  return (
    '<div class="flow-arrow"><span aria-hidden="true">↓</span>' +
    label +
    "</div>"
  );
}

export function playGuide() {
  return (
    '<div id="howto">' +
    "<h3>基本的なゲームの流れ</h3>" +
    '<section class="flow-normal"><h4>通常ゲーム</h4><div class="flow-pair">' +
    scene("秘密の特訓場", "training-room", "期待度アップ") +
    scene("夜の公園", "night-park", "期待度アップ") +
    "</div></section>" +
    arrow("練習へ") +
    scene("練習・楽曲チャレンジ", "rehearsal") +
    arrow("演奏成功") +
    '<div class="flow-pair">' +
    scene("セッション", "cz-entry") +
    scene("超セッション", "high-entry", "成功期待度アップ") +
    "</div>" +
    arrow("成功") +
    scene("プロローグBONUS", "prologue-sing", "100枚") +
    arrow("消化後") +
    '<section class="flow-rush"><h4>ライブRUSH</h4>' +
    scene(`ライブRUSH ${rushGames.intro}G`, "rush-band") +
    arrow("ボーナス当選") +
    '<div class="flow-pair">' +
    scene(`ギターRUSH ${rushGames.main}G`, "rush-guitar") +
    scene(`ドラムRUSH ${rushGames.main}G`, "rush-drum") +
    "</div>" +
    arrow("終了後") +
    scene(`アンコールRUSH ${rushGames.st}G`, "st-duet") +
    '<p class="flow-repeat"><svg aria-hidden="true" viewBox="0 0 16 16"><path d="M13 7a5 5 0 1 0-1.5 4.6M13 2v5H8"/></svg>' +
    " ボーナス後もライブRUSH継続</p></section>" +
    arrow("1,000pt到達がチャンス") +
    scene("上位セッション", "wa-entry") +
    '<div class="flow-pair"><div>' +
    arrow("成功") +
    scene("上位ライブRUSH", "wa-win") +
    "</div><div>" +
    arrow("一部で") +
    '<figure><div class="flow-mystery">？？？</div>' +
    `<figcaption><strong>${driveLabel}</strong></figcaption></figure>` +
    "</div></div>" +
    "</div>"
  );
}
