import { skillWait, randomSeat, progress } from "./skills/progress.ts";
import { installSkills, showSkillKey } from "./skills/screen.ts";
import { introduceSkills } from "./skills/introduction.ts";
import { SkillAuto } from "./skills/auto.ts";
import { pauseOnJudge, pauseOnLever } from "./skills/auto-stops.ts";
import { drawScenery } from "./scenery.ts";
import { newDaily } from "./daily-stage.ts";
import { startRevival } from "./st-revival.ts";
import { hasBetResult } from "./engine/results.ts";
import { finaleGames } from "./engine/rules.ts";
import { $, element, type DataDialog } from "./dom.ts";
import { asset } from "./files.ts";
import { unpacked } from "./inflate.ts";
import { anticipate } from "./scene-files.ts";
import { firstView } from "./first-view.ts";
import { parodyPainted, parodyPlaying } from "./parody/view.ts";
import { soundsLoaded } from "./sound-queue.ts";
import { showPointGain } from "./gift-view.ts";
import { showMedals } from "./payout-counter.ts";
import { showLoan } from "./loan.ts";
import { easeLamps } from "./cabinet-lamps.ts";
import { bindCabinetKeys } from "./cabinet-keys.ts";
import { installCabinetPanel } from "./cabinet-panel.ts";
import { registerServiceWorker } from "./service-worker.ts";
import { leaveStartup, startupSeen } from "./startup.ts";
import { setupDebug } from "./debug/menu.ts";
import { cancelAwardView, lightAward } from "./award-view.ts";
import { holdingReels, liveStart, syncLiveEntry } from "./live-entry.ts";
import { prepareTitles } from "./titles/player.ts";
import { drawing, restoreQuality } from "./picture-quality.ts";
import { prepareMemo } from "./memo-title.ts";
import { bonusStart, syncBonusStart } from "./bonus-start.ts";
import { openingAward } from "./engine/bonus-result.ts";
import { beforeSettlement, displayedScene, holdScene } from "./scene-view.ts";
import { renderPlayScreen } from "./play-screen.ts";
import { storyFrame } from "./st-story.ts";
import { playStoryCut } from "./st-story-view.ts";
import { stopCue, storyStopCut, victoryCue } from "./engine/sound-cues.ts";
import { leverScene } from "./intro-clip.ts";
import { playSettledCues } from "./settled-cues.ts";
import { outgoingCues, type Outgoing } from "./win-cues.ts";
import { decideJudge, openJudge } from "./engine/live-judge.ts";
import { judgeGlow } from "./judge-glow.ts";
import { enteringStory } from "./engine/hold-story.ts";
import { clearLightGuide, prepareLightGuide } from "./light-guide.ts";
import type {
  GameState,
  Role,
  SceneHold,
  Snapshot,
  Spin,
  Verdict,
} from "./engine/types.ts";
import { paintedStage } from "./show.ts";
import {
  captureSceneChange,
  clearSceneChange,
  stopSceneChange,
} from "./scene-change.ts";
import { restartPrologue } from "./prologue-scenes.ts";
import { clearChallengeIntro, showChallengeIntro } from "./challenge-intro.ts";
import { stopCabinetSamples } from "./effects.ts";
import { reelReveal } from "./reel-reveal.ts";
import { reelStart } from "./reel-start.ts";
import { leverReveal, leverRevealTiming } from "./lever-reveal.ts";
import { revealGuard } from "./reveal-guard.ts";
import { leverAccent, startsSet } from "./reveal-timing.ts";
import { transferPanel } from "./transfer.ts";
import {
  bindCabinetControl,
  strikeLever,
  buttonAction,
  paintControls,
  feedback,
} from "./controls.ts";
import { paintStops, queueOrderEntrance } from "./bonus-order.ts";
import { nextReel } from "./stop-order.ts";
import {
  drawReel,
  installReels,
  paidRole,
  reelTime,
  resetReelEffects,
  type ReelStop,
} from "./reel-view.ts";
import { tabSave, key } from "./storage.ts";
import { offerShrine, visitingShrine } from "./engine/shrine.ts";
import { showShrine, shrine, prepareShrine } from "./shrine.ts";
import { showStats } from "./panels.ts";
import { showMachineMenu } from "./machine-menu.ts";
import { screenPlace } from "./story.ts";
import { songTracks } from "./tracks.ts";
import {
  bonusSound,
  hasResultFanfare,
  endBonusFanfare,
  holdDriveMusic,
  waitForNotice,
  waitForStoryArt,
  syncSound,
  waitForSevens,
  sevensShown,
  loadGameSounds,
  prepareAudio,
  unlock,
  levels,
  playSevenLanding,
  playSample,
  playEntrance,
  chime,
} from "./audio.ts";
import {
  showing,
  blockingMovie,
  playMovie,
  endMovie,
  filmVisibility,
  resumeFilmScore,
  rollingFinale,
} from "./movie.ts";
import { prepareGlass } from "./sky/glass.ts";
import { bindPress } from "./sky/press.ts";
import { clearSky, settleSky, showSky, skyPlays } from "./sky/stage.ts";
import { drivePlays, showDrive } from "./drive.ts";
import { closingReply, keepReply } from "./play-lines.ts";
import { initial, maxBet, start, stop, broke, borrow } from "./engine/game.ts";

