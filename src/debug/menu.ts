import { setupSkillDebug } from "./skills.ts";
import { setupDataDebug } from "./data.ts";
import { prepareParody } from "./parody.ts";
import { beforeSettlement, holdScene } from "../scene-view.ts";
import { settings } from "../engine/settings.ts";
import { $, element } from "../dom.ts";
import type { Action, Dialog } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { defaultSetting } from "../engine/rules.ts";
import { initial, borrow, broke, maxBet } from "../engine/game.ts";
import {
  canScoreFilm,
  chime,
  levels,
  openTrial,
  previewEntrance,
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
import { screenPlace } from "../story.ts";
import { prepareTalk, setupBooking } from "./booking.ts";
import { resetForScene } from "./scenes.ts";
import { setupDraw } from "./draw-view.ts";
import { setupPlaces } from "./place-view.ts";
import { setupStages } from "./stage-view.ts";
import { segment } from "./segments.ts";
import { startDebug, stopDebug } from "./draw.ts";
import { describe } from "./draw-plans.ts";
import { routeTurns } from "./talk-stage.ts";
import { setupTalks, talkLabel, type TalkRequest } from "./talk-view.ts";
import { talks } from "../talks.ts";
import { AutoPlay } from "./auto.ts";
import { drawer } from "./drawer.ts";
import {
  films,
  isPreview,
  notices,
  type Preview,
  sessionPreviews,
} from "./view.ts";
import { autoSpeeds, debugPreferences } from "./preferences.ts";
import type { DebugPreferences } from "./preferences.ts";
import { keepScreen, setupScreen } from "./screen.ts";
import { keepSelection } from "./selection.ts";
import { replayStartup } from "./startup.ts";
import { showShrine } from "../shrine.ts";
import { setupWait } from "./wait.ts";
import { wholeCabinet } from "./whole.ts";
import styles from "./menu.css?inline";

interface Cabinet {
  state: () => GameState;
  dialog: Dialog;
  save: Action;
  replaceState: (state: GameState) => void;
  changeScreen: (state: GameState, jump?: boolean) => void;
  update: Action;
  credit: Action;
  showCredit: (state: GameState, confirm: Action) => void;
  unlock: Action;
  resume: Action;
  // Run the real cabinet on a copy. Nothing is saved until it is put back.
  sandbox: (state?: GameState) => void;
  play: Action;
}

interface Playing {
  id: Preview | "guide" | "talk";
  title: string;
}

// A comfortable pace for reading one line per stop.
const talkPace = 1100;

export function setupDebug(host: Cabinet) {
  // Keep local styles inside the same build-time branch as the controls.
  const style = document.createElement("style");
  style.textContent = styles;
  document.head.append(style);
  const view = drawer((from, to) => {
    if ((from === "films" || from === "parody") && to !== from && preview)
      endPreview();
    if (to === "talk") talkList.enter();
  });
  const auto = new AutoPlay();
  const preferences = debugPreferences();
  const start = $("auto");
  const label = element("span", start);
  const speedButton = $("autoSpeedStep");
  const speedLabel = element("strong", speedButton);
  const speed = () => (auto.running ? preferences.autoSpeed : 1);
  const wait = setupWait();
  const refreshSkills = setupSkillDebug(host.state, () => {
    auto.stop();
    commitDraw();
  });
  const previews =
    document.querySelectorAll<HTMLButtonElement>("[data-preview]");
  const setting = segment("setting");
  const autoSpeed = segment("autoSpeed");
  const autoLimit = segment("autoLimit");
  let preview: Playing | null = null;
  let rehearsal:
    | {
        prefs: DebugPreferences;
        games: number;
        timer?: number;
        manual: boolean;
      }
    | undefined;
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
    delete preferences.skyLuck;
    delete preferences.climbLuck;
    delete preferences.payNote;
    Object.assign(preferences, next ?? debugPreferences());
    if (!host.state().spin?.forced) delete preferences.inFlight;
    booking.forget();
    displayDraw(host.state());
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
  function endRehearsal() {
    if (!rehearsal) return;
    clearTimeout(rehearsal.timer);
    rehearsal = undefined;
    preview = null;
    host.sandbox();
  }
  function rehearse(request: TalkRequest, playing: boolean) {
    const prefs = debugPreferences();
    const state = prepareTalk(host.state(), prefs, request);
    const talk = talks.get(request.id);
    perform(state, prefs, {
      title: "会話　" + (talk ? talkLabel(talk) : request.id),
      games: talk ? routeTurns(talk, request.route).length : 1,
      playback: playing ? "auto" : "once",
    });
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
    perform(state, prefs, {
      title: notices[premiere][0],
      games: 1,
      playback: "once",
    });
  }
  function perform(
    state: GameState,
    prefs: DebugPreferences,
    {
      title,
      games,
      playback,
    }: { title: string; games: number; playback: "manual" | "once" | "auto" },
  ) {
    if (broke(state)) borrow(state);
    maxBet(state);
    host.sandbox(state);
    preview = { id: "talk", title };
    const run = { prefs, games, timer: 0, manual: playback === "manual" };
    rehearsal = run;
    host.unlock();
    host.update();
    toCabinet();
    if (playback === "manual") return;
    const step = () => {
      if (rehearsal !== run) return;
      host.play();
      if (playback === "auto" && rehearsal === run)
        run.timer = window.setTimeout(step, talkPace);
    };
    run.timer = window.setTimeout(step, talkPace);
  }
  const leavePreview = () => {
    if (preview) endPreview();
  };
  const booking = setupBooking({
    ...host,
    preferences,
    leavePreview,
    stopAuto: () => auto.stop(),
    done: commitDraw,
  });
  const talkList = setupTalks(
    preferences,
    () => screenPlace(host.state()),
    (action, request) => {
      if (action === "reserve") return booking.takeTalk(request);
      auto.stop("プレビューで停止");
      endPreview();
      rehearse(request, action === "play");
    },
  );
  const displayDraw = setupDraw(preferences, booking, commit);
  const displayPlaces = setupPlaces(
    host.state,
    (visit) => booking.move(visit),
    commitDraw,
  );
  const displayStages = setupStages(
    preferences,
    (id) => booking.takeStage(id),
    commit,
  );
  const clearSelection = keepSelection();
  setupDataDebug(host, clearSelection, () => {
    booking.settle();
    commit();
  });
  $("resetState").onclick = () => booking.reset();
  setting.group.onchange = () => {
    host.state().setting =
      settings.find((n) => String(n) === setting.value) ?? defaultSetting;
    commit();
  };

  function options() {
    const next = debugPreferences({
      debug: {
        ...preferences,
        autoLimit: Number(autoLimit.value),
        autoSpeed: Number(autoSpeed.value),
        autoPause: $("autoPause").value,
      },
    });
    Object.assign(preferences, next);
    auto.nextAt = 0;
    displayAuto(host.state());
    commit();
  }
  for (const field of [autoSpeed.group, autoLimit.group, $("autoPause")])
    field.onchange = options;
  speedButton.onclick = () => {
    const index = autoSpeeds.indexOf(preferences.autoSpeed);
    autoSpeed.value = autoSpeeds[(index + 1) % autoSpeeds.length];
    options();
  };
  start.onclick = () => {
    if (broke(host.state())) return host.credit();
    if (auto.running) auto.stop();
    else {
      leavePreview();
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
      const route = button.dataset.sessionPreview ?? "";
      if (route === "legend") {
        // Start the last guaranteed part with a DUAL destination already secured.
        state.mode = "extra";
        state.left = 5;
        state.run = { part: 3, clear: false, locked: true, drive: true };
        prefs.force = "miss";
      } else {
        prefs.force =
          route === "opening" ? "cz" : route === "high" ? "high" : "extra";
        prefs.details = describe(prefs.force, {
          game: "4",
          part: "3",
          result: "now",
          role: "miss",
        }).data;
      }
      const [title] = sessionPreviews[route];
      perform(state, prefs, { title, games: 2, playback: "auto" });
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
    preview = { id: "guide", title: "擬似導光板" };
    playLightGuide({
      onEnd: () => {
        preview = null;
        host.update();
      },
    });
    host.update();
    toCabinet();
  };
  const toggleWhole = wholeCabinet();
  $("showWhole").onclick = () => {
    toggleWhole();
    toCabinet();
  };
  $("previewShrine").onclick = () => {
    auto.stop("プレビューで停止");
    endPreview();
    host.update();
    toCabinet();
    showShrine();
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
    preview = { id, title: films[id] };
    const score = filmScore(id, {
      levels,
      openTrial,
      previewEntrance,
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
    if (id === "session" || id === "high-session" || id === "wa-session")
      playSessionPreview(
        id === "session" ? "cz" : id === "wa-session" ? "extra" : "high",
        () => score.land(),
        done,
      );
    else playMovie(id, done, { score, stageMusic });
    host.update();
    toCabinet();
  }
  $("endPreview").onclick = endPreview;
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-parody]",
  ))
    button.onclick = () => {
      auto.stop("プレビューで停止");
      endPreview();
      const item = prepareParody(host.state(), button.dataset.parody ?? "");
      if (!item) return;
      const prefs = debugPreferences();
      prefs.force = "middleCherry";
      perform(item.state, prefs, {
        title: item.title,
        games: item.games + 1,
        playback: "manual",
      });
    };
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-notice]",
  ))
    button.onclick = () => {
      auto.stop("プレビューで停止");
      endPreview();
      rehearseNotice(button.dataset.notice ?? "none");
    };
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-startup]",
  ))
    button.onclick = () => {
      auto.stop("プレビューで停止");
      endPreview();
      host.update();
      toCabinet();
      void replayStartup(Number(button.dataset.startup));
    };
  for (const button of previews) {
    const id = button.dataset.preview;
    if (!id || !isPreview(id)) continue;
    button.onclick = () => previewFilm(id);
  }

  function syncChoice(
    field: { value: string | number },
    value: string | number,
  ) {
    if (field.value !== String(value)) field.value = String(value);
  }
  function displayAuto(s: GameState) {
    const { running, target, started, message } = auto;
    const remaining = target ? Math.max(0, target - s.games) : 0;
    keepScreen(active());
    autoLimit.group.disabled = running;
    syncChoice(autoSpeed, preferences.autoSpeed);
    syncChoice(autoLimit, preferences.autoLimit);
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

  let lastFilm: Playing | null | undefined;
  function refresh(pace: { reveal: boolean }) {
    $("debug-run").inert = pace.reveal;
    $("debug-films").inert = pace.reveal;
    $("debug-parody").inert = pace.reveal;
    const s = host.state();
    refreshSkills();
    syncChoice(setting, s.setting);
    displayDraw(s, preview?.title);
    displayPlaces();
    displayStages(s);
    talkList.display();
    if (preview !== lastFilm) {
      lastFilm = preview;
      $("previewGuide").setAttribute(
        "aria-pressed",
        String(preview?.id === "guide"),
      );
      for (const btn of previews)
        btn.setAttribute(
          "aria-pressed",
          String(preview?.id === btn.dataset.preview),
        );
    }
    displayAuto(s);
    return auto.delay(s, speed(), {
      ...pace,
      movie: blockingMovie(),
      recap: s.resultBet || s.judge?.step === "ready" || !$("recap").hidden,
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
    /** The lever after a rehearsal gives the cabinet back. */
    leaves() {
      if (
        !rehearsal ||
        rehearsal.games > 0 ||
        (rehearsal.manual && host.state().judge?.step === "win")
      )
        return false;
      endRehearsal();
      return true;
    },
    startSpin() {
      if (!rehearsal) {
        booking.settle();
        return startDebug(host.state(), preferences);
      }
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
    // A fast auto also leaves out the effects that would hold the reels.
    reelWait: () => (speed() > 1 ? 0 : wait()),
    stop,
    handlesKeys: view.handlesKeys,
  };
}
