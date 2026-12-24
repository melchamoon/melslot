import { paintSkills } from "./gift-reveal.ts";
import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import type { SceneView } from "./scene-view.ts";
import { showTicket } from "./stamp-ticket.ts";
import { showDrive } from "./drive.ts";
import { bonusSkills, finalGifts, showGifts } from "./gift-view.ts";
import { altScenery } from "./scenery.ts";
import { sceneStage, type SceneStage } from "./scene-stage.ts";
import { playSample, stopSample } from "./audio.ts";
import { showing } from "./movie.ts";
import { sceneMusic } from "./zone-music.ts";
import { showRecap } from "./tour-view.ts";
import { type Line, comingArt, playLine } from "./play-lines.ts";
import { shotFor } from "./cue-shot.ts";
import { isDailyShot, showCueShot, warmShots } from "./cue-shots.ts";
import { showJudge } from "./judge-view.ts";
import { showSky } from "./sky/stage.ts";
import { showStory } from "./st-story-view.ts";
import { playingResult, rememberVerdict } from "./verdict-still.ts";
import { say } from "./portrait.ts";
import { practiceDisplay } from "./engine/practice.ts";
import { showOmen } from "./omen-view.ts";
import { showPledge } from "./pledge-view.ts";
import { displayPractice } from "./practice-scene.ts";
const screen = element(".lcd");
const cabinet = element("main");
let lastRushGame: GameState | undefined;
function showRush(s: GameState, settled: GameState, judge: boolean) {
  const active = !s.legend && ["rush", "bonus"].includes(s.mode);
  const collecting =
    s.mode === "bonus" && s.bonusType !== "opening" && !s.legend;
  const row = $("skills");
  const fresh = settled === lastRushGame;
  lastRushGame = settled;
  const hidden = !active || judge || settled.bonusNotice?.kind === "judge";
  if (!fresh || row.hidden !== hidden || cabinet.hasAttribute("data-calm")) {
    row.toggleAttribute(
      "data-enter",
      fresh && !hidden && !cabinet.hasAttribute("data-calm"),
    );
  }
  row.hidden = hidden;
  // The prologue awards no points, so it shows neither the meter nor gifts.
  const prologue = s.mode === "bonus" && s.bonusType === "opening";
  showGifts(settled, {
    points: active ? s.points : 0,
    hidden: !active || prologue || !!playingResult(settled),
    bonus: collecting,
    collecting:
      !judge &&
      (s.mode === "rush"
        ? active
        : collecting &&
          (settled.bonusResult ? !settled.resultBet : !settled.scene)),
  });
  if (!active) return;
  const skills =
    collecting && (settled.mode === "bonus" || finalGifts(settled))
      ? bonusSkills(s)
      : s;
  paintSkills(skills, fresh);
}
// A load, settings change or repaint can put words on screen without
// advancing the reels. Only a new line reached in play gets a sound.
let lastGame: GameState | undefined;
let lastStop: number | undefined;
function showExchange(
  s: SceneView,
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
  const spoken: Line = aligning
    ? { text: "", speaker: "", strong: false }
    : playLine(s);
  const { text, speaker, mood, strong, park, aside } = spoken;
  const changed =
    lyric.textContent !== text ||
    speaker !== lyric.dataset.actor ||
    (mood ?? "") !== lyric.dataset.mood;
  if (changed) {
    lyric.dataset.actor = speaker;
    lyric.dataset.mood = mood ?? "";
    say(lyric, speaker, text, advanced && visible && !showing(), mood);
  }
  // A short reaction inside the same stop. It never waits for an input.
  const reaction = $("aside");
  if (reaction.textContent !== (aside?.text ?? "")) {
    reaction.toggleAttribute("data-arrive", advanced && visible);
    say(reaction, aside?.speaker ?? "", aside?.text ?? "", false, aside?.mood);
  }
  lyric.classList.toggle("emphasis", strong);
  if (park) lyric.dataset.park = park;
  else delete lyric.dataset.park;
  const cut =
    (visible || isDailyShot(spoken.art)) &&
    !recapVisible &&
    !showing() &&
    s.mode === "normal" &&
    !cabinet.hasAttribute("data-calm");
  warmShots(cut ? comingArt(game) : []);
  showCueShot(
    screen,
    cut ? shotFor(spoken, step) : undefined,
    advanced && changed,
  );
  // Film dialogue has its own clock.
  if (showing()) return;
  if (!speaker || !visible || recapVisible || (changed && !advanced)) {
    stopSample("dialogue");
    stopSample("hotDialogue");
    // The invitation has a sound of its own on the same third stop.
  } else if (changed && !s.practiceNext) {
    stopSample(strong ? "dialogue" : "hotDialogue");
    playSample(strong ? "hotDialogue" : "dialogue");
  }
}
let stage: SceneStage | undefined;
export const paintedStage = () => stage;

export function setScene(
  s: SceneView,
  { active: aligning, sevenLanded }: { active: boolean; sevenLanded: boolean },
  settled: GameState,
  { auto, suspense }: { auto: boolean; suspense: boolean },
) {
  cabinet.toggleAttribute("data-calm", auto);
  const deciding = showJudge(settled, aligning, sevenLanded);
  // A stage in the sky lies over the sevens that opened it.
  const judge = showSky(settled) || deciding;
  showDrive(s);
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
  cabinet.toggleAttribute("data-high", zone === "cz" && s.high);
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
  cabinet.toggleAttribute("data-scenery", altScenery(settled, location));
  rememberVerdict(settled, screen);
  const judging = judge || !!settled.verdict || !!playingResult(settled);
  $("trainingRoom").hidden =
    location !== "training-room" || aligning || judging;
  showPledge(settled, auto);
  showOmen(settled, auto);
  showExchange(
    s,
    // The last picture of the promise carries its vow and the reversal.
    !settled.scene?.pledge &&
      (aligning ||
        !!settled.run ||
        (judging && s.mode !== "cz" && s.mode !== "extra")),
    settled,
    recap,
  );
  const result = $("event");
  const message = s.cue || judging || s.hold || aligning ? "" : s.message;
  if (result.textContent !== message) result.textContent = message;
  result.classList.toggle("small", !!s.pay || s.replay);
  stage = next;
  return recap;
}