let cancelRevival: (() => void) | undefined;
// The player's own cabinet while the debug menu rehearses on a copy.
let resting: GameState | undefined;
let s = initial({ place: "night", remaining: 40, pending: false }),
  sound = true,
  liveVerdict: Verdict | undefined,
  autoTimer: ReturnType<typeof setTimeout>,
  warningTimer: ReturnType<typeof setTimeout>;
const debug = SLOT_LOCAL_DEBUG
  ? setupDebug({
      state: () => s,
      dialog: (title, html) => dialog(title, html),
      save,
      replaceState,
      changeScreen: (state, jump) => changeScreen(state, save, jump),
      sandbox(state) {
        if (state) {
          resting = s;
          changeScreen(state);
        } else if (resting) {
          const own = resting;
          resting = undefined;
          changeScreen(own);
        }
      },
      play,
      update,
      credit,
      showCredit,
      unlock: () => unlock(sound, s),
      resume: () => syncSound(sound, s),
    })
  : undefined;
const spinAuto = new SkillAuto(
  () => s,
  resume,
  () => {
    debug?.stop();
    unlock(sound, s);
  },
  save,
  (title, html) => dialog(title, html),
);
const automatic = () => spinAuto.running || !!debug?.auto.running;
const speed = () => (spinAuto.running ? spinAuto.rate : (debug?.speed() ?? 1));
const waitLength = () => Math.min(skillWait(s), debug?.reelWait() ?? 4100);
function changeScreen(state: GameState, commit?: () => void, jump = false) {
  const old = paintedStage();
  const change = captureSceneChange(
    state,
    old,
    false,
    // The same place with another picture dissolves as well.
    jump ||
      (old?.location === screenPlace(state) &&
        !!state.scenery?.alt !== !!s.scenery?.alt),
  );
  replaceState(state);
  commit?.();
  update();
  change?.();
}

