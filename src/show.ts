import { skillParts } from "./engine/skills.ts";
import { livePointLimit } from "./engine/live-points.ts";
import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { showTicket } from "./stamp-ticket.ts";
import { showDrive } from "./drive.ts";
import type { DriveCut } from "./drive-frame.ts";
import { finalGifts, showGifts, lampImage } from "./gift-view.ts";
import { letterMark } from "./letter-marks.ts";
import { pointMeter } from "./point-gain.ts";
import { sceneStage, type SceneStage } from "./scene-stage.ts";
import { playSample, stopSample } from "./audio.ts";
import { showing } from "./movie.ts";
import { sceneMusic } from "./zone-music.ts";
import { showRecap } from "./tour-view.ts";
import { level, parts } from "./engine/rush.ts";
import { playLine } from "./play-lines.ts";
import { shotFor } from "./cue-shot.ts";
import { showCueShot } from "./cue-shots.ts";
import { showJudge } from "./judge-view.ts";
import { showStory } from "./st-story-view.ts";
import { playingResult, rememberVerdict } from "./verdict-still.ts";
import { say } from "./portrait.ts";
import { practiceDisplay } from "./engine/practice.ts";
import { displayPractice } from "./practice-scene.ts";
const screen = element(".lcd");
const cabinet = element("main");
const lamps = [...screen.querySelectorAll<HTMLElement>("[data-part]")];
const meter = $("points");
meter.setAttribute("aria-valuemax", String(livePointLimit));
const fill = element("i", meter);
const valueLabel = element("b", meter);
for (let i = 0; i < skillParts.length; i++) {
  lamps[i].replaceChildren(lampImage(i));
}
lamps[skillParts.length].replaceChildren(letterMark("W"));
function showRush(s: GameState, settled: GameState, judge: boolean) {
  const active = !s.legend && ["rush", "bonus"].includes(s.mode);
  const collecting =
    s.mode === "bonus" && s.bonusType !== "opening" && !s.legend;
  showGifts(
    settled,
    !judge && collecting && (!settled.scene || !!finalGifts(settled)),
  );
  $("skills").hidden =
    !active ||
    s.mode === "bonus" ||
    judge ||
    settled.bonusNotice?.kind === "judge";
  // The prologue awards no points, so it shows neither the meter nor gifts.
  const prologue = s.mode === "bonus" && s.bonusType === "opening";
  meter.hidden = !active || prologue || !!playingResult(settled);
  const total = pointMeter(active ? s.points : 0, livePointLimit);
  if (meter.getAttribute("aria-valuetext") !== total.spoken) {
    fill.style.width = (total.value * 100) / livePointLimit + "%";
    meter.classList.toggle("full", total.full);
    meter.setAttribute("aria-valuenow", String(total.value));
    meter.setAttribute("aria-valuetext", total.spoken);
    valueLabel.textContent = total.label;
  }
  if (!active) return;
  for (let i = 0; i < lamps.length; i++) {
    const value = i < skillParts.length ? level(s, i) : s.doubleNext ? 2 : 0;
    const el = lamps[i];
    if (el.dataset.level !== String(value)) {
      el.dataset.level = String(value);
      const label =
        i < skillParts.length
          ? parts[i] + " Lv." + value
          : s.doubleNext
            ? "次回ダブル以上"
            : "ダブル消灯";
      el.setAttribute("aria-label", label);
    }
  }
}
// A load, settings change or repaint can put words on screen without
// advancing the reels. Only a new line reached in play gets a sound.
let lastGame: GameState | undefined;
let lastStop: number | undefined;
function showExchange(
  s: GameState,
  aligning: boolean,
  game: GameState,
  recapVisible: boolean,
) {
  const step = aligning ? -1 : (s.spin?.stopped.length ?? 3);
  const advanced = game === lastGame && lastStop !== step;
  const visible = !$("panel").open && !document.hidden;
  lastGame = game;
  lastStop = step;
  const lyric = element(".lyric", screen);
  // Keep navigation and the next exchange in step with the stop buttons.
  const { text, speaker, strong, park } = aligning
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
    !recapVisible &&
    !showing() &&
    s.mode === "normal" &&
    !cabinet.hasAttribute("data-calm");
  showCueShot(
    screen,
    cut ? shotFor({ text, speaker, park }, step) : undefined,
    advanced && changed,
  );
  // Film dialogue has its own clock.
  if (showing()) return;
  if (!speaker || !visible || recapVisible || (changed && !advanced))
    stopSample("dialogue");
  else if (changed) playSample("dialogue");
}
let stage: SceneStage | undefined;
export const paintedStage = () => stage;

export function setScene(
  s: GameState,
  { active: aligning, sevenLanded }: { active: boolean; sevenLanded: boolean },
  settled: GameState,
  {
    auto,
    suspense,
    driveCut,
  }: { auto: boolean; suspense: boolean; driveCut?: DriveCut },
) {
  cabinet.toggleAttribute("data-calm", auto);
  const judge = showJudge(settled, aligning, sevenLanded);
  showDrive(s, driveCut);
  const recap = showRecap(settled);
  const cue = practiceDisplay(s);
  const next = sceneStage(s, cue);
  const { zone, location } = next;
  const session = zone === "cz" && !playingResult(settled) && !suspense;
  $("count").classList.toggle("session-last", session && s.left === 1);
  $("stage").classList.toggle(
    "session-high",
    session && s.mode === "cz" && s.high,
  );
  const { track, bpm } = sceneMusic(s);
  cabinet.dataset.mode = next.mode;
  cabinet.dataset.zone = zone;
  if (s.mode === "bonus" && !judge && !playingResult(settled))
    cabinet.dataset.bonus = s.bonusType;
  else delete cabinet.dataset.bonus;
  cabinet.dataset.music = track;
  const beatMs = 60000 / bpm + "ms";
  if (cabinet.style.getPropertyValue("--beat") !== beatMs)
    cabinet.style.setProperty("--beat", beatMs);
  showRush(s, settled, judge);
  showStory(settled, aligning, auto);
  cabinet.dataset.track = next.track;
  cabinet.dataset.upper = String(s.upper);
  displayPractice(cabinet, s, cue);
  cabinet.dataset.practice =
    next.practice === undefined ? "" : String(next.practice);
  cabinet.dataset.cue = next.practice === "song" ? cue?.track || "" : "";
  showTicket(s, settled, aligning);
  cabinet.dataset.location = location;
  rememberVerdict(settled, screen);
  const judging = judge || !!settled.verdict || !!playingResult(settled);
  $("greenRoom").hidden = location !== "green-room" || aligning || judging;
  showExchange(s, aligning || judging, settled, recap);
  const result = $("event");
  const message = s.cue || judging || s.hold || aligning ? "" : s.message;
  if (result.textContent !== message) result.textContent = message;
  result.classList.toggle("small", !!s.pay || s.replay);
  stage = next;
  return recap;
}
