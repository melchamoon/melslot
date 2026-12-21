import { isDailyPlace, newDaily } from "../daily-stage.ts";
import { bindFreeze } from "./freeze-panel.ts";
import { freezePreview } from "./freeze-preview.ts";
import { settings } from "../engine/settings.ts";
import { $, element } from "../dom.ts";
import type { Action } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { defaultSetting } from "../engine/rules.ts";
import { initial, borrow, broke } from "../engine/game.ts";
import {
  canScoreFilm,
  chime,
  levels,
  openTrial,
  previewSample,
} from "../audio.ts";
import { bonusSong, musicPlan } from "../zone-music.ts";
import { isBonusMusic } from "../bonus-track.ts";
import { filmScore } from "./film-sound.ts";
import { clearLightGuide, playLightGuide } from "../light-guide.ts";
import {
  blockingMovie,
  endMovie,
  playMovie,
  playSessionPreview,
  resumeFilmScore,
} from "../movie.ts";
import { needsSceneReset, resetForScene } from "./scenes.ts";
import { setupDraw } from "./draw-view.ts";
import { startDebug, stopDebug } from "./draw.ts";
import { AutoPlay } from "./auto.ts";
import { drawer } from "./drawer.ts";
import { isPreview, type Preview } from "./view.ts";
import { autoSpeeds, debugPreferences } from "./preferences.ts";
import type { DebugPreferences } from "./preferences.ts";
import { keepScreen, setupScreen } from "./screen.ts";
import styles from "./menu.css?inline";

interface Cabinet {
  state: () => GameState;
  save: Action;
  replaceState: (state: GameState) => void;
  changeDaily: (state: GameState) => void;
  update: Action;
  credit: Action;
  showCredit: (state: GameState, confirm: Action) => void;
  unlock: Action;
  resume: Action;
}