function warn(text: string) {
  clearTimeout(warningTimer);
  $("warning").textContent = text;
  $("warning").hidden = false;
  warningTimer = setTimeout(() => {
    $("warning").hidden = true;
  }, 5000);
}
function applySnapshot(saved: Snapshot) {
  resting = undefined;
  ({ s, sound } = saved);
  bonusSound(s, false);
  debug?.restore(saved.debug);
  Object.assign(levels, saved.levels);
  drawing.quality = restoreQuality(saved.quality);
  if (offerShrine(s)) save();
}
const saves = tabSave(() => localStorage);
function load(onlyChanged = false, startup = false) {
  try {
    const saved = saves.load(onlyChanged);
    if (!saved) {
      if (startup) {
        if (!debug) {
          progress(s);
          s.setting = randomSeat();
        }
        s.daily = newDaily();
        s.scenery = drawScenery(s.daily.place);
        save();
      }
      return false;
    }
    applySnapshot(saved);
    if (saved.recovered) warn("予備データから復元しました");
    return true;
  } catch {
    if (startup) s.daily = newDaily();
    warn("保存データを読み込めませんでした");
    return false;
  }
}
load(false, true);
function snapshot(): Snapshot {
  // A resumed spin starts at the real reels. The transient alignment and
  // the outgoing artwork do not replay after a reload or transfer.
  const state = s.spin && s.scene ? { ...s, scene: undefined } : s;
  const { quality } = drawing;
  return { s: state, sound, levels, quality, debug: debug?.preferences };
}
function save() {
  if (resting) return;
  try {
    saves.save(snapshot());
  } catch {
    warn("保存できません。この画面でのみ遊べます。");
  }
}
function syncOtherTab(onlyChanged = false) {
  if (!load(onlyChanged)) return false;
  refreshSnapshot();
  return true;
}
function refreshSnapshot() {
  clearPlayEffects();
  if ($("panel").open) $("panel").close();
  syncSound(sound, s);
  update();
  if (broke(s)) credit();
}
function clearPlayEffects() {
  spinAuto.stop();
  shrine.close();
  cancelRevival?.();
  cancelRevival = undefined;
  starting.cancel();
  delete cabinet.dataset.payout;
  for (const reel of reels) resetReelEffects(reel);
  liveVerdict = undefined;
  reveal.cancel();
  cancelAwardView();
  clearSky();
  clearChallengeIntro();
  stopCabinetSamples();
  clearSceneChange();
  clearLightGuide();
  debug?.stop();
  endMovie();
}
function replaceState(state: typeof s) {
  s = state;
  clearPlayEffects();
  bonusSound(s, false);
  syncSound(sound, s);
}
window.addEventListener("storage", (e) => {
  if (e.key === key) syncOtherTab();
});
const { stops, reels } = installReels(halt);
const cabinet = element("main");
const lockControls = revealGuard();
const starting = reelStart(update);
const reveal = reelReveal(
  reels,
  () => {
    starting.line(s.spin);
    leverEffects.finish(s);
  },
  (cue, onset) => lightAward(s, cue, onset),
  update,
  () => sevensShown(s),
);
const leverEffects = leverReveal(reveal, starting.answer, update, resume);
// A reversal, a movie or an entry card comes ahead of the reels.
const reelsCovered = () =>
  !!cancelRevival || reveal.active || blockingMovie() || holdingReels();
