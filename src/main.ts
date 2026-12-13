import { $ } from "./dom.ts";
import { debugBuild } from "./build.ts";
import { setupDebug } from "./debug/menu.ts";
import { signalFor } from "./engine/signal.ts";
import { confirmed, lightsOnAward } from "./engine/light-cue.ts";
import { clearLightGuide, playLightGuide } from "./light-guide.ts";
import type { Snapshot } from "./engine/types.ts";
import { captureSceneChange, clearSceneChange } from "./scene-change.ts";
import { stageFilm } from "./stage-film.ts";
import { showDemo } from "./opening.ts";
import { showMotion, playStopSample, stopCabinetSamples } from "./effects.ts";
import { reelReveal } from "./reel-reveal.ts";
import { leaveSession } from "./session.ts";
import { transferPanel } from "./transfer.ts";
import {
  bindCabinetControl,
  strikeLever,
  buttonAction,
  paintControls,
  nextReel,
  feedback,
} from "./controls.ts";
import { tapNote } from "./engine/attack.ts";
import { drawReel, installReels, reelTime } from "./reel-view.ts";
import { restore, persist, key } from "./storage.ts";
import { instrument, scoreTap } from "./rhythm.ts";
import { settings, showStats } from "./panels.ts";
import { locations, place } from "./story.ts";
import { practiceStage, practiceCount } from "./practice-scene.ts";
import {
  pick,
  playAwardSound,
  syncSound,
  unlock,
  levels,
  playLane,
  lever,
  chime,
} from "./audio.ts";
import {
  showing,
  playMovie,
  endMovie,
  filmVisibility,
  resumeFilmScore,
} from "./movie.ts";
import { setScene } from "./show.ts";
import { initial, maxBet, start, stop, broke, borrow } from "./engine/game.ts";

let s = initial(),
  sound = true,
  autoTimer: ReturnType<typeof setTimeout>;

