import { asset } from "./files.js";
import { chapters, chapterIndex } from "./story.js";
import { speak, stopVoice, levels, unlock } from "./audio.js";
export function gallery(s, dialog, save, sound) {
  const unlocked = chapterIndex(s);
  function read(i) {
    stopVoice();
    const chapter = chapters[i];
    if (i > unlocked || !chapter) return;
    s.read = Math.max(s.read ?? -1, i);
    save();
    dialog(
      "第" + (i + 1) + "話　" + chapter.title,
      '<img class="cover" src="' +
        asset("assets/" + chapter.image + ".jpg") +
        '" alt="">' +
        '<button id="listen" ' +
        (sound && levels.voice ? "" : "disabled") +
        ">" +
        (sound && levels.voice
          ? "▶　" +
            [
              "めるちゃも",
              "ナギ",
              "ナギ",
              "めるちゃも",
              "ナギ",
              "めるちゃも",
              "ふたり",
            ][i] +
            "のボイス"
          : "ボイスはオフです") +
        "</button>" +
        chapter.body
          .map((line) => '<p class="prose">' + line + "</p>")
          .join("") +
        '<div class="pager"><button id="back">一覧へ</button>' +
        (i < unlocked
          ? '<button class="primary" id="forward">次の話へ</button>'
          : "") +
        "</div>",
    );
    document.querySelector("#listen").onclick = () => {
      unlock(sound, s);
      speak("chapter" + i);
    };
    document.querySelector("#back").onclick = list;
    if (i < unlocked)
      document.querySelector("#forward").onclick = () => read(i + 1);
  }
  function list() {
    stopVoice();
    dialog(
      "金ネームへの道　" + (unlocked + 1) + " / " + chapters.length,
      chapters
        .map(
          (ch, i) =>
            '<button class="chapter" ' +
            (i > unlocked ? "disabled" : "") +
            '><img alt="" src="' +
            asset("assets/" + ch.image + ".jpg") +
            '"><span><small>第' +
            (i + 1) +
            "話</small>" +
            (i > unlocked ? ch.requirement : ch.title) +
            "</span></button>",
        )
        .join(""),
    );
    document
      .querySelectorAll(".chapter")
      .forEach((btn, i) => (btn.onclick = () => read(i)));
  }
  list();
}