// Nor can they be stopped before they have kept their distance from the last
// game and all three are turning.
const reelsHeld = () => reelsCovered() || starting.holding;
function waitingForParody() {
  return !spinAuto.skipping && !s.skipParody && !s.spin && parodyPlaying();
}
function parodyDone() {
  if (s.skipParody || s.spin) return;
  paintControls(action());
  scheduleAuto();
}
function action() {
  if (waitingForParody()) return "wait";
  const movie = blockingMovie();
  return buttonAction(s, {
    movie,
    reveal: !!cancelRevival || reveal.active || (starting.holding && !movie),
  });
}
function visit(animate: boolean) {
  if (!visitingShrine(s) || shrine.open || $("cabinet").inert) return;
  debug?.stop();
  spinAuto.stop();
  showShrine(
    s.shrine?.step === "gift",
    (step) => {
      if (syncOtherTab(true) || !s.shrine) return false;
      s.shrine.step = step;
      save();
      if (step === "blessed" && broke(s)) credit();
      return true;
    },
    animate,
  );
}
function update(payout?: Role, landing?: ReelStop & { i: number }) {
  visit(false);
  clearTimeout(autoTimer);
  spinAuto.show(s, !!debug?.auto.running);
  showSkillKey(s);
  if (s.bet || automatic() || $("panel").open || document.hidden)
    clearSceneChange();
  else if (s.spin?.stopped.length) stopSceneChange();
  const paused = showing() || $("panel").open || document.hidden;
  syncBonusStart(s, paused);
  syncLiveEntry(s, blockingMovie() || $("panel").open || document.hidden);
  const seven = s.judge?.step === "seven" ? s.judge.kind : undefined;
  if (reveal.active && !s.spin && !seven && !reveal.enteringDrive)
    reveal.cancel();
  reveal.pause(document.hidden);
  if (!reveal.darkening) reveal.showSeven(seven);
  lockControls(!!cancelRevival || reveal.active);
  // Other films own the speakers, but the finale shares them with its reels.
  if ($("panel").open || document.hidden || (showing() && !rollingFinale()))
    stopCabinetSamples();
  $("sound").setAttribute("aria-pressed", String(sound));
  if (cancelRevival) {
    updateControls();
    return;
  }
  if (reveal.darkening) return;
  if (
    renderPlayScreen(s, {
      auto: automatic(),
      reveal,
      skipEffects: spinAuto.skipping,
      speed: speed(),
      panelOpen: $("panel").open,
      liveVerdict,
      parodyDone,
    })
  )
    liveVerdict = undefined;
  if (!$("cabinet").inert)
    anticipate(s, sound && !!(levels.fx || levels.music));
  updateControls(payout, landing);
  checkSkillUnlock();
  scheduleAuto();
}
function checkSkillUnlock() {
  if (
    !resting &&
    !shrine.open &&
    !reveal.active &&
    !cancelRevival &&
    !blockingMovie() &&
    !broke(s)
  )
    introduceSkills(s, dialog, save);
}
function updateControls(payout?: Role, landing?: ReelStop & { i: number }) {
  const covered = reelsCovered();
  starting.paint(s.spin, covered, $("panel").open || document.hidden);
  paintStops(s, stops, covered, starting.holding);
  if (!reveal.active) {
    const award = payout ?? paidRole(s);
    reels.forEach((el, i) =>
      drawReel(s, el, i, {
        running:
          !!s.spin &&
          !covered &&
          !s.spin.stopped.includes(i) &&
          starting.turning(i),
        award,
        flash: !!payout,
        landing: landing?.i === i ? landing : undefined,
      }),
    );
  }
  paintControls(action());
}
function scheduleAuto() {
  debug?.refresh({ reveal: reveal.active });
  if (!automatic()) return;
  const auto = spinAuto.running ? spinAuto : debug?.auto;
  const next = spinAuto.skipping
    ? spinAuto.skipDelay(s, waitLength())
    : auto?.delay(s, speed(), {
        movie: blockingMovie(),
        recap: s.resultBet || s.judge?.step === "ready" || !$("recap").hidden,
      });
  if (
    next !== undefined &&
    !waitingForParody() &&
    !$("panel").open &&
    !blockingMovie() &&
    !reveal.active &&
    (!spinAuto.running || (!reelsHeld() && !document.hidden && !shrine.open))
  )
    autoTimer = setTimeout(spinAuto.skipping ? skipSpin : play, next);
}

