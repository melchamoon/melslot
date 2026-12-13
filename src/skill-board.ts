import { element } from "./dom.ts";
import type { SkillBook } from "./skill.ts";
import type { Track } from "./tracks.ts";
import type { Action, Dialog } from "./dom.ts";
import type { Instrument, GameState } from "./engine/types.ts";
import { tracks, isTrack } from "./tracks.ts";
import { asset } from "./files.ts";
import { courses, rating, instruments, isInstrument } from "./chart.ts";
import { skillBook, formatSkill as fmt } from "./skill.ts";

const people = {
  drum: ["めるちゃも", "DRUM", "practice"],
  guitar: ["ナギ", "GUITAR", "frets"],
};
export function members(s: GameState) {
  return (
    '<div class="members">' +
    instruments
      .map((part) => {
        const { value, tint } = skillBook(s.scores, part);
        const [artist, label] = people[part];
        return (
          '<button data-book="' +
          part +
          '"><span class="nameplate" data-color="' +
          tint +
          '">' +
          artist +
          "</span> <small>" +
          label +
          "　" +
          fmt(value) +
          "</small></button>"
        );
      })
      .join("") +
    "</div>"
  );
}

export function board(
  s: GameState,
  part: Instrument,
  dialog: Dialog,
  back: Action,
  open: ((id: Track, part: Instrument, course: number) => void) | null,
) {
  const book = skillBook(s.scores, part);
  const [artist, label, photo] = people[part];
  const fraction = book.next
    ? (book.value - book.floor) / (book.next - book.floor)
    : 1;
  const next = book.next
    ? book.target + "ネームまで あと " + fmt(book.next - book.value)
    : "最高ランク達成！";
  const line = (r: SkillBook["sets"][number][number]) => {
    const [title, , , file] = tracks[r.id];
    const info = r.score
      ? courses[r.course] +
        "　" +
        fmt(r.lv) +
        "　" +
        rating(r.score) +
        (r.full ? " ・ FC" : "")
      : "未クリア";
    return (
      '<button data-song="' +
      r.id +
      '" data-retry="' +
      r.course +
      '" class="skillSong' +
      (r.active ? " ranked" : "") +
      '"><img src="' +
      asset("assets/" + file + ".jpg") +
      '" alt=""><span>' +
      title +
      "<small>" +
      info +
      "</small></span><strong>" +
      fmt(r.value) +
      "</strong></button>"
    );
  };
  dialog(
    "スキル帳",
    members(s) +
      '<section class="artistCard" data-color="' +
      book.tint +
      '"><img src="' +
      asset("assets/" + photo + ".jpg") +
      '" alt=""><div><small>' +
      label +
      " SKILL　" +
      book.name +
      '</small><b class="nameplate">' +
      artist +
      "</b><strong>" +
      fmt(book.value) +
      '</strong><div class="promotion"><i style="width:' +
      fraction * 100 +
      '%"></i></div><small>' +
      next +
      "</small></div></section>" +
      '<p class="hint">新曲2曲と、定番の上位3曲の合計。色付きの曲が集計対象です。' +
      (open
        ? "曲を選ぶと譜面に移れます。"
        : "演奏にはサウンドとBGMが必要です。") +
      "</p>" +
      book.sets
        .map(
          (set, i) =>
            "<h3>" +
            (i === 0 ? "新曲　2枠" : "定番　3枠") +
            "</h3>" +
            set.map(line).join(""),
        )
        .join("") +
      "<details><summary>スキルの計算</summary><p>ドラムとギターを別々に集計します。60万点以上でクリア。曲ごとに「譜面レベル × 達成率 × 20」が最大の譜面を採用します。スキルは小数第3位以下を切り捨てます。</p>" +
      "<p>金ネームは590.00、虹ネームは680.00で獲得。メダルや抽選に影響しません。</p></details>" +
      '<button id="songSelect" class="primary">選曲へ戻る</button>',
  );
  for (const b of document.querySelectorAll<HTMLElement>("[data-book]")) {
    b.setAttribute("aria-pressed", String(b.dataset.book === part));
    b.onclick = () => {
      if (isInstrument(b.dataset.book))
        board(s, b.dataset.book, dialog, back, open);
    };
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-song]"))
    if (open)
      b.onclick = () => {
        if (isTrack(b.dataset.song))
          open(b.dataset.song, part, Number(b.dataset.retry));
      };
    else b.disabled = true;
  element(HTMLButtonElement, "#songSelect").onclick = back;
}
export function resultSkill(previous: SkillBook, next: SkillBook) {
  const gain = next.value - previous.value;
  return (
    '<p class="rankUp"><b class="nameplate" data-color="' +
    next.tint +
    '">' +
    next.name +
    "</b>　SKILL " +
    fmt(next.value) +
    (gain ? "　<em>+" + fmt(gain) + "</em>" : "") +
    "</p>"
  );
}
