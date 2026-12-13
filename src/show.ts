import { $, element } from "./dom.ts";
import type { Track } from "./tracks.ts";
import type { Action } from "./dom.ts";
import type { Clip, GameState } from "./engine/types.ts";
import { isVoice, cues as voices } from "./dialogue.ts";
import { showDrive } from "./drive.ts";
import { latest } from "./engine/results.ts";
import { level, parts } from "./engine/rush.ts";
import { symbols } from "./engine/game.ts";
import { asset } from "./files.ts";
import { movieScore, chime, syncFilmTrack, speak, stopVoice } from "./audio.ts";
import { cues as cityCues, place, chapterIndex } from "./story.ts";
// The movie never owns game state. A missing codec, skipped clip or reload
// must leave exactly the same result on the cabinet.
const screen = element(".lcd");
const lcdFilm = element(HTMLVideoElement, ".lcd > video");
let film = lcdFilm;
const cabinet = element("main");
const lamps = [...screen.querySelectorAll<HTMLElement>("[data-part]")];
const meter = $("points");
const hold = $("hold");
for (let i = 0; i < 4; i++) {
  const image = new Image();
  image.src = asset("assets/reels/" + symbols[[6, 2, 4, 5][i]] + ".png");
  image.alt = "";
  lamps[i].replaceChildren(image);
}
function showRush(s: GameState) {
  const active = !s.legend && ["rush", "bonus"].includes(s.mode);
  $("skills").hidden = !active;
  meter.hidden = !active;
  hold.hidden = !s.hold;
  if (!active) return;
  element("i", meter).style.width = Math.min(100, s.points / 10) + "%";
  meter.classList.toggle("full", s.points >= 1000);
  for (let i = 0; i < lamps.length; i++) {
    const value = i < 4 ? level(s, i) : s.doubleNext ? 2 : 0;
    const el = lamps[i];
    if (el.dataset.level !== String(value)) {
      el.dataset.level = String(value);
      el.title = i < 4 ? parts[i] + " Lv." + value : "次回ダブル以上";
      el.setAttribute("aria-label", el.title);
    }
  }
  if (s.hold) hold.textContent = "HOLD  ×" + s.hold.left;
}
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let finish: Action | null,
  suspended = false,
  watchdog: ReturnType<typeof setTimeout>,
  cueFrame: number,
  premium = false;
