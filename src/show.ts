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
import { playLine } from "./play-lines.ts";
import { place, hasUnread } from "./story.ts";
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
  $("menu").classList.toggle("unread", hasUnread(s));
  const lyric = element(".lyric", screen);
  const { text, speaker, strong } = playLine(s);
  if (lyric.textContent !== text) lyric.textContent = text;
  lyric.dataset.actor = speaker;
  lyric.classList.toggle("emphasis", strong);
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
