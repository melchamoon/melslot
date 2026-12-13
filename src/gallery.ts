import { $, element } from "./dom.ts";
import type { Track } from "./tracks.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { members, board } from "./skill-board.ts";
import { session } from "./session.ts";
import { cast } from "./cast.ts";
import { asset } from "./files.ts";
import { chapters, chapterIndex } from "./story.ts";
import { isInstrument } from "./chart.ts";
import { clips, isClip } from "./collection.ts";
import { tracks, isTrack } from "./tracks.ts";
import { playMovie } from "./show.ts";
import {
  speak,
  stopVoice,
  levels,
  unlock,
  syncSound,
  soundtrack,
} from "./audio.ts";
export function gallery(
  s: GameState,
  dialog: Dialog,
  save: Action,
  sound: boolean,
) {
  let unlocked = chapterIndex(s);
  const sections = [
    ["stories", "物語", list],
    ["theater", "演出図鑑", theater],
    ["musicroom", "楽曲", soundRoom],
    ["cast", "ボイス", voiceRoom],
  ] as const;
  function tabs(current: (typeof sections)[number][0]) {
    return (
      '<nav class="library" aria-label="コレクション">' +
      sections
        .map(
          ([id, label]) =>
            '<button id="' +
            id +
            '" ' +
            (id === current ? 'aria-current="page"' : "") +
            ">" +
            label +
            "</button>",
        )
        .join("") +
      "</nav>"
    );
  }
  function wire() {
    for (const [id, , render] of sections)
      $(id).onclick = () => {
        syncSound(sound, s);
        render();
      };
  }
  function theater() {
    stopVoice();
    dialog(
      "演出図鑑　" +
        Object.keys(s.movies).length +
        " / " +
        Object.keys(clips).length,
      tabs("theater") +
        '<div class="shelf">' +
        Object.entries(clips)
          .map(([key, [title, hint]]) => {
            const count = isClip(key) ? s.movies[key] : 0;
            return (
              '<button class="movie" data-clip="' +
              key +
              '" ' +
              (count ? "" : "disabled") +
              '><img alt="" src="' +
              asset("posters/" + key + ".jpg") +
              '"><b>' +
              title +
              "</b><small>" +
              (count ? "▶　出現 " + count.toLocaleString() + " 回" : hint) +
              "</small></button>"
            );
          })
          .join("") +
        "</div><p>遊技で出現した動画を何度でも再生できます。強制フラグでも解禁されます。</p>",
    );
    wire();
    for (const btn of document.querySelectorAll<HTMLElement>(".movie:enabled"))
      btn.onclick = () => screening(btn.dataset.clip);
  }
  function screening(key: string | undefined) {
    if (key !== "opening" && !isClip(key)) return;
    const intro = key === "opening";
    if (!intro && !s.movies[key]) return;
    dialog(
      intro ? "ふたりで、金ネーム！" : clips[key][0],
      '<div class="preview"><img alt="" src="' +
        asset("posters/" + key + ".jpg") +
        '"><video id="screening" aria-label="収録映像" playsinline muted hidden></video></div>' +
        (intro || key === "legend" || key === "finale"
          ? '<div id="caption"></div>'
          : "") +
        '<div class="pager"><button id="back">一覧へ</button><button class="primary" id="again">もう一度</button></div>',
    );
    const again = $("again");
    const screen = $("screening");
    const back = $("back");
    back.onclick = () => {
      if (intro) {
        list();
        $("opening").focus();
        return;
      }
      theater();
      element(HTMLButtonElement, '[data-clip="' + key + '"]').focus();
    };
    again.onclick = () => {
      again.disabled = true;
      unlock(sound, s);
      playMovie(
        key,
        () => {
          again.disabled = false;
          document.getElementById("caption")?.replaceChildren();
          syncSound(sound, s);
        },
        screen,
      );
    };
    again.click();
  }
  function voiceRoom() {
    cast(s, sound, (title, html) => dialog(title, tabs("cast") + html));
    wire();
  }
  let selected = soundtrack(s);
  function soundRoom() {
    stopVoice();
    const enabled = sound && levels.music > 0;
    dialog(
      "サウンドルーム",
      tabs("musicroom") +
        members(s) +
        "<p>" +
        (enabled
          ? "好きな曲を選んで、ドラムかギターで演奏しよう。"
          : "試聴するにはサウンドとBGMをオンにしてください。") +
        "</p>" +
        Object.entries(tracks)
          .map(
            ([id, [title, bpm, label, jacket]]) =>
              '<button class="track" data-track="' +
              id +
              '" ' +
              (enabled ? "" : "disabled") +
              '><img src="' +
              asset("assets/" + jacket + ".jpg") +
              '" alt=""><span><small>' +
              label +
              "　BPM " +
              bpm +
              "</small>" +
              title +
              '</span><i aria-hidden="true"></i></button>',
          )
          .join("") +
        '<button id="jamConfig" class="primary" ' +
        (enabled ? "" : "disabled") +
        ">この曲を演奏する</button>" +
        '<p class="credits">めるちゃも SLOT　Original Soundtrack</p>',
    );
    wire();
    for (const btn of document.querySelectorAll<HTMLElement>("[data-book]"))
      btn.onclick = () => {
        if (!isInstrument(btn.dataset.book)) return;
        board(
          s,
          btn.dataset.book,
          dialog,
          soundRoom,
          !enabled
            ? null
            : (id, part, course) => {
                selected = id;
                session(s, id, dialog, save, soundRoom, part, course);
              },
        );
      };
    const tracksList = document.querySelectorAll<HTMLElement>(".track");
    function play(id: Track) {
      if (!enabled) return;
      selected = id;
      $("jamConfig").textContent = tracks[id][0] + " を演奏";
      for (const btn of tracksList)
        btn.setAttribute("aria-pressed", String(btn.dataset.track === id));
      unlock(sound, id);
    }
    for (const btn of tracksList)
      btn.onclick = () => {
        if (isTrack(btn.dataset.track)) play(btn.dataset.track);
      };
    play(selected);
    $("jamConfig").onclick = () =>
      session(s, selected, dialog, save, soundRoom);
  }
  function read(i: number) {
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
        (i === 7 && sound && levels.music
          ? '<button id="playChapter">この曲を演奏</button>'
          : "") +
        (i < unlocked
          ? '<button class="primary" id="forward">次の話へ</button>'
          : "") +
        "</div>",
    );
    element(HTMLButtonElement, "#listen").onclick = () => {
      unlock(sound, s);
      void speak("chapter" + i);
    };
    const playChapter =
      document.querySelector<HTMLButtonElement>("#playChapter");
    if (playChapter)
      playChapter.onclick = () => {
        selected = "legend";
        session(s, selected, dialog, save, soundRoom);
      };
    element(HTMLButtonElement, "#back").onclick = list;
    if (i < unlocked)
      element(HTMLButtonElement, "#forward").onclick = () => read(i + 1);
  }
  function list() {
    unlocked = chapterIndex(s);
    stopVoice();
    dialog(
      "金ネームへの道　" + (unlocked + 1) + " / " + chapters.length,
      tabs("stories") +
        '<button id="opening"><img alt="" src="' +
        asset("posters/opening.jpg") +
        '"><span><b>▶ OPENING　0:16</b>ふたりで、金ネーム！</span></button>' +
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
    wire();
    $("opening").onclick = () => screening("opening");
    document
      .querySelectorAll<HTMLElement>(".chapter")
      .forEach((btn, i) => (btn.onclick = () => read(i)));
  }
  list();
}
