import { enterDaily, isDailyPlace } from "../daily-stage.ts";
import { stageLengths } from "../engine/boost.ts";
import { drawScenery, hasScenery } from "../scenery.ts";
import { beforeSettlement, holdScene } from "../scene-view.ts";
import { settings } from "../engine/settings.ts";
import { $, element } from "../dom.ts";
import type { Action } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { defaultSetting } from "../engine/rules.ts";
import { initial, borrow, broke, maxBet } from "../engine/game.ts";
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
import { chosenArt, setupOuting } from "./outing.ts";
import { startDebug, stopDebug } from "./draw.ts";
import { describe } from "./draw-plans.ts";
import { inviteDetails, placeTalk } from "./talk-stage.ts";
import { setupTalks, type TalkRequest } from "./talk-view.ts";
import { talks } from "../talks.ts";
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
  // Run the real cabinet on a copy. Nothing is saved until it is put back.
  sandbox: (state?: GameState) => void;
  play: Action;
}

// A comfortable pace for reading one line per stop.
const talkPace = 1100;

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
  let preview: Preview | "guide" | "talk" | null = null;
  let rehearsal:
    { prefs: DebugPreferences; games: number; timer?: number } | undefined;
  const active = () => auto.running && !document.hidden && !$("panel").open;
  setupScreen(active);

  function stop() {
    if (rehearsal) endPreview();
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
    delete preferences.talk;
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
  // A conversation one lever ahead, on a cabinet with nothing else running.
  function prepareTalk(prefs: DebugPreferences, request: TalkRequest) {
    const own = host.state();
    const state = structuredClone(resetForScene(own));
    const { id, ending, enters } = request;
    placeTalk(state, id, own.daily);
    if (state.daily.place === own.daily.place && own.scenery)
      state.scenery = { ...own.scenery };
    const details = inviteDetails(id, enters);
    prefs.force = details ? "boost" : "";
    delete prefs.details;
    delete prefs.talk;
    if (details) prefs.details = details;
    else prefs.talk = { id, ...(ending ? { ending } : {}) };
    prefs.skipParkGate = true;
    return state;
  }
  function endRehearsal() {
    if (!rehearsal) return;
    clearTimeout(rehearsal.timer);
    rehearsal = undefined;
    preview = null;
    element(HTMLButtonElement, "#endTalk").disabled = true;
    host.sandbox();
  }
  function rehearse(request: TalkRequest, playing: boolean) {
    const prefs = debugPreferences();
    const state = prepareTalk(prefs, request);
    // Going to the third game shows the training room itself.
    const games = talks.get(request.id)?.turns.length ?? 1;
    perform(state, prefs, request.enters && games === 3 ? 2 : games, playing);
  }
  // The lever that announces an ordinary bonus, with a chosen picture.
  function rehearseNotice(premiere: string) {
    const prefs = debugPreferences();
    const state = structuredClone(resetForScene(host.state()));
    if (broke(state)) borrow(state);
    prefs.force = "judge";
    prefs.details = describe("judge", { kind: "bonus", premiere }).data;
    prefs.skipParkGate = true;
    if (!startDebug(state, prefs)) return;
    delete state.reply;
    const before = beforeSettlement(state);
    for (const reel of state.spin?.nav ?? [0, 1, 2])
      stopDebug(state, prefs, reel);
    holdScene(state, before);
    perform(state, prefs, 1, false);
  }
  function perform(
    state: GameState,
    prefs: DebugPreferences,
    games: number,
    playing: boolean,
  ) {
    if (broke(state)) borrow(state);
    maxBet(state);
    host.sandbox(state);
    preview = "talk";
    const run = { prefs, games, timer: 0 };
    rehearsal = run;
    element(HTMLButtonElement, "#endTalk").disabled = false;
    host.unlock();
    host.update();
    toCabinet();
    const step = () => {
      if (rehearsal !== run) return;
      host.play();
      if (playing && rehearsal === run)
        run.timer = window.setTimeout(step, talkPace);
    };
    run.timer = window.setTimeout(step, talkPace);
  }
  const waitingTalk = setupTalks(
    preferences,
    (action, request) => {
      auto.stop("プレビューで停止");
      endPreview();
      if (action !== "reserve") {
        rehearse(request, action === "play");
        return;
      }
      const state = prepareTalk(preferences, request);
      delete preferences.fixedStory;
      delete preferences.inFlight;
      delete preferences.judge;
      host.replaceState(state);
      commitDraw();
    },
    endRehearsal,
  );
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
      delete preferences.talk;
      commitDraw();
    },
    waitingTalk,
  );
  const displayOuting = setupOuting(host.state, commitDraw);
  $("setting").onchange = () => {
    const setting = settings[$("setting").selectedIndex];
    host.state().setting = setting ?? defaultSetting;
    commit();
  };
  const destination = element(HTMLSelectElement, "#dailyPlace");
  const picture = element(HTMLSelectElement, "#scenery");
  destination.onchange = () => {
    picture.disabled = !hasScenery(destination.value);

    const alt = picture.querySelector('option[value="alt"]');
    if (alt)
      alt.textContent =
        destination.value === "training-room"
          ? "小さな変化"
          : "小さな変化（Aのみ）";
    if (picture.disabled) picture.value = "normal";
  };
  $("moveDaily").onclick = () => {
    const place = destination.value;
    const studio = place === "training-room";
    if (!studio && !isDailyPlace(place)) return;
    auto.stop();
    const state = host.state();
    const reset = needsSceneReset(state);
    const next = reset ? resetForScene(state) : { ...state };
    delete next.reply;
    delete next.scene;
    if (studio) {
      next.boost = stageLengths[0];
      next.boostView = "stage";
    } else next.daily = enterDaily(place, chosenArt());
    // The record of this arrival, so the next lever does not draw again.
    next.scenery =
      picture.value === "auto"
        ? drawScenery(place)
        : { place, alt: picture.value === "alt" };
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

  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-session-preview]",
  )) {
    button.onclick = () => {
      auto.stop();
      endPreview();
      const state = resetForScene(host.state());
      const prefs = debugPreferences();
      const route = button.dataset.sessionPreview;
      prefs.force = route === "opening" ? "cz" : "extra";
      prefs.details = describe(prefs.force, {
        game: "4",
        result:
          route === "revive" ? "revive" : route === "legend" ? "auto" : "now",
        role: route === "legend" ? "middleCherry" : "miss",
        timing: "lever",
        chime: element(HTMLSelectElement, "#sessionChime").value,
      }).data;
      perform(state, prefs, 2, true);
    };
  }
  function endPreview() {
    endRehearsal();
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
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-notice]",
  ))
    button.onclick = () => {
      auto.stop("プレビューで停止");
      endPreview();
      rehearseNotice(button.dataset.notice ?? "none");
    };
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

  type Playing = Preview | "guide" | "talk";
  let lastFilm: Playing | null | undefined;
  function refresh(pace: { reveal: boolean }) {
    $("debug-run").inert = pace.reveal;
    $("debug-films").inert = pace.reveal;
    const s = host.state();
    syncChoice($("setting"), s.setting);
    displayDraw(s);
    displayOuting();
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
    preferences,
    judgeKind() {
      if (host.state().judge?.step !== "ready") return undefined;
      const kind = preferences.judge?.kind;
      return kind === "bonus" || kind === "double" || kind === "blue"
        ? kind
        : undefined;
    },
    startSpin() {
      if (!rehearsal) return startDebug(host.state(), preferences);
      // The lever after the last line gives the cabinet back.
      if (rehearsal.games-- < 1) {
        endRehearsal();
        return false;
      }
      return startDebug(host.state(), rehearsal.prefs);
    },
    stopReel: (index: number, elapsed?: number) =>
      stopDebug(host.state(), rehearsal?.prefs ?? preferences, index, elapsed),
    restore,
    refresh,
    auto,
    speed,
    stop,
    handlesKeys: view.handlesKeys,
  };
}
