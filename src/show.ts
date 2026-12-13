import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { showTicket } from "./stamp-ticket.ts";
import { showDrive } from "./drive.ts";
import { showGifts, lampImage } from "./gift-view.ts";
import { gameZone } from "./engine/zone.ts";
import { playSample, stopSample } from "./audio.ts";
import { showing } from "./movie.ts";
import { musicPlan } from "./zone-music.ts";
import { latest } from "./engine/results.ts";
import { level, parts } from "./engine/rush.ts";
import { asset } from "./files.ts";
import { playLine } from "./play-lines.ts";
import { shotFor } from "./cue-shot.ts";
import { showCueShot } from "./cue-shots.ts";
import { showJudge } from "./judge-view.ts";
import { showStory } from "./st-story-view.ts";
import { playingResult, rememberVerdict } from "./verdict-still.ts";
import { say } from "./portrait.ts";
import { practiceDisplay } from "./engine/practice.ts";
import { displayPractice } from "./practice-scene.ts";
import { screenPlace, hasUnread } from "./story.ts";
const screen = element(".lcd");
const cabinet = element("main");
const lamps = [...screen.querySelectorAll<HTMLElement>("[data-part]")];
const meter = $("points");
const limit = Number(meter.getAttribute("aria-valuemax"));
const fill = element("i", meter);
const valueLabel = element("b", meter);
for (let i = 0; i < 4; i++) {
  lamps[i].replaceChildren(lampImage(i));
}
function showRush(s: GameState, settled: GameState, judge: boolean) {
  const active = !s.legend && ["rush", "bonus"].includes(s.mode);
  const collecting =
    s.mode === "bonus" && s.bonusType !== "opening" && !s.legend;
  // Open earned boxes at payout while the outgoing stage is still held.
  showGifts(settled, !judge && collecting && !settled.scene);
  $("skills").hidden =
    !active || collecting || judge || settled.bonusNotice?.kind === "judge";
  meter.hidden = !active || !!playingResult(settled);
  if (!active) return;
  const points = Math.min(s.points, limit);
  fill.style.width = (points * 100) / limit + "%";
  meter.classList.toggle("full", points === limit);
  meter.setAttribute("aria-valuenow", String(points));
  meter.setAttribute(
    "aria-valuetext",
    limit + "ポイント中" + points + "ポイント",
  );
  valueLabel.textContent = points + "/" + limit + " pt";
  for (let i = 0; i < lamps.length; i++) {
    const value = i < 4 ? level(s, i) : s.doubleNext ? 2 : 0;
    const el = lamps[i];
    if (el.dataset.level !== String(value)) {
      el.dataset.level = String(value);
      const label =
        i < 4
          ? parts[i] + " Lv." + value
          : s.doubleNext
            ? "次回ダブル以上"
            : "ダブル消灯";
      el.setAttribute("aria-label", label);
    }
  }
}
const motion = matchMedia("(prefers-reduced-motion: reduce)");
function showAttack(s: GameState, hidden: boolean) {
  const attack = $("attack");
  attack.hidden = hidden || !s.attack;
  if (hidden || !s.attack) {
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
    : "EXTRA TRACK";
  const mark = $("note");
  mark.textContent = step
    ? "＋" + notes[step - 1] + " 枚"
    : blue
      ? "7音で決めろ！"
      : "一撃で決めろ！";
  if (!motion.matches && step)
    mark.animate(
      [
        { scale: "1.13", opacity: 0.72 },
        { scale: "1", opacity: 1 },
      ],
      {
        duration: 210,
        easing: "ease-out",
      },
    );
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
// A load, settings change or repaint can put words on screen without
// advancing the reels. Only a new line reached in play gets a sound.
let lastGame: GameState | undefined;
let lastStop: number | undefined;
function showExchange(s: GameState, aligning: boolean, game: GameState) {
  const step = aligning ? -1 : (s.spin?.stopped.length ?? 3);
  const advanced = game === lastGame && lastStop !== step;
  const visible = !$("panel").open && !document.hidden;
  lastGame = game;
  lastStop = step;
  const lyric = element(".lyric", screen);
  // Keep navigation and the next exchange in step with the stop buttons.
  const { text, speaker, strong, park } =
    aligning || !$("lock").hidden
      ? { text: "", speaker: "" as const, strong: false, park: undefined }
      : playLine(s);
  const changed = lyric.textContent !== text || speaker !== lyric.dataset.actor;
  if (changed) {
    lyric.dataset.actor = speaker;
    say(lyric, speaker, text, advanced && visible && !showing());
  }
  lyric.classList.toggle("emphasis", strong);
  if (park) lyric.dataset.park = park;
  else delete lyric.dataset.park;
  const cut =
    visible &&
    recap.hidden &&
    !showing() &&
    s.mode === "normal" &&
    !cabinet.hasAttribute("data-calm");
  showCueShot(
    screen,
    cut ? shotFor({ text, speaker, park }, step) : undefined,
    advanced && changed,
  );
  // Film dialogue has its own clock, including the gallery player.
  if (showing()) return;
  if (!speaker || !visible || !recap.hidden || (changed && !advanced))
    stopSample("dialogue");
  else if (changed) playSample("dialogue");
}
export function setScene(
  s: GameState,
  aligning: boolean,
  settled = s,
  auto = false,
) {
  cabinet.toggleAttribute("data-calm", auto || settled.moviesMode !== "all");
  const judge = showJudge(settled, aligning);
  showAttack(s, aligning || !!settled.verdict || judge);
  showDrive(s);
  showRecap(settled);
  showPhrase(s, !!playingResult(settled));
  const zone = gameZone(s);
  const { track, bpm } = musicPlan(s);
  cabinet.dataset.mode = s.mode;
  cabinet.dataset.zone = zone;
  cabinet.dataset.music = track;
  const beatMs = 60000 / bpm + "ms";
  if (cabinet.style.getPropertyValue("--beat") !== beatMs)
    cabinet.style.setProperty("--beat", beatMs);
  showRush(s, settled, judge);
  showStory(settled, aligning);
  cabinet.dataset.track = s.track;
  cabinet.dataset.upper = String(s.upper);
  displayPractice(cabinet, s);
  cabinet.dataset.cue =
    cabinet.dataset.practice === "song" ? practiceDisplay(s)?.track || "" : "";
  showTicket(s, settled, aligning);
  const location = screenPlace(s);
  cabinet.dataset.location = s.mode === "normal" ? location : "";
  rememberVerdict(settled, screen);
  $("menu").classList.toggle("unread", hasUnread(s));
  const judging = judge || !!settled.verdict || !!playingResult(settled);
  $("greenRoom").hidden = location !== "green-room" || aligning || judging;
  showExchange(s, aligning || judging, settled);
  const result = $("event");
  const message = s.cue || judging || s.hold || aligning ? "" : s.message;
  if (result.textContent !== message) result.textContent = message;
  result.classList.toggle("small", !!s.pay || s.replay);
}

const phrase = $("phrase");
function showPhrase(s: GameState, covered: boolean) {
  const length = s.mode === "extra" ? 10 : s.mode === "cz" ? 8 : 0;
  phrase.hidden = covered || !length || !$("suspense").hidden;
  if (phrase.hidden) return;
  phrase.dataset.difficulty =
    length === 10 ? "extra" : s.high ? "high" : "normal";
  phrase.setAttribute(
    "aria-label",
    "全" + length + "小節のうち" + (length - s.left) + "小節終了",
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
  const covered = s.verdict || playingResult(s);
  const run = covered ? null : latest(s);
  const retry = !covered && s.retry && !s.spin && s.mode === "normal";
  recap.hidden = !(run || retry);
  if (recap.hidden) {
    recap.removeAttribute("data-id");
    return;
  }
  const id = run ? JSON.stringify(run) : "retry";
  if (recap.dataset.id === id) return;
  recap.dataset.id = id;
  recap.classList.toggle("failed", retry);
  const tier = run?.upper ? 2 : run?.chain ? 1 : 0;
  recap.dataset.tier = String(tier);
  const set = (name: string, text: string) => ($(name).textContent = text);
  set(
    "tourName",
    retry ? "SESSION RESULT" : tier === 2 ? "EXTRA LIVE" : "LIVE RESULT",
  );
  set(
    "tourValue",
    retry || !run ? "セッション失敗" : run.paid.toLocaleString("ja-JP") + " 枚",
  );
  set(
    "tourChain",
    retry || !run
      ? "通常ステージへ"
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
      ? "最後の一音、ずれちゃったね。"
      : tier === 2
        ? "今日の音、きっと忘れない！"
        : tier === 1
          ? "今日のベストショットだね！"
          : "雨、あがりそうだよ。";
  set("tourLine", text);
  recap.classList.toggle("record", !!run?.best && s.at > 1);
}