type MovieCues = [number, string][];
const filmTracks: Partial<Record<Clip | "opening", Track>> = {
  legend: "legend",
  opening: "normal",
  finale: "finale",
};
const scores: Partial<Record<Clip | "opening", MovieCues>> = {
  finale: [
    [1.03, "firework"],
    [2.81, "likeLast"],
    [5.61, "lastCrash"],
    [8.57, "tomorrow"],
    [10.035, "countTogether"],
    [10.88, "parade"],
    [11.21, "award"],
  ],
  opening: [
    [0.13, "day"],
    [2.2, "chapter0"],
    [4.46, "drum"],
    [6.8, "guitar"],
    [8.56, "feel"],
    [11, "ready"],
    [12.45, "duo"],
    [14.16, "award"],
  ],
  legend: [
    [0.06, "signal"],
    [2.19, "answer"],
    [8.32, "award"],
    [8.41, "legend"],
  ],
  countdown: [
    [0, "freeze"],
    [0.5, "tick"],
    [1.5, "tick"],
    [2.5, "tick"],
    [3.5, "downbeat"],
  ],
  double: [[1, "award"]],
  episode: [
    [2.33, "fill"],
    [3.52, "award"],
  ],
  blue: [
    [0.82, "bend"],
    [1.45, "fill"],
    [2.61, "award"],
  ],
  premium: [
    [0, "freeze"],
    [1.64, "intro"],
    [2.51, "fill"],
    [3.71, "downbeat"],
    [5.26, "fill"],
  ],
};
function scoreMovie(cues: MovieCues) {
  const caption = film.id === "screening" && document.getElementById("caption");
  let until = 0;
  function line(cue: string, time: number) {
    if (!caption || !isVoice(cue)) return;
    const [, duration, who, words] = voices[cue];
    const actor = document.createElement("b");
    actor.dataset.voice = who;
    actor.textContent =
      who === "M" ? "めるちゃも" : who === "N" ? "ナギ" : "ふたり";
    caption.replaceChildren(actor, words);
    until = time + duration + 0.13;
  }
  let cursor = 0;
  function follow() {
    const time = film.currentTime;
    if (caption && time > until && caption.childElementCount)
      caption.replaceChildren();
    while (cursor < cues.length && time >= cues[cursor][0]) {
      const cue = cues[cursor++][1];
      if (cue === "intro" || cue === "downbeat")
        cabinet.classList.remove("freeze");
      if (cue === "downbeat" || cue === "award")
        cabinet.classList.add("rainbow");
      if (time - cues[cursor - 1][0] < 0.32) {
        if (Object.hasOwn(voices, cue)) {
          void speak(cue);
          line(cue, time);
        } else movieScore(cue);
      }
    }
    if (cursor < cues.length || (caption && time < until))
      cueFrame = requestAnimationFrame(follow);
  }
  cueFrame = requestAnimationFrame(follow);
}
export function showing() {
  return !!finish;
}
// Preserve the cut when the phone is locked. While a film is suspended
// it owns neither a timeout nor the next queued spin.
export function resumeFilmScore() {
  if (finish && !document.hidden && !film.paused)
    film.onplaying?.(new Event("playing"));
}
export function filmVisibility() {
  if (!finish) return;
  if (document.hidden) {
    suspended = true;
    clearTimeout(watchdog);
    film.pause();
  } else if (suspended) {
    const current = finish;
    suspended = false;
    watchdog = setTimeout(endMovie, 21000);
    film.play().catch(() => {
      if (finish === current && !suspended) endMovie();
    });
  }
}
export function endMovie() {
  if (!finish) return;
  const done = finish;
  finish = null;
  suspended = false;
  clearTimeout(watchdog);
  if (film.onplaying) stopVoice();
  film.onplaying = null;
  film.pause();
  film.hidden = true;
  cancelAnimationFrame(cueFrame);
  if (premium) movieScore("end");
  premium = false;
  cabinet.classList.remove("rainbow", "freeze");
  done();
}
export function playMovie(
  clip: Clip | "opening",
  done: Action,
  player = lcdFilm,
) {
  if (!clip) return;
  if (motion.matches && player === lcdFilm) {
    chime(clip);
    return;
  }
  endMovie();
  film = player;
  const current = () => done();
  film.onended =
    film.onerror =
    film.onclick =
      () => {
        if (finish === current) endMovie();
      };
  finish = current;
  const track = filmTracks[clip];
  if (track)
    film.onplaying = () => syncFilmTrack(film, () => finish === current, track);
  premium = clip === "premium" || clip === "countdown";
  if (premium) cabinet.classList.add("freeze");
  else if (!track) chime(clip);
  if (scores[clip]) scoreMovie(scores[clip]);
  film.hidden = false;
  film.src = asset("assets/" + clip + ".mp4");
  cabinet.classList.toggle(
    "rainbow",
    ["live", "bonus", "encore"].includes(clip),
  );
  watchdog = setTimeout(
    endMovie,
    clip === "opening" || clip === "finale"
      ? 21000
      : premium || clip === "legend"
        ? 14500
        : 8000,
  );
  film.play().catch(() => {
    if (finish === current && !suspended) endMovie();
  });
}
const extraLines = [
  "照明、もう一度！",
  "ピックを握って…",
  "ダウンから入ろう！",
  "オルタ、加速っ！",
  "ギター、届いてる？",
  "ドラム、返事して！",
  "シンバルに合わせて！",
  "ラストのオルタ！",
  "あと2小節…",
  "ワイリングで決めるっ！",
];
const lines = {
  normal: [
    "スネアの位置、もう少し上かな？",
    "スティック回して、いくよっ！",
    "今日は裏バスの練習から！",
    "ギターの音、聴こえてる？",
    "ハイハット、刻んでいこう！",
    "次の曲はツーバスだよ！",
    "オルタ、きれいに決めたいな。",
    "目指せ、金ネーム！",
  ],
  cz: [
    "8小節、息を合わせて！",
    "タム回し、決まった！",
    "ギター、入って！",
    "一緒にサビまで！",
    "フレーズ、つなげよう！",
    "もう一度フィルイン！",
    "ラストの連打！",
    "最後の一音、届け！",
  ],
  legend: [
    "ふたりのシグナル！",
    "一音ずつ、重ねよう！",
    "リザルトまでつなげて！",
    "タム回し、せーの！",
    "同時押しで決めて！",
    "ピック、上げて！",
    "ラスト、ふたりで！",
  ],
  drumRush: [
    "四つ打ちから始めよっ！",
    "ライドに切り替えるよ！",
    "バスの連打、ついてきて！",
    "スネアからタムへ！",
    "シンバル、思い切り！",
  ],
  rush: [
    "ギターソロ、いっくよー！",
    "ピッキング、もっと速く！",
    "ロングノーツ、伸ばして！",
    "ワイリング、決めるよ！",
    "歓声、もっと聞かせて！",
  ],
  bonus: [
    "フルコンボ達成！",
    "まだまだ鳴らせるよね？",
    "みんなの声、届いたよ！",
    "次の曲も一緒に！",
  ],
};
function showAttack(s: GameState) {
  const attack = $("attack");
  attack.hidden = !s.attack;
  cabinet.classList.toggle(
    "two-lines",
    !s.spin &&
      ["double", "episode"].includes(s.bonusType) &&
      s.centers.every((n) => n === 0) &&
      s.mode === "bonus",
  );
  if (!s.attack) {
    attack.removeAttribute("data-current");
    return;
  }
  const { kind, step, notes } = s.attack;
  if (attack.dataset.current === kind + step) return;
  attack.dataset.current = kind + step;
  attack.dataset.kind = kind;
  const blue = kind === "blue";
  $("riff").textContent = blue
    ? "SOLO ATTACK　" + step + " / 7"
    : kind === "double"
      ? "DUET ATTACK"
      : "EXTRA TRACK";
  const mark = $("note");
  mark.textContent = step
    ? "＋" + notes[step - 1] + " 枚"
    : blue
      ? "7音で決めろ！"
      : "一撃で決めろ！";
  if (!motion.matches && step)
    mark.animate([{ transform: "scale(1.45)" }, { transform: "scale(1)" }], {
      duration: 210,
      easing: "ease-out",
    });
  const chords = $("chords");
  chords.replaceChildren();
  if (blue) {
    for (let i = 0; i < notes.length; i++) {
      const key = document.createElement("i");
      key.textContent = i < step ? String(notes[i]) : "♪";
      if (i < step) key.className = "lit";
      if (i === step) key.className = "next";
      chords.append(key);
    }
  }
  $("prompt").textContent = blue ? "PUSH　連打！" : "PUSH";
}
export function setScene(s: GameState) {
  showAttack(s);
  showDrive(s);
  showRecap(s);
  showPhrase(s);
  cabinet.dataset.mode = s.mode;
  showRush(s);
  cabinet.dataset.track = s.track;
  cabinet.dataset.upper = String(s.upper);
  cabinet.dataset.cue = s.cue?.track || "";
  const stamp = $("stamp");
  stamp.textContent =
    s.mode === "normal" && s.stamps !== null ? "♪ " + s.stamps + " / 12" : "";
  cabinet.classList.toggle(
    "win",
    !s.spin && s.centers.every((n) => n === s.centers[0]) && s.games > 0,
  );
  const active = s.spin?.stopped.length || 0;
  const location = place(s);
  cabinet.dataset.location = s.mode === "normal" ? location : "";
  const cues =
    s.mode === "normal"
      ? location === "night"
        ? lines.normal
        : cityCues[location]
      : s.mode === "rush" && s.track === "drum"
        ? lines.drumRush
        : s.mode === "extra"
          ? lines.cz
          : lines[s.mode];
  const chapter = chapterIndex(s);
  $("story").classList.toggle(
    "unread",
    chapter > 0 && chapter > (s.read ?? -1),
  );
  let text = "";
  if (s.spin) {
    if (s.cue)
      text = {
        drum: ["シンバルを決めて！", "タムを回して！", "スネアから入ろう！"],
        guitar: ["ワイリング！", "オルタで刻んで！", "ギターソロ、お願い！"],
        duo: ["ラスト、せーの！", "二人でサビへ！", "ナギ、準備いい？"],
      }[s.cue.track][s.cue.left - 1];
    else if (s.hold)
      text =
        s.hold.left === 2 ? "ロングノーツをつなげ！" : "最後の一音、決めて！";
    else if (s.spin.nav) text = "数字の順に叩いて！";
    else if (s.spin.event === "premium") text = "……音が消えた？";
    else if (
      active === 2 &&
      s.centers[s.spin.stopped[0]] === s.centers[s.spin.stopped[1]]
    )
      text = "ラストノーツ！";
    else if (s.mode === "legend") text = lines.legend[7 - s.left];
    else if (s.mode === "cz") text = cues[8 - s.left];
    else if (s.mode === "extra") text = extraLines[10 - s.left];
    else if (s.mode === "rush" && s.left <= 10) text = "ラストフレーズ！";
    else if (s.mode !== "normal" || s.games % 4 === 0)
      text = cues[Math.floor(s.games / 4) % cues.length];
  } else if (!s.message && s.games && s.games % 5 === 0)
    text = cues[s.games % cues.length];
  element(".lyric", screen).textContent = text;
  element(".mini", screen).textContent =
    !s.legend && (s.mode === "rush" || s.mode === "bonus")
      ? s.chain + "連　" + s.points + " pt"
      : "";
  const result = $("event");
  if (result.textContent !== s.message) result.textContent = s.message;
  result.classList.toggle("small", !!s.pay || s.replay);
}