// Input handlers must be ready when the initial document finishes loading.
const debug = SLOT_LOCAL_DEBUG
  ? setupDebug({
      state: () => s,
      save,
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
function load() {
  try {
    const saved = restore(localStorage);
    if (!saved) return false;
    ({ s, sound } = saved);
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
  return { s, sound, levels, debug: debug?.preferences };
}
function save() {
  try {
    persist(localStorage, snapshot());
  } catch {
    warn("保存できません。この画面でのみ遊べます。");
  }
}
window.addEventListener("storage", (e) => {
  if (e.key !== key || !load()) return;
  reveal.cancel();
  stopCabinetSamples();
  clearSceneChange();
  clearLightGuide();
  debug?.stop();
  endMovie();
  if ($("panel").open) $("panel").close();
  syncSound(sound, s);
  update();
  if (broke(s)) credit();
});
const { stops, reels } = installReels(halt);
const reveal = reelReveal(reels, update);
function action() {
  return buttonAction(s, {
    auto: automatic(),
    movie: showing() || reveal.active,
  });
}
function update() {
  clearTimeout(autoTimer);
  if (s.spin || s.bet || automatic() || $("panel").open || document.hidden)
    clearSceneChange();
  const paused = showing() || $("panel").open || document.hidden;
  if (paused || !s.spin) reveal.cancel();
  if (paused) stopCabinetSamples();
  for (const id of ["games", "at", "hits", "coins", "pay"] as const)
    $(id).textContent = s[id].toLocaleString();
  $("coins").style.setProperty(
    "--characters",
    String($("coins").textContent.length),
  );
  $("sound").setAttribute("aria-pressed", String(sound));
  $("filmLine").hidden = s.subtitles === "off";
  const speed = debug?.speed() ?? 1;
  $("stage").textContent = {
    normal: s.cue ? practiceStage(s.cue) : locations[place(s)],
    cz: s.high ? "CZ 超セッション" : "CZ セッション",
    extra: "上位CZ",
    legend: "DUAL DRIVE",
    rush:
      (s.upper ? "上位AT " : "AT ") +
      (s.phase === "st"
        ? "アンコール"
        : s.track === "drum"
          ? "ドラムRUSH"
          : "ギターRUSH"),
    bonus:
      s.bonusType === "opening"
        ? "AT オープニング"
        : s.bonusType === "legend"
          ? "DUAL BONUS"
          : s.bonusType
            ? {
                premium: "PREMIUM LIVE",
                bonus: "BIG BONUS",
                double: "W BONUS",
                blue: "BLUE BONUS",
                episode: "EPISODE",
              }[s.bonusType]
            : "ボーナス",
  }[s.mode];
  $("count").textContent =
    s.mode === "normal"
      ? s.cue
        ? practiceCount(s.cue, !!s.spin)
        : s.since + " G"
      : "残り " + s.left + (s.mode === "bonus" ? " 枚" : " G");
  const signal = signalFor(s);
  $("signalLamp").hidden = !signal;
  $("signalLamp").dataset.light = signal;
  $("signalLamp").textContent =
    signal === "victory" ? "V  LIVE !!" : "♪  CHANCE";
  const lock = showMotion(s, reveal.active);
  setScene(s, reveal.active);
  stageFilm(s, showing() || $("panel").open || !$("recap").hidden || speed > 1);
  stops.forEach((b, i) => {
    const running = !reveal.active && !!s.spin && !s.spin.stopped.includes(i);
    b.disabled = !running || showing();
    if (s.spin?.nav && running)
      b.dataset.nav = String(s.spin.nav.indexOf(i) + 1);
    else delete b.dataset.nav;
    b.classList.toggle(
      "next",
      running && !!s.spin?.nav && nextReel(s.spin) === i,
    );
    if (!reveal.active) drawReel(s, reels[i], i, running);
  });
  paintControls(action());
  const next = debug?.refresh({ lock });
  if (next !== undefined && !$("panel").open && !showing() && !reveal.active)
    autoTimer = setTimeout(play, next);
}
function play() {
  if ($("panel").open) return;
  const auto = automatic();
  const command = action();
  if (command === "skip") return reveal.active ? reveal.skip() : endMovie();
  if (command === "stop") return stopNext();
  if (command === "credit") return credit();
  if (command === "push" && s.attack) {
    unlock(sound, s);
    const { step } = s.attack;
    const amount = tapNote(s);
    pick(step, amount, !s.attack);
    if (!auto) feedback(s, s.attack ? "push" : "win");
    save();
    update();
    if (broke(s)) credit();
    return;
  }
  if (command === "bet") {
    if (!maxBet(s)) return;
    unlock(sound, s);
    chime("bet");
    feedback(s, "bet");
    save();
    update();
    return;
  }
  const pending = s.pendingReveal;
  const from = pending ? s.positions.slice() : null;
  if (!(debug ? debug.startSpin() : start(s))) return;
  stopCabinetSamples();
  clearLightGuide();
  strikeLever();
  if (!auto) feedback(s, "lever");
  unlock(sound, s);
  const signal = signalFor(s);
  if (signal) chime(signal);
  else lever();
  save();
  if (pending && from && s.moviesMode !== "off" && (debug?.speed() ?? 1) === 1)
    reveal.start(pending, from);
  update();
}
function stopNext() {
  if (!s.spin) return;
  const i = nextReel(s.spin);
  if (i !== undefined) halt(i);
}
function halt(i: number) {
  if (
    $("panel").open ||
    showing() ||
    reveal.active ||
    !s.spin ||
    s.spin.stopped.includes(i)
  )
    return;
  const auto = automatic();
  const part = instrument(s);
  if (!auto) {
    feedback(s, "stop");
    scoreTap(s, i);
    unlock(sound, s);
  }
  const spin = s.spin;
  const wasBoosted = s.mode === "normal" && s.boost > 0;
  const prior = {
    hits: s.hits,
    mode: s.mode,
    bonusType: s.bonusType,
    czAnnounced: s.czAnnounced,
    extra: s.extra,
  };
  playLane(i, part, s);
  if (!stop(s, i, auto ? undefined : reelTime(reels[i]))) return;
  stopCabinetSamples();
  const change = !s.spin && !auto ? captureSceneChange(s) : undefined;
  const announced = confirmed(prior, spin, s);
  if (!s.spin) {
    debug?.finishSpin();
    debug?.auto.result(s, debug.preferences.autoPause);
    const clip = s.lastClip;
    syncSound(sound, s);
    if (clip) {
      const prelude = ["drum", "guitar", "duo", "encore"].includes(clip);
      if (s.moviesMode === "off" || (s.moviesMode === "major" && prelude)) {
        if (!announced) chime(clip);
      } else
        playMovie(
          clip,
          () => {
            syncSound(sound, s);
            update();
          },
          { announced },
        );
    } else if (s.legend?.value) {
      pick(
        (s.legend.gains - 1) % 7,
        s.legend.value,
        s.legend.value >= 300 ||
          (prior.mode === "legend" && s.mode === "bonus"),
      );
    } else if (!announced && (s.pay || s.replay))
      chime(s.replay ? "replay" : s.pay === 15 ? "bell" : "rare");
  }
  save();
  update();
  playStopSample(wasBoosted);
  change?.();
  if (lightsOnAward(prior, spin, s))
    playLightGuide({ light: s.moviesMode === "major", shortFallback: true });
  else if (announced) playAwardSound("bonus");
  if (broke(s)) credit();
}
function dialog(title: string, html: string) {
  debug?.stop();
  clearLightGuide();
  endMovie();
  $("content").innerHTML = "<h2>" + title + "</h2>" + html;
  $("panel").showModal();
  $("panel").scrollTop = 0;
  update();
}
$("panel").onclose = () => {
  leaveSession();
  endMovie();
  syncSound(sound, s);
  update();
};
function showCredit(state: typeof s, confirm: () => void) {
  dialog(
    "安心めるちゃもクレジット",
    "<p>3枚掛けに必要なメダルが足りません。</p><p>所持 " +
      state.coins +
      " 枚　累計借入 " +
      state.loan +
      ' 枚</p><button class="primary" id="borrow">500枚借りる</button><p>ゲーム内専用の無料メダルです。課金・換金はありません。</p>',
  );
  $("borrow").onclick = confirm;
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
    persist(localStorage, next);
  } catch {
    return false;
  }
  clearLightGuide();
  ({ s, sound } = next);
  debug?.restore(next.debug);
  Object.assign(levels, next.levels);
  $("warning").hidden = true;
  $("panel").close();
  update();
  if (broke(s)) credit();
  return true;
}
function data() {
  showStats(s, dialog, () => transferPanel(snapshot, dialog, importSave, data));
}
$("data").onclick = data;
$("menu").onclick = () => settings(s, dialog, save, sound);
for (const id of ["lever", "lowerPanel"] as const)
  bindCabinetControl($(id), play);
$("attack").onclick = play;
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
document.addEventListener("keydown", (e) => {
  if (
    debug?.handlesKeys(e) ||
    e.repeat ||
    $("panel").open ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return;
  if (e.code === "Space") {
    e.preventDefault();
    play();
  }
  if (["1", "2", "3"].includes(e.key)) halt(+e.key - 1);
});
document.addEventListener("visibilitychange", () => {
  syncSound(sound, s);
  filmVisibility();
  if (!document.hidden) update();
  if (document.hidden) {
    clearLightGuide();
    debug?.auto.stop();
    update();
  }
});
update();
if (broke(s)) credit();
else showDemo(s, debug?.preferences.force ?? "");
if (
  import.meta.env.PROD &&
  !debugBuild &&
  "serviceWorker" in navigator &&
  location.protocol !== "file:"
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* Play online when storage is restricted. */
    });
  });
}
