import { asset } from "./files.js";
import { chapters, chapterIndex } from "./story.js";
export function gallery(s, dialog, save) {
  const unlocked = chapterIndex(s);
  function read(i) {
    const chapter = chapters[i];
    if (i > unlocked || !chapter) return;
    s.read = Math.max(s.read ?? -1, i);
    save();
    dialog(
      "第" + (i + 1) + "話　" + chapter.title,
      '<img class="cover" src="' +
        asset("assets/" + chapter.image + ".jpg") +
        '" alt="">' +
        chapter.body
          .map((line) => '<p class="prose">' + line + "</p>")
          .join("") +
        '<div class="pager"><button id="back">一覧へ</button>' +
        (i < unlocked
          ? '<button class="primary" id="forward">次の話へ</button>'
          : "") +
        "</div>",
    );
    document.querySelector("#back").onclick = list;
    if (i < unlocked)
      document.querySelector("#forward").onclick = () => read(i + 1);
  }
  function list() {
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