const phrase = $("phrase");
function showPhrase(s: GameState) {
  const length = s.mode === "extra" ? 10 : s.mode === "cz" ? 8 : 0;
  phrase.hidden = !length;
  if (!length) return;
  phrase.dataset.difficulty =
    length === 10 ? "extra" : s.high ? "high" : "normal";
  phrase.setAttribute(
    "aria-label",
    "全" + length + "小節のうち" + (length - s.left) + "小節クリア",
  );
  if (phrase.children.length !== length) {
    phrase.replaceChildren();
    for (let n = 0; n < length; n++) phrase.append(document.createElement("i"));
  }
  for (let i = 0; i < length; i++) {
    const offset = i - (length - s.left);
    phrase.children[i].className =
      offset === 0 ? "playing" : offset < 0 ? "past" : "";
  }
  phrase.classList.toggle("last", s.left === 1);
}
const recap = $("recap");
let readyArt = -1;
function showRecap(s: GameState) {
  if (s.mode !== "normal") {
    const expected = s.upper ? 2 : s.mode === "cz" || !s.chain ? 0 : 1;
    if (readyArt !== expected) {
      readyArt = expected;
      const still = new Image();
      still.src = asset("assets/finale" + expected + ".jpg");
    }
  }
  const run = latest(s);
  const retry = s.retry && !s.spin && !s.bet && s.mode === "normal";
  recap.hidden = !(run || retry);
  if (recap.hidden) {
    recap.removeAttribute("data-id");
    return;
  }
  const id = run ? JSON.stringify(run) : "retry";
  if (recap.dataset.id === id) return;
  recap.dataset.id = id;
  const tier = run?.upper ? 2 : run?.chain ? 1 : 0;
  recap.dataset.tier = String(tier);
  const set = (name: string, text: string) => ($(name).textContent = text);
  set(
    "tourName",
    retry ? "SESSION" : tier === 2 ? "EXTRA LIVE" : "LIVE RESULT",
  );
  set(
    "tourValue",
    retry || !run ? "RETRY" : run.paid.toLocaleString("ja-JP") + " 枚",
  );
  set(
    "tourChain",
    retry || !run
      ? "あと一音…"
      : (run.games == null ? "" : run.games + " G　") +
          (run.chain ? run.chain + " 連" : "初回のみ"),
  );
  set(
    "tourDiff",
    run?.net != null
      ? "差枚 " +
          (run.net > 0 ? "+" : "") +
          run.net.toLocaleString("ja-JP") +
          " 枚"
      : "",
  );
  const text =
    retry || !run
      ? "また、あの曲から始めよう。"
      : run.longest >= 10
        ? "MAX COMBO　" + run.longest
        : tier === 2
          ? "今日の音、きっと忘れない！"
          : tier === 1
            ? "今日のベストショットだね！"
            : "雨、あがりそうだよ。";
  set("tourLine", text);
  recap.classList.toggle("record", !!run?.best && s.at > 1);
}
