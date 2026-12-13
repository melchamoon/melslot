import { $, element } from "../dom.ts";
import type { Action } from "../dom.ts";
import type { Flag, GameState } from "../engine/types.ts";
import { flags, isFlag, defaultSetting } from "../engine/rules.ts";
import { broke } from "../engine/game.ts";
import { chime, stopVoice } from "../audio.ts";
import { endMovie, playMovie, resumeFilmScore, showing } from "../movie.ts";
import type { Film } from "../movie.ts";
import { AutoPlay } from "./auto.ts";
import { drawer } from "./drawer.ts";
import { isFilm } from "./view.ts";
import { debugPreferences } from "./preferences.ts";
import type { DebugPreferences } from "./preferences.ts";
import { keepScreen, setupScreen } from "./screen.ts";
import styles from "./menu.css?inline";

interface Cabinet {
  state: () => GameState;
  fast: () => boolean;
  save: Action;
  update: Action;
  credit: Action;
  cancelReservation: Action;
  unlock: Action;
  resume: Action;
}

export function setupDebug(host: Cabinet) {
  // Keep local styles inside the same build-time branch as the controls.
  const style = document.createElement("style");
  style.textContent = styles;
  document.head.append(style);
  const view = drawer();
  const auto = new AutoPlay();
  const preferences = debugPreferences();
  const waitToggle = element(HTMLInputElement, "#debugFast");
  const start = $("auto");
  const label = element("span", start);
  const speedLabel = element("i", start);
  const speed = () => (auto.running && host.fast() ? preferences.autoSpeed : 1);
  const presets = document.querySelectorAll<HTMLButtonElement>("[data-demo]");
  const previews =
    document.querySelectorAll<HTMLButtonElement>("[data-preview]");
  let preview: Film | null = null;
  const active = () => auto.running && !document.hidden && !$("panel").open;
  setupScreen(active);

  function stop() {
    auto.stop();
    view.close();
  }
  function restore(next?: DebugPreferences) {
    auto.stop();
    Object.assign(preferences, next ?? debugPreferences());
  }
  function commit() {
    host.save();
    host.update();
  }
  function toCabinet() {
    view.close();
    $("start").focus({ preventScroll: true });
  }
  function setFlag(flag: Flag | "") {
    preferences.force = flag;
    commit();
    toCabinet();
  }
  function chooseFlag(value: string) {
    if (value === "" || isFlag(value)) setFlag(value);
  }
  for (const button of presets)
    button.onclick = () => chooseFlag(button.dataset.demo ?? "");
  $("force").onchange = () => chooseFlag($("force").value);
  $("cancelFlag").onclick = () => setFlag("");
  $("setting").onchange = () => {
    const setting = ([1, 2, 3, 4, 5, 6] as const)[$("setting").selectedIndex];
    host.state().setting = setting ?? defaultSetting;
    commit();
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
    commit();
  }
  for (const id of ["autoSpeed", "autoLimit", "autoPause"] as const)
    $(id).onchange = options;
  waitToggle.onchange = () => $("fast").click();
  start.onclick = () => {
    if (broke(host.state())) return host.credit();
    host.cancelReservation();
    if (auto.running) auto.stop();
    else {
      if (preview) endMovie();
      auto.begin(host.state().games, preferences.autoLimit);
    }
    host.unlock();
    resumeFilmScore();
    chime("auto");
    host.update();
    toCabinet();
  };

  function previewFilm(id: Film) {
    auto.stop("プレビューで停止");
    host.cancelReservation();
    endMovie();
    stopVoice();
    host.unlock();
    preview = id;
    playMovie(
      id,
      () => {
        preview = null;
        host.resume();
        host.update();
      },
      undefined,
      true,
    );
    host.update();
    toCabinet();
  }
  $("endPreview").onclick = endMovie;
  for (const button of previews) {
    const id = button.dataset.preview;
    if (!id || !isFilm(id)) continue;
    button.onclick = () => previewFilm(id);
  }

  function syncChoice(field: HTMLSelectElement, value: string | number) {
    if (field.value !== String(value)) field.value = String(value);
  }
  function displayAuto(s: GameState) {
    const { running, target, started, message } = auto;
    const remaining = target ? Math.max(0, target - s.games) : 0;
    keepScreen(active());
    waitToggle.checked = host.fast();
    $("autoLimit").disabled = running;
    syncChoice($("autoSpeed"), preferences.autoSpeed);
    syncChoice($("autoLimit"), preferences.autoLimit);
    syncChoice($("autoPause"), preferences.autoPause);
    $("speedHint").textContent = host.fast()
      ? "ウェイト解除中は選んだ速度で進みます。"
      : "通常は4.1秒間隔です。倍速はウェイト解除中に有効です。";
    $("autoStatus").textContent = running
      ? s.games - started + " G 消化"
      : message;
    start.setAttribute("aria-pressed", String(running));
    label.textContent = running ? "オート停止" : "オート開始";
    const count = running ? remaining : preferences.autoLimit;
    speedLabel.textContent = "×" + (host.fast() ? preferences.autoSpeed : 1);
    start.dataset.limit = count
      ? (running ? "残り " : "") + count + " G"
      : "上限なし";
    $("debugToggle").classList.toggle("active", running);
  }

  let lastFlag: Flag | "" | null = null;
  let lastFilm: Film | null | undefined;
  function refresh(pace: { lock: boolean; reach: boolean; waiting: boolean }) {
    const s = host.state();
    const flag = preferences.force;
    syncChoice($("setting"), s.setting);
    if (lastFlag !== flag) {
      lastFlag = flag;
      $("force").value = flag;
      $("queued").textContent = flag ? "次回　" + flags[flag] : "";
      $("debugQueue").textContent = flag ? flags[flag] : "通常抽選";
      $("cancelFlag").disabled = !flag;
      for (const btn of presets)
        btn.setAttribute("aria-pressed", String(flag === btn.dataset.demo));
    }
    if (preview !== lastFilm) {
      lastFilm = preview;
      $("endPreview").disabled = !preview;
      for (const btn of previews)
        btn.setAttribute(
          "aria-pressed",
          String(preview === btn.dataset.preview),
        );
    }
    displayAuto(s);
    return auto.delay(s, speed(), {
      ...pace,
      fast: host.fast(),
      movie: showing(),
      recap: !$("recap").hidden,
    });
  }

  return {
    preferences,
    restore,
    refresh,
    auto,
    speed,
    stop,
    handlesKeys: view.handlesKeys,
  };
}