export function setupDebug(host: Cabinet) {
  // Keep local styles inside the same build-time branch as the controls.
  const style = document.createElement("style");
  style.textContent = styles;
  document.head.append(style);
  const view = drawer(() => {
    if (preview) endPreview();
  });
  const auto = new AutoPlay();
  const preferences = debugPreferences();
  const start = $("auto");
  const label = element("span", start);
  const speedButton = $("autoSpeedStep");
  const speedLabel = element("strong", speedButton);
  const speed = () => (auto.running ? preferences.autoSpeed : 1);
  const previews =
    document.querySelectorAll<HTMLButtonElement>("[data-preview]");
  let preview: Preview | "guide" | "freeze" | null = null;
  const active = () => auto.running && !document.hidden && !$("panel").open;
  setupScreen(active);

  let cancelFreeze: (() => void) | undefined;
  function stop() {
    if (cancelFreeze) endPreview();
    auto.stop();
    view.close();
  }
  function restore(next?: DebugPreferences) {
    auto.stop();
    delete preferences.skipParkGate;
    delete preferences.fixedStory;
    delete preferences.details;
    delete preferences.inFlight;
    delete preferences.judge;
    Object.assign(preferences, next ?? debugPreferences());
    if (!host.state().spin?.forced) delete preferences.inFlight;
    displayDraw(host.state(), true);
  }
  function commit() {
    host.save();
    host.update();
  }
  function toCabinet() {
    view.close();
    $("lowerPanel").focus({ preventScroll: true });
  }
  function commitDraw() {
    commit();
    toCabinet();
  }
  const displayDraw = setupDraw(
    preferences,
    commitDraw,
    (flag, details, fixedStory) => {
      auto.stop();
      const state = host.state();
      if (needsSceneReset(state)) {
        delete preferences.inFlight;
        delete preferences.judge;
        host.replaceState(resetForScene(state));
      } else if (preview) endPreview();
      if (fixedStory) preferences.fixedStory = true;
      else delete preferences.fixedStory;
      preferences.force = flag;
      preferences.details = details;
      commitDraw();
    },
  );
  $("setting").onchange = () => {
    const setting = settings[$("setting").selectedIndex];
    host.state().setting = setting ?? defaultSetting;
    commit();
  };
  $("moveDaily").onclick = () => {
    const place = element(HTMLSelectElement, "#dailyPlace").value;
    if (!isDailyPlace(place)) return;
    auto.stop();
    const state = host.state();
    const reset = needsSceneReset(state);
    const next = reset ? resetForScene(state) : { ...state };
    delete next.reply;
    delete next.scene;
    next.daily = { ...newDaily(), place };
    if (reset) {
      const { autoSpeed, autoLimit, autoPause } = preferences;
      restore({ force: "", autoSpeed, autoLimit, autoPause });
    }
    preferences.skipParkGate = true;
    host.changeDaily(next);
    toCabinet();
  };
  $("resetState").onclick = () => {
    auto.stop();
    host.replaceState(resetForScene(host.state()));
    const { autoSpeed, autoLimit, autoPause } = preferences;
    restore({ force: "", autoSpeed, autoLimit, autoPause });
    commitDraw();
  };

  function options() {
    const next = debugPreferences({
      debug: {
        ...preferences,
        autoLimit: Number($("autoLimit").value),
        autoSpeed: Number($("autoSpeed").value),
        autoPause: $("autoPause").value,
      },
    });
    Object.assign(preferences, next);
    auto.nextAt = 0;
    displayAuto(host.state());
    commit();
  }
  for (const id of ["autoSpeed", "autoLimit", "autoPause"] as const)
    $(id).onchange = options;
  speedButton.onclick = () => {
    const index = autoSpeeds.indexOf(preferences.autoSpeed);
    $("autoSpeed").value = String(autoSpeeds[(index + 1) % autoSpeeds.length]);
    options();
  };
  start.onclick = () => {
    if (broke(host.state())) return host.credit();
    if (auto.running) auto.stop();
    else {
      if (preview) endPreview();
      auto.begin(host.state().games, preferences.autoLimit);
    }
    host.unlock();
    resumeFilmScore();
    chime("auto");
    host.update();
    toCabinet();
  };

  bindFreeze((plan) => {
    auto.stop("プレビューで停止");
    endPreview();
    host.unlock();
    preview = "freeze";
    $("playFreeze").setAttribute("aria-pressed", "true");
    cancelFreeze = freezePreview(plan, host.state().positions, endPreview);
    host.update();
    toCabinet();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && cancelFreeze) endPreview();
  });
  function endPreview() {
    if (cancelFreeze) {
      cancelFreeze();
      cancelFreeze = undefined;
      $("playFreeze").removeAttribute("aria-pressed");
      preview = null;
      host.resume();
      host.update();
      return;
    }
    clearLightGuide();
    endMovie();
  }
  $("previewGuide").onclick = () => {
    auto.stop("プレビューで停止");
    endPreview();
    host.unlock();
    preview = "guide";
    playLightGuide({
      onEnd: () => {
        preview = null;
        host.update();
      },
    });
    host.update();
    toCabinet();
  };
  $("previewCredit").onclick = () => {
    const sample = initial();
    sample.coins = 0;
    sample.loan = host.state().loan;
    host.showCredit(sample, () => {
      borrow(sample);
      $("panel").close();
    });
    $("borrow").insertAdjacentHTML(
      "beforebegin",
      '<p id="creditPreviewNote"><b>プレビュー</b> 残高・記録は変わりません。</p>',
    );
    $("borrow").insertAdjacentHTML(
      "afterend",
      '<button id="cancelCreditPreview">キャンセル</button>',
    );
    $("borrow").setAttribute("aria-describedby", "creditPreviewNote loanTerms");
    $("cancelCreditPreview").onclick = () => $("panel").close();
  };
  function previewFilm(id: Preview) {
    auto.stop("プレビューで停止");
    endPreview();
    host.unlock();
    preview = id;
    const score = filmScore(id, {
      chime,
      levels,
      openTrial,
      previewSample,
      cabinetMusic: musicPlan(host.state()).mode,
    });
    const stageMusic =
      score.track && isBonusMusic(score.track) && canScoreFilm()
        ? bonusSong(score.track)
        : undefined;
    const done = () => {
      score.dispose();
      preview = null;
      host.resume();
      host.update();
    };
    if (id === "session" || id === "high-session")
      playSessionPreview(
        id === "session" ? "cz" : "high",
        () => score.land(),
        done,
      );
    else playMovie(id, done, { score, stageMusic });
    host.update();
    toCabinet();
  }
  $("endPreview").onclick = endPreview;
  for (const button of previews) {
    const id = button.dataset.preview;
    if (!id || !isPreview(id)) continue;
    button.onclick = () => previewFilm(id);
  }

  function syncChoice(field: HTMLSelectElement, value: string | number) {
    if (field.value !== String(value)) field.value = String(value);
  }
  function displayAuto(s: GameState) {
    const { running, target, started, message } = auto;
    const remaining = target ? Math.max(0, target - s.games) : 0;
    keepScreen(active());
    $("autoLimit").disabled = running;
    syncChoice($("autoSpeed"), preferences.autoSpeed);
    syncChoice($("autoLimit"), preferences.autoLimit);
    syncChoice($("autoPause"), preferences.autoPause);
    $("autoStatus").textContent = running
      ? s.games - started + " G 消化"
      : message;
    start.setAttribute("aria-pressed", String(running));
    label.textContent = running ? "オート停止" : "オート開始";
    const count = running ? remaining : preferences.autoLimit;
    speedLabel.textContent = "×" + preferences.autoSpeed;
    speedButton.setAttribute(
      "aria-label",
      `速度 ${preferences.autoSpeed}倍（切り替え）`,
    );
    start.dataset.limit = count
      ? (running ? "残り " : "") + count + " G"
      : "上限なし";
    $("debugToggle").classList.toggle("active", running);
  }

  let lastFilm: Preview | "guide" | "freeze" | null | undefined;
  function refresh(pace: { reveal: boolean }) {
    $("debug-run").inert = pace.reveal;
    $("debug-films").inert = pace.reveal;
    const s = host.state();
    syncChoice($("setting"), s.setting);
    displayDraw(s);
    if (preview !== lastFilm) {
      lastFilm = preview;
      $("endPreview").disabled = !preview;
      $("previewGuide").setAttribute(
        "aria-pressed",
        String(preview === "guide"),
      );
      for (const btn of previews)
        btn.setAttribute(
          "aria-pressed",
          String(preview === btn.dataset.preview),
        );
    }
    displayAuto(s);
    return auto.delay(s, speed(), {
      ...pace,
      movie: blockingMovie(),
      recap: s.resultBet || !$("recap").hidden,
    });
  }

  return {
    get previewingFreeze() {
      return !!cancelFreeze;
    },
    preferences,
    judgeKind() {
      if (host.state().judge?.step !== "ready") return undefined;
      const kind = preferences.judge?.kind;
      return kind === "bonus" || kind === "double" || kind === "blue"
        ? kind
        : undefined;
    },
    startSpin: () => startDebug(host.state(), preferences),
    stopReel: (index: number, elapsed?: number) =>
      stopDebug(host.state(), preferences, index, elapsed),
    restore,
    refresh,
    auto,
    speed,
    stop,
    handlesKeys: view.handlesKeys,
    openFreezePanel: view.openFreezePanel,
  };
}