// With auto effects disabled the saved result of a whole game replaces intermediate
// frames. The same engine draws the role, JUDGE and every stop.
function skipSpin() {
  if (
    !spinAuto.skipping ||
    document.hidden ||
    $("panel").open ||
    shrine.open ||
    reelsHeld() ||
    syncOtherTab(true)
  )
    return;
  // A finale started at normal speed can still own the LCD. Closing the
  // film resumes play and schedules this same game again.
  if (rollingFinale()) return endMovie();
  if (broke(s)) return credit();
  if (!s.spin) {
    openJudge(s);
    if (s.judge?.step === "ready") {
      revealJudge();
      if (!spinAuto.skipping) return;
    }
    if (broke(s)) {
      save();
      return credit();
    }
    return startPlay();
  }
  settleSkippedSpin();
}
function settleSkippedSpin() {
  delete s.reply;
  delete s.scene;
  delete cabinet.dataset.payout;
  liveVerdict = undefined;
  const before = beforeSettlement(s);
  while (s.spin) {
    const i = nextReel(s.spin);
    if (i === undefined || !(debug ? debug.stopReel(i) : stop(s, i))) {
      spinAuto.stop();
      break;
    }
  }
  if (!s.spin) {
    holdScene(s, before);
    if (!resting) offerShrine(s);
  }
  save();
  update();
  if (broke(s)) credit();
}
// LIVE JUDGE opens on a lever of its own, which spends no medals and no game.
function openStage() {
  if (debug?.leaves() || syncOtherTab(true) || !openJudge(s)) return;
  delete s.reply;
  delete s.scene;
  delete cabinet.dataset.payout;
  save();
  clearSceneChange();
  cancelAwardView();
  endBonusFanfare();
  stopCabinetSamples("lever");
  strikeLever();
  if (!automatic()) feedback(s, "lever");
  unlock(sound, s);
  playSample("judgeStart");
  spinAuto.nextAt = 0;
  if (debug) debug.auto.nextAt = 0;
  update();
}
// The reverse spin's light guide color hints at the kind. It is drawn
// here, only for the animated spin, and is not saved.
// This lever reveals the saved DRIVE award or selects the seven once.
function revealJudge() {
  // Another tab may have decided before its storage event arrives.
  // Adopt that save and discard this stale gesture, even if play is ready.
  if (syncOtherTab(true)) return;
  const from = s.positions.slice();
  if (!decideJudge(s, Math.random, debug?.judgeKind())) return;
  if (spinAuto.running && pauseOnJudge(s)) spinAuto.stop();
  if (spinAuto.skipping) return;
  const kind = s.judge?.kind;
  delete s.scene;
  save();
  clearSceneChange();
  cancelAwardView();
  stopCabinetSamples();
  strikeLever();
  if (!automatic()) feedback(s, "lever");
  const effects = speed() === 1;
  if (kind && effects) waitForSevens(s);
  unlock(sound, s);
  if (kind) {
    if (effects) reveal.seven(from, kind, judgeGlow(kind, Math.random));
    else playSevenLanding();
  } else enterDrive(automatic());
  update();
}
function enterDrive(auto: boolean) {
  // The stop condition can have ended auto since the last paint.
  cabinet.toggleAttribute("data-calm", auto);
  holdDriveMusic();
  playSample("driveBlackout");
  reveal.drive(() => {
    playSample("sirenHigh");
    if (!auto) feedback(s, "win");
  });
}
function play() {
  if (shrine.open || $("panel").open) return;
  const command = action();
  if (command === "wait" || document.hidden) return;
  if (command === "skip") return endMovie();
  if (command === "open") return openStage();
  if (command === "judge") return revealJudge();
  if (command === "stop") return stopNext();
  if (command === "credit") return credit();
  if (command === "bet") return bet();
  // A big SKY number that is still on its way arrives first.
  if (settleSky()) return strikeLever();
  if (s.resultBet && syncOtherTab(true)) return;
  startPlay();
}
function startPlay() {
  const practising = screenPlace(displayedScene(s)) === "training-room";
  const previousDaily = s.daily.place;
  const notice = openingAward(s);
  const result = s.resultNotice;
  const story = enteringStory(s);
  const from = s.positions.slice();
  const held = s.scene;
  const previousPart = s.run;
  const priorBonus = s.bonusResult;
  const priorUpperAward = s.resultNotice?.kind === "upper";
  const previous = held || priorBonus ? s.lastClip : "";
  const finale = s.mode === "finale" && s.left === finaleGames;
  const continuingFinale = s.mode === "finale" && s.left > 0 && !finale;
  if (!(debug ? debug.startSpin() : start(s))) {
    if (spinAuto.skipping) {
      spinAuto.stop();
      update();
    }
    return;
  }
  // The accepted lever has drawn the actual card and any premiere. A
  // matching game continues through the ordinary reveal with that same draw.
  if (spinAuto.running && pauseOnLever(s)) spinAuto.stop();
  if (spinAuto.skipping) return settleSkippedSpin();
  const auto = automatic();
  starting.pull(s.spin, speed() > 1 ? 0 : waitLength());
  // The song failure shown until this lever decides what follows it. The
  // new spin's result, zone and stamps never stand in for it.
  const loss = result?.kind === "song" && !result.won ? result : undefined;
  const follow = loss?.continued ? "retry" : loss?.stamp ? "stamp" : undefined;
  delete s.reply;
  delete s.scene;
  clearSceneChange();
  const verdict = s.spin?.verdict;
  const effects = speed() === 1;
  const chance =
    !verdict && !!story && s.hold?.story === story && s.mode === "rush";
  const { align } = leverRevealTiming(s.spin, chance, effects);
  // A settled result stays visible through BET and credit. Only an
  // accepted lever may dissolve it into the next playable frame.
  const { song, movie, transition } = leverScene(
    s,
    previous,
    finale,
    auto || !!notice || chance || !!verdict || continuingFinale,
  );
  // Read the outgoing LCD while its styles are still clean. Clearing the
  // payout accent below restyles the whole cabinet, not the LCD itself.
  const change =
    transition || previousDaily !== s.daily.place
      ? captureSceneChange(
          s,
          paintedStage(),
          !!movie,
          !!held || !!result,
          follow,
        )
      : undefined;
  delete cabinet.dataset.payout;
  queueOrderEntrance(s.spin);
  endBonusFanfare();
  // A session title can ring through the first spin, unless a parody starts.
  if (s.parody) stopCabinetSamples();
  else if (s.mode === "legend") stopCabinetSamples("drive");
  else if (s.amount) stopCabinetSamples("sky");
  else if (s.mode === "bonus" && s.bonusType === "legend")
    stopCabinetSamples("payout");
  else stopCabinetSamples("lever");
  strikeLever();
  if (
    !s.parody &&
    previousPart &&
    s.run &&
    !s.spin?.sessionOrigin &&
    !s.spin?.idle
  ) {
    if (previousPart.clear) playSample("partClear");
    else playSample("sessionRewind");
  }
  if (!auto) feedback(s, "lever");
  // The lever has already drawn (and paid for) exactly one game.
  // Playback and reload both lead to the same saved reel positions.
  if (notice?.kind === "opening" && !verdict) restartPrologue();
  liveVerdict = verdict;
  // Keep the finale playing across its ten games.
  if (showing() && !continuingFinale) endMovie();
  const accent = leverAccent(s, priorBonus);
  cancelAwardView(verdict);
  save();
  if (align && held) s.scene = held;
  if (chance || s.hold?.pursuit) waitForStoryArt(s);
  if (accent === "jackpot") waitForNotice(s);
  unlock(sound, s);
  if (
    !auto &&
    effects &&
    s.hold?.pursuit &&
    s.hold.move &&
    result?.story &&
    result.move &&
    !verdict &&
    !align
  ) {
    cancelRevival = startRevival(result.move, () => {
      cancelRevival = undefined;
      starting.answer();
      if (!document.hidden) playSample("rapidStop");
      update();
    });
    update();
    return;
  }
  const entry =
    accent === "stEntry" ? (startsSet(s) ? "start" : "resume") : undefined;
  // The session win owns its reveal lever. Open the upper title on the
  // following lever, or on the first ST lever after the prologue or finale.
  const upperEntry =
    s.upper &&
    !s.spin?.idle &&
    s.mode === "rush" &&
    s.phase === "main" &&
    (priorUpperAward ||
      (entry === "start" && (!priorBonus || priorBonus.kind === "opening")));
  // The title lands on the beats of the fanfare that starts here.
  const onset = performance.now();
  if (
    leverEffects.play(s, {
      from,
      verdict,
      chance,
      align,
      accent,
      onWin: (clip) => {
        if (auto)
          debug?.auto.result(
            { ...s, lastClip: clip },
            debug.preferences.autoPause,
          );
      },
    })
  )
    return;
  if (!song && !movie && !practising && screenPlace(s) === "training-room")
    playEntrance("training");
  if (movie) playMovie(movie, resume, { rolling: true });
  else if (song) playEntrance(songTracks[song]);
  update();

  if (notice && !movie) bonusStart(s, notice, speed() > 1);
  change?.();
  if (song && !movie && !auto) showChallengeIntro(song);
  if ((entry || upperEntry) && !auto && !finale)
    liveStart(s, update, { upgrade: upperEntry, onset });
}
function resume() {
  syncSound(sound, s);
  update();
}
function stopNext() {
  if (!s.spin) return;
  const i = nextReel(s.spin);
  if (i !== undefined) halt(i);
}
function halt(i: number) {
  if (
    shrine.open ||
    $("panel").open ||
    reelsHeld() ||
    !s.spin ||
    s.spin.stopped.includes(i)
  )
    return;
  const auto = automatic();
  // Sample the reel at the actual press, before dismissing an intro or
  // switching the soundtrack. The same press stops the chosen reel.
  const elapsed = auto ? undefined : reelTime(reels[i]);
  const from = s.positions[i];
  clearChallengeIntro();
  if (s.mode !== "finale" && showing()) endMovie();
  if (!auto) {
    feedback(s, "stop");
    unlock(sound, s);
  }
  const spin = s.spin;
  const thirdStop = spin.stopped.length === 2;
  const storyStep = storyFrame(s, false)?.step;
  const before = thirdStop ? beforeSettlement(s) : undefined;
  const reply = before && closingReply(s);
  const outgoing = outgoingCues(s);
  const strike = stopCue(s);
  if (!(debug ? debug.stopReel(i, elapsed) : stop(s, i, elapsed))) return;
  // The SKY stage answers first. Its strike belongs to this very press.
  showSky(s);
  if (spin.value) showDrive(s);
  stopCabinetSamples("stop");
  if (!skyPlays() && !drivePlays()) playSample(strike);
  // Every stop of a charge also fills the gauge.
  if (typeof storyStep === "number") playSample("overlayIntroDHalf");
  if (thirdStop && storyStep === "final") playSample("bonusTitle");
  const payout = s.spin ? undefined : finishStop(spin, before, reply, outgoing);
  const victory = victoryCue(s, spin);
  if (victory) playSample(victory);
  save();
  update(payout, elapsed === undefined ? undefined : { i, from, elapsed });
  const storyCut = storyStopCut(
    s,
    () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32,
  );
  if (storyCut) {
    playStoryCut(storyCut.color, storyCut.face);
    playSample(storyCut.sound);
  }
  if (broke(s)) credit();
}
function finishStop(
  spin: Spin,
  before: SceneHold | undefined,
  reply: GameState["reply"],
  outgoing: Outgoing,
) {
  // A live third stop only. A restored line or missed bell has no pulse.
  const award = paidRole(s);
  const payout = award === spin.role ? award : undefined;
  if (payout && !automatic()) cabinet.dataset.payout = payout;
  showMedals(s, true);
  if (before) showPointGain(s, before, spin, update);
  debug?.auto.result(s, s.verdict ? "never" : debug.preferences.autoPause);
  if (before) holdScene(s, before);
  if (!resting && offerShrine(s)) visit(true);
  keepReply(s, reply);
  bonusSound(s, true);
  syncSound(sound, s);
  playSettledCues(s, spin, before, outgoing);
  return payout;
}
const dialog = installCabinetPanel({
  beforeOpen() {
    if (cancelRevival || reveal.active) return false;
    clearChallengeIntro();
    debug?.stop();
    spinAuto.stop();
    clearLightGuide();
    endMovie();
    return true;
  },
  afterOpen: update,
  afterClose() {
    endMovie();
    resume();
    if ($("panel").dataset.page === "skills" && broke(s)) credit();
  },
});
installSkills({
  state: () => s,
  save,
  show: (html) => dialog("スキル", html, "skills"),
  change: (state) => changeScreen(state),
  sync: () => syncOtherTab(true),
});
function showCredit(state: typeof s, confirm: () => void) {
  showLoan(dialog, state, confirm);
}
function credit() {
  if (visitingShrine(s)) return;
  showCredit(s, () => {
    borrow(s);
    unlock(sound, s);
    save();
    $("panel").close();
    update();
  });
}
function importSave(next: Snapshot) {
  try {
    saves.save(next);
  } catch {
    return false;
  }
  applySnapshot(next);
  clearTimeout(warningTimer);
  $("warning").hidden = true;
  refreshSnapshot();
  return true;
}
const dataDialog: DataDialog = (title, html, back) =>
  dialog(title, html, "data", back);
