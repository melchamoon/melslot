import { $ } from "./dom.ts";
import { finalGifts, showPointGain } from "./gift-view.ts";
import { showMedals } from "./payout-counter.ts";
import { showLoan } from "./loan.ts";
import { bindCabinetKeys } from "./cabinet-keys.ts";
import { registerServiceWorker } from "./service-worker.ts";
import { setupDebug } from "./debug/menu.ts";
import { cancelAwardView, lightAward, showAward } from "./award-view.ts";
import { holdingReels, liveStart, syncLiveEntry } from "./live-entry.ts";
import { showBonusResult } from "./bonus-result.ts";
import { bonusStart, openingAward, syncBonusStart } from "./bonus-start.ts";
import { showFailure } from "./failure.ts";
import { showSuspense } from "./suspense.ts";
import { beforeSettlement, displayedScene, holdScene } from "./scene-view.ts";
import { cabinetReadout } from "./cabinet-readout.ts";
import { storyCue } from "./st-story.ts";
import { blueTotal, finalLeverCue } from "./engine/sound-cues.ts";
import { driveCut } from "./drive-frame.ts";
import { playDriveResultSound, playSettledCues } from "./settled-cues.ts";
import { decideJudge } from "./engine/live-judge.ts";
import { judgeGlow } from "./judge-glow.ts";
import { alignsReels } from "./engine/verdict.ts";
import { enteringStory } from "./engine/hold-story.ts";
import { clearLightGuide } from "./light-guide.ts";
import type { Snapshot, Verdict } from "./engine/types.ts";
import { captureSceneChange, clearSceneChange } from "./scene-change.ts";
import { stageFilm } from "./stage-film.ts";
import { restartPrologue } from "./prologue-scenes.ts";
import { clearChallengeIntro, showChallengeIntro } from "./challenge-intro.ts";
import { filmOf } from "./film-titles.ts";
import { showDemo } from "./opening.ts";
import { stopCabinetSamples } from "./effects.ts";
import { reelReveal } from "./reel-reveal.ts";
import { revealGuard } from "./reveal-guard.ts";
import { leverAccent, startsSet } from "./reveal-timing.ts";
import { transferPanel } from "./transfer.ts";
import {
  bindCabinetControl,
  strikeLever,
  buttonAction,
  paintControls,
  paintStops,
  queueOrderEntrance,
  nextReel,
  feedback,
} from "./controls.ts";
import { drawReel, installReels, reelTime } from "./reel-view.ts";
import { restore, persist, key } from "./storage.ts";
import { showStats } from "./panels.ts";
import { showMachineMenu } from "./machine-menu.ts";
import { screenPlace } from "./story.ts";
import {
  bonusSound,
  endBonusFanfare,
  holdDriveMusic,
  syncSound,
  unlock,
  levels,
  playAccent,
  playJackpotReveal,
  playBlueGain,
  playSevenLanding,
  playSample,
  stopSample,
  lever,
  chime,
} from "./audio.ts";
import {
  showing,
  blockingMovie,
  showFinaleStill,
  playMovie,
  introClip,
  deferredMovie,
  endMovie,
  filmVisibility,
  resumeFilmScore,
} from "./movie.ts";
import { setScene } from "./show.ts";
import { closingReply, keepReply } from "./play-lines.ts";
import { initial, maxBet, start, stop, broke, borrow } from "./engine/game.ts";

let s = initial(),
  sound = true,
  liveVerdict: Verdict | undefined,
  autoTimer: ReturnType<typeof setTimeout>;
const debug = SLOT_LOCAL_DEBUG
  ? setupDebug({
      state: () => s,
      save,
      replaceState,
      update,
      credit,
      showCredit,
      unlock: () => unlock(sound, s),
      resume: () => syncSound(sound, s),
    })
  : undefined;
const automatic = () => debug?.auto.running ?? false;

