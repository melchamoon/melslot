import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { showDrive } from "./drive.ts";
import { gameZone } from "./engine/zone.ts";
import { soundtrack } from "./audio.ts";
import { tracks } from "./tracks.ts";
import { latest } from "./engine/results.ts";
import { level, parts } from "./engine/rush.ts";
import { symbolSource } from "./symbols.ts";
import { asset } from "./files.ts";
import { cues as cityCues, place, hasUnread } from "./story.ts";
const screen = element(".lcd");
const cabinet = element("main");
const lamps = [...screen.querySelectorAll<HTMLElement>("[data-part]")];
const meter = $("points");
const hold = $("hold");
for (let i = 0; i < 4; i++) {
  const image = new Image();
  image.src = symbolSource([6, 2, 4, 7][i]);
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
  chance: [
    "袖まで聴こえてるよ。",
    "ステージ、空いたみたい！",
    "一拍、待ってからね。",
    "静かに……カウントだ。",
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
  const zone = gameZone(s);
  const track = soundtrack(s);
  cabinet.dataset.mode = s.mode;
  cabinet.dataset.zone = zone;
  if (cabinet.dataset.music !== track) {
    cabinet.dataset.music = track;
    cabinet.style.setProperty("--beat", 60000 / tracks[track][1] + "ms");
  }
  showRush(s);
  cabinet.dataset.track = s.track;
  cabinet.dataset.upper = String(s.upper);
  cabinet.dataset.cue = s.cue?.track || "";
  const stamp = $("stamp");
  stamp.textContent =
    s.mode === "normal" && s.stamps !== null ? "♪ " + s.stamps + " / 12" : "";
  const location = place(s);
  cabinet.dataset.location = s.mode === "normal" ? location : "";
  const cues =
    zone === "chance"
      ? lines.chance
      : zone === "at"
        ? s.track === "drum"
          ? lines.drumRush
          : lines.rush
        : s.mode === "normal"
          ? location === "night"
            ? lines.normal
            : cityCues[location]
          : s.mode === "extra"
            ? lines.cz
            : lines[s.mode];
  $("menu").classList.toggle("unread", hasUnread(s));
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
    else if (s.mode === "legend") text = lines.legend[7 - s.left];
    else if (s.mode === "cz") text = cues[8 - s.left];
    else if (s.mode === "extra") text = extraLines[10 - s.left];
    else if (s.mode === "rush" && s.left <= 10) text = "ラストフレーズ！";
    else if (zone !== "normal" || s.games % 4 === 0)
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
const results = ["session", "encore", "rooftop"];
function showRecap(s: GameState) {
  if (s.mode !== "normal") {
    const expected = s.upper ? 2 : s.mode === "cz" || !s.chain ? 0 : 1;
    if (readyArt !== expected) {
      readyArt = expected;
      const still = new Image();
      still.src = asset("assets/" + results[expected] + ".jpg");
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