function data() {
  showStats(displayedScene(s), dataDialog, () =>
    transferPanel(snapshot, dataDialog, importSave, data),
  );
}
$("data").onclick = data;
$("menu").onclick = () =>
  showMachineMenu(s, (title, html) => dialog(title, html, "menu"), save, sound);
function takeControl() {
  if (!automatic()) return;
  spinAuto.stop();
  debug?.auto.stop("手動操作で停止");
  update();
}
// Cancel the timer on contact, before a lever drag or long press can be
// overtaken by another automatic stop. Click covers keyboard activation.
for (const type of ["pointerdown", "click"] as const)
  cabinet.addEventListener(
    type,
    (event) => {
      if (
        event.button === 0 &&
        event.target instanceof Element &&
        event.target.closest("#lever, #lowerPanel, .stops button, .reel")
      )
        takeControl();
    },
    true,
  );
for (const id of ["lever", "lowerPanel"] as const)
  bindCabinetControl($(id), play);
$("sound").onclick = () => {
  sound = !sound;
  if (sound) {
    unlock(true, s);
    resumeFilmScore();
    chime("on");
  } else syncSound(false, s);
  save();
  update();
};
function bet() {
  if (
    document.hidden ||
    shrine.open ||
    reelsHeld() ||
    (waitingForParody() && hasBetResult(s)) ||
    syncOtherTab(true) ||
    !maxBet(s)
  )
    return;
  if (spinAuto.running) spinAuto.nextAt = 0;
  else if (debug?.auto.running) debug.auto.nextAt = 0;
  else feedback(s, "bet");
  unlock(sound, s);
  if (hasResultFanfare(s)) {
    bonusSound(s, true);
    syncSound(sound, s);
  } else playSample("bet");
  save();
  update();
}
bindPress(
  stops.map((button, i) => [button, reels[i]]),
  cabinet,
  () => !!(s.amount || s.legend?.climb?.turn) && !!s.spin && !automatic(),
  halt,
);
bindCabinetKeys({
  ignore: (e) => shrine.open || !!debug?.handlesKeys(e) || $("panel").open,
  lever: () => {
    takeControl();
    play();
  },
  bet: () => {
    takeControl();
    bet();
  },
  halt: (i) => {
    takeControl();
    halt(i);
  },
});
document.addEventListener("visibilitychange", () => {
  syncSound(sound, s);
  filmVisibility();
  if (!document.hidden) update();
  if (document.hidden) {
    clearChallengeIntro();
    if (!reveal.active) clearLightGuide();
    debug?.auto.stop();
    spinAuto.stop();
    update();
  }
});
// Load even the faces used only by later scenes before showing the cabinet, and
// the basic effects, or the first press would be silent. Chrome looks up the line
// that asks for a decode. Outside of a function, it would parse the whole program
// once more for that.
async function loadCabinet() {
  const housing = new Image();
  housing.src = asset("assets/housing.webp");
  await Promise.allSettled([
    unpacked(),
    housing.decode(),
    ...[...document.fonts].map((face) => face.load()),
  ]);
}
await loadCabinet();
easeLamps(cabinet, element(".housing"));
update();
await Promise.all([
  firstView(cabinet, visitingShrine(s) ? prepareShrine() : parodyPainted()),
  startupSeen(),
]);
// Everything else can follow while the player is already at the cabinet.
performance.mark("cabinetReady");
loadGameSounds(sound, s);
if (sound) prepareAudio();
$("cabinet").inert = false;
const entered = leaveStartup();
prepareLightGuide();
void prepareTitles().then((drawn) =>
  drawn ? prepareGlass(element(".lcd")) : undefined,
);
prepareMemo();
void soundsLoaded().then(registerServiceWorker);
await entered;
anticipate(s, sound && !!(levels.fx || levels.music));
visit(false);
checkSkillUnlock();
if (broke(s)) credit();