function warn(text: string) {
  $("warning").textContent = text;
  $("warning").hidden = false;
}
// Track the exact primary record seen by this tab. A failed write must
// not make the old on-disk state look like another player's new input.
let lastRecord: string | null = null;
function load(onlyChanged = false) {
  try {
    const raw = localStorage.getItem(key);
    if (onlyChanged && (!raw || raw === lastRecord)) return false;
    const saved = restore(localStorage, raw);
    if (!saved || (onlyChanged && saved.recovered)) return false;
    lastRecord = raw;
    ({ s, sound } = saved);
    bonusSound(s, false);
    debug?.restore(saved.debug);
    Object.assign(levels, saved.levels);
    if (saved.recovered) warn("予備データから復元しました");
    return true;
  } catch {
    warn("保存データを読み込めませんでした");
    return false;
  }
}
load();
function snapshot(): Snapshot {
  // A resumed spin starts at the real reels. The transient alignment and
  // the outgoing artwork do not replay after a reload or transfer.
  const state = s.spin && s.scene ? { ...s, scene: undefined } : s;
  return { s: state, sound, levels, debug: debug?.preferences };
}
function save() {
  try {
    lastRecord = persist(localStorage, snapshot());
  } catch {
    warn("保存できません。この画面でのみ遊べます。");
  }
}
function syncOtherTab(onlyChanged = false) {
  if (!load(onlyChanged)) return false;
  clearPlayEffects();
  if ($("panel").open) $("panel").close();
  syncSound(sound, s);
  update();
  if (broke(s)) credit();
  return true;
}
function clearPlayEffects() {
  liveVerdict = afterReveal = undefined;
  reveal.cancel();
  cancelAwardView();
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
const lockControls = revealGuard();
function playStoryAccent() {
  const cue = storyCue(s);
  if (cue) playSample(cue);
}
// Played when the current reversal hands the reels back to the player.
let afterReveal: (() => void) | undefined;
const reveal = reelReveal(
  reels,
  () => {
    delete s.scene;
    afterReveal?.();
    afterReveal = undefined;
    bonusSound(s, true);
    playStoryAccent();
    resume();
  },
  (cue, onset) => lightAward(s, cue, onset),
  update,
);
// The reels cannot be stopped during a reversal, a movie or an entry card.
const reelsHeld = () => reveal.active || blockingMovie() || holdingReels();
function action() {
  return buttonAction(s, {
    movie: blockingMovie(),
    reveal: reveal.active,
  });
}
function update() {
  clearTimeout(autoTimer);
  if (
    s.spin?.stopped.length ||
    s.bet ||
    automatic() ||
    $("panel").open ||
    document.hidden
  )
    clearSceneChange();
  const paused = showing() || $("panel").open || document.hidden;
  syncBonusStart(s, paused);
  syncLiveEntry(s, blockingMovie() || $("panel").open || document.hidden);
  const seven = s.judge?.step === "seven" ? s.judge.kind : undefined;
  if (reveal.active && !s.spin && !seven && !reveal.enteringDrive)
    reveal.cancel();
  reveal.pause(document.hidden);
  if (!reveal.darkening) reveal.showSeven(seven);
  lockControls(reveal.active);
  if (paused) stopCabinetSamples();
  $("sound").setAttribute("aria-pressed", String(sound));
  if (reveal.darkening) return;
  const gifts = finalGifts(s);
  const view = displayedScene(
    gifts ? { ...s, scene: { ...gifts.scene, readout: undefined } } : s,
  );
  if (gifts) view.points = gifts.points;
  for (const id of ["games", "at", "hits"] as const)
    $(id).textContent = view[id].toLocaleString();
  showMedals(s);
  const speed = debug?.speed() ?? 1;
  cabinetReadout(view, s, reveal.turning);
  showFinaleStill(view.mode === "finale" && (!!s.spin || !s.left));
  const questionCrop = showSuspense(
    s,
    reveal.active,
    automatic(),
    reveal.freezing,
  );
  setScene(view, reveal.active, s, automatic());
  const recap = !$("recap").hidden;
  const active = !reveal.active && !showing() && !s.bonusResult && !recap;
  const fresh = active && !!liveVerdict && liveVerdict === s.spin?.verdict;
  showFailure(s, fresh, reveal.freezing || recap, questionCrop);
  showAward(s, active, fresh);
  if (fresh) liveVerdict = undefined;
  showBonusResult(s, s.resultBet && !showing());
  stageFilm(
    view,
    showing() ||
      !$("suspense").hidden ||
      !!s.bonusNotice ||
      (!!s.bonusResult && s.resultBet) ||
      !!s.resultNotice ||
      !!s.judge ||
      !!s.amount ||
      !!s.amountResult ||
      reveal.freezing ||
      $("panel").open ||
      recap ||
      speed > 1,
  );
  paintStops(s, stops, reelsHeld());
  if (!reveal.active)
    reels.forEach((el, i) =>
      drawReel(s, el, i, !!s.spin && !stops[i].disabled),
    );
  paintControls(action());
  const next = debug?.refresh({ reveal: reveal.active });
  if (
    next !== undefined &&
    !$("panel").open &&
    !blockingMovie() &&
    !reveal.active
  )
    autoTimer = setTimeout(play, next);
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
  const kind = s.judge?.kind;
  delete s.scene;
  save();
  clearSceneChange();
  cancelAwardView();
  stopCabinetSamples();
  strikeLever();
  if (!automatic()) feedback(s, "lever");
  unlock(sound, s);
  if (kind) {
    if ((debug?.speed() ?? 1) === 1)
      reveal.seven(from, kind, judgeGlow(kind, Math.random));
    else playSevenLanding();
  } else enterDrive(automatic());
  update();
}
function enterDrive(auto: boolean) {
  holdDriveMusic();
  playSample("driveBlackout");
  reveal.drive(() => {
    playSample("sirenHigh");
    if (!auto) feedback(s, "win");
  });
}
function play() {
  if ($("panel").open) return;
  const auto = automatic();
  const command = action();
  if (command === "wait" || document.hidden) return;
  if (command === "skip") return endMovie();
  if (command === "judge") return revealJudge();
  if (command === "stop") return stopNext();
  if (command === "credit") return credit();
  if (command === "bet") return bet();
  if (s.resultBet && syncOtherTab(true)) return;
  const backstage = screenPlace(displayedScene(s)) === "green-room";
  const notice = openingAward(s);
  const result = s.resultNotice;
  const story = enteringStory(s);
  const from = s.positions.slice();
  const held = s.scene;
  const priorBonus = s.bonusResult;
  const priorUpperAward = s.resultNotice?.kind === "upper";
  const previous = held || priorBonus ? s.lastClip : "";
  const finale = s.mode === "finale" && s.left === 1;
  if (!(debug ? debug.startSpin() : start(s))) return;
  queueOrderEntrance(s.spin);
  endBonusFanfare();
  delete s.reply;
  delete s.scene;
  clearSceneChange();
  stopCabinetSamples(
    s.mode === "legend"
      ? "drive"
      : s.amount
        ? "sky"
        : s.mode === "bonus" && s.bonusType === "legend"
          ? "payout"
          : undefined,
  );
  strikeLever();
  if (!auto) feedback(s, "lever");
  // The lever has already drawn (and paid for) exactly one game.
  // Playback and reload both lead to the same saved reel positions.
  const verdict = s.spin?.verdict;
  if (notice?.kind === "opening" && !verdict) restartPrologue();
  liveVerdict = verdict;
  const effects = (debug?.speed() ?? 1) === 1;
  // A session freeze reveals the previous game's draw on this lever.
  const freezeColor = effects ? s.spin?.freeze : undefined;
  const chance =
    !verdict && !!story && s.hold?.story === story && s.mode === "rush";
  // A settled result stays visible through BET and credit. Only an
  // accepted lever may dissolve it into the next playable frame.
  const intro = introClip(s, previous);
  const song = intro && intro !== "encore" ? intro : undefined;
  const film = finale || intro === "encore";
  const change =
    !song && !auto && !notice && !chance && !verdict && !freezeColor
      ? captureSceneChange(s, film, !!held || !!result)
      : undefined;
  // The finale can still be playing after all three reels have stopped.
  if (showing()) endMovie();
  const accent = leverAccent(s, priorBonus);
  cancelAwardView(verdict);
  const align = (chance || alignsReels(verdict)) && effects;
  save();
  // A freeze keeps the played stage until its color has been shown.
  if ((align || freezeColor) && held) s.scene = held;
  unlock(sound, s);
  const entry =
    accent === "stEntry" ? (startsSet(s) ? "start" : "resume") : undefined;
  // The session win owns its reveal lever. Open the upper title on the
  // following lever, or on the first ST lever after the prologue or finale.
  const upperEntry =
    s.upper &&
    s.mode === "rush" &&
    s.phase === "main" &&
    (priorUpperAward ||
      (entry === "start" && (!priorBonus || priorBonus.kind === "opening")));
  const onset = performance.now();
  // The jackpot recording would give the freeze away. It starts after it.
  // The upper live opens only once its session symbols have landed.
  const upperOpen = align && verdict?.kind === "upper";
  const heldAccent =
    (freezeColor && verdict?.won) || upperOpen ? accent : undefined;
  afterReveal = undefined;
  if (accent && !heldAccent) playAccent(accent, s);
  else lever();
  // A reversal defers the first rise to the actual story opening.
  if (chance && align) reveal.start(from, "chance", onset);
  if (!reveal.active) playStoryAccent();
  const closing = finalLeverCue(s);
  if (closing) playSample(closing);
  if (chance) {
    update();
    return;
  }
  if (verdict?.won) {
    if (auto)
      debug?.auto.result(
        { ...s, lastClip: verdict.clip },
        debug.preferences.autoPause,
      );
    const cue = verdict.clip === "session" ? "session" : "bonus";
    // A win spins backward into the session symbols, after the colored
    // one-cell hold if any. The upper live opens once they land.
    const open = (at?: number, origin = from) => {
      // The rainbow reverse rings the bonus notice. The live opening
      // replaces it once the symbols have landed.
      if (upperOpen) playJackpotReveal();
      if (heldAccent && upperOpen)
        afterReveal = () => {
          stopSample("jackpot", 0.09);
          playAccent(heldAccent, s);
        };
      else if (heldAccent) playAccent(heldAccent, s);
      reveal.start(origin, cue, at);
      update();
    };
    if (freezeColor)
      reveal.freeze(from, freezeColor, (to) => open(undefined, to), onset);
    else if (align) open(onset);
    if (!reveal.active) bonusSound(s, true);
    if (align && !reveal.active) {
      delete s.scene;
      syncSound(sound, s);
    }
    update();
    return;
  }
  // The failure card owns this cut. Never cover it with another transition.
  if (verdict || freezeColor) {
    const thaw = () => {
      delete s.scene;
      resume();
    };
    if (freezeColor) reveal.freeze(from, freezeColor, thaw, onset);
    update();
    return;
  }
  if (!song && !film && !backstage && screenPlace(s) === "green-room")
    playSample("power");
  if (finale) playMovie("finale", resume, { rolling: true });
  else if (intro === "encore")
    playMovie(intro, resume, { rolling: true, entrySound: entry });
  else if (song) {
    chime(song);
    if (!auto) showChallengeIntro(song);
  }
  update();
  if (notice && !film) bonusStart(s, notice, (debug?.speed() ?? 1) > 1);
  change?.();
  if ((entry || upperEntry) && !auto && !finale)
    liveStart(s, update, upperEntry);
}
function resume() {
  syncSound(sound, s);
  update();
}
function stopNext() {
  if (!s.spin) return;
  const i = nextReel(s.spin, s);
  if (i !== undefined) halt(i);
}
function halt(i: number) {
  if ($("panel").open || reelsHeld() || !s.spin || s.spin.stopped.includes(i))
    return;
  const auto = automatic();
  // Sample the reel at the actual press, before dismissing an intro or
  // switching the soundtrack. The same press stops the chosen reel.
  const elapsed = auto ? undefined : reelTime(reels[i]);
  clearChallengeIntro();
  if (s.mode !== "finale" && showing()) endMovie();
  if (!auto) {
    feedback(s, "stop");
    unlock(sound, s);
  }
  const spin = s.spin;
  const before = spin.stopped.length === 2 ? beforeSettlement(s) : undefined;
  const reply = before && closingReply(s);
  const priorBlue = blueTotal(s);
  const cut =
    s.mode === "legend" && !spin.stopped.length
      ? driveCut(spin.value ?? 0)
      : undefined;
  const sessionStop = s.judge?.step === "live" || s.amount;
  if (!stop(s, i, elapsed)) return;
  stopCabinetSamples("stop");
  playSample(sessionStop ? "session" : "reelStop");
  if (cut) playSample(cut.sound);
  playBlueGain(s, priorBlue);
  let change: ReturnType<typeof captureSceneChange>;
  if (!s.spin) {
    showMedals(s, true);
    if (before) showPointGain(s, before, spin, update);
    debug?.auto.result(s, s.verdict ? "never" : debug.preferences.autoPause);
    if (before) holdScene(s, before);
    keepReply(s, reply);
    bonusSound(s, true);
    const clip =
      s.mode === "finale" ||
      s.bonusResult ||
      s.bonusNotice ||
      s.resultNotice ||
      s.verdict ||
      s.judge ||
      s.amount ||
      s.amountResult ||
      deferredMovie(s.lastClip)
        ? ""
        : s.lastClip;
    syncSound(sound, s);
    if (clip) {
      if (!auto) change = captureSceneChange(s, true);
      const film = filmOf(clip);
      if (film) playMovie(film, resume);
    }
    playSettledCues(s, spin, before, clip);
  }
  save();
  update();
  change?.();
  if (broke(s)) credit();
}
const panel = $("panel");
function dialog(title: string, html: string, page = false) {
  if (reveal.active) return;
  clearChallengeIntro();
  debug?.stop();
  clearLightGuide();
  endMovie();
  if (panel.open && panel.hasAttribute("data-page") !== page) panel.close();
  panel.toggleAttribute("data-page", page);
  $("content").innerHTML = '<h2 id="panelTitle">' + title + "</h2>" + html;
  if (page) {
    panel.show();
    panel.querySelector<HTMLButtonElement>(".close-button")?.focus();
  } else panel.showModal();
  panel.scrollTop = 0;
  update();
}
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !panel.matches("[open][data-page]")) return;
  event.preventDefault();
  panel.close();
});
panel.onclose = () => {
  if (panel.open) return;
  if (panel.hasAttribute("data-page")) $("menu").focus();
  endMovie();
  syncSound(sound, s);
  update();
};
function showCredit(state: typeof s, confirm: () => void) {
  showLoan(dialog, state, confirm);
}
function credit() {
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
    lastRecord = persist(localStorage, next);
  } catch {
    return false;
  }
  cancelAwardView();
  ({ s, sound } = next);
  bonusSound(s, false);
  debug?.restore(next.debug);
  Object.assign(levels, next.levels);
  $("warning").hidden = true;
  $("panel").close();
  update();
  if (broke(s)) credit();
  return true;
}
function data() {
  showStats(displayedScene(s), dialog, () =>
    transferPanel(snapshot, dialog, importSave, data),
  );
}
$("data").onclick = data;
$("menu").onclick = () =>
  showMachineMenu(s, (title, html) => dialog(title, html, true), save, sound);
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
  if (document.hidden || reelsHeld() || syncOtherTab(true) || !maxBet(s))
    return;
  if (debug?.auto.running) debug.auto.nextAt = 0;
  else feedback(s, "bet");
  unlock(sound, s);
  if (s.resultBet && s.bonusResult) {
    bonusSound(s, true);
    syncSound(sound, s);
  } else if (!playDriveResultSound(s)) chime("bet");
  save();
  update();
}
bindCabinetKeys({
  ignore: (e) => !!debug?.handlesKeys(e) || $("panel").open,
  lever: play,
  bet: () => {
    if (!automatic()) bet();
  },
  halt,
});
document.addEventListener("visibilitychange", () => {
  syncSound(sound, s);
  filmVisibility();
  if (!document.hidden) update();
  if (document.hidden) {
    clearChallengeIntro();
    if (!reveal.active) clearLightGuide();
    debug?.auto.stop();
    update();
  }
});
update();
$("cabinet").inert = false;
$("startupLoading").remove();
if (broke(s)) credit();
else showDemo(s, debug?.preferences.force ?? "");
registerServiceWorker();
