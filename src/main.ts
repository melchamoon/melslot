import { $ } from "./dom.ts";
import { keepScreen } from "./display-controls.ts";
import { signalFor } from "./engine/signal.ts";
import type { Flag, Snapshot } from "./engine/types.ts";
import { stageFilm } from "./stage-film.ts";
import { showDemo } from "./opening.ts";
import { showMotion, reverse } from "./effects.ts";
import { leaveSession } from "./session.ts";
import { onLever, onResult } from "./calls.ts";
import { transferPanel } from "./transfer.ts";
import {
  bindCenter,
  waitLeft,
  buttonAction,
  paint,
  nextReel,
  autoPause,
  feedback,
} from "./controls.ts";
import { showReach } from "./aim.ts";
import { tapNote } from "./engine/attack.ts";
import { asset } from "./files.ts";
import { restore, persist, key } from "./storage.ts";
import { instrument, displayRhythm, scoreTap } from "./rhythm.ts";
import { settings, showStats } from "./panels.ts";
import { locations, place } from "./story.ts";
import { gallery } from "./gallery.ts";
import { period, position, strips, wrap } from "./engine/reels.ts";
import {
  pick,
  syncSound,
  unlock,
  levels,
  playLane,
  lever,
  chime,
  speak,
  stopVoice,
} from "./audio.ts";
import {
  showing,
  playMovie,
  endMovie,
  filmVisibility,
  resumeFilmScore,
} from "./movie.ts";
import { setScene } from "./show.ts";
import {
  initial,
  maxBet,
  start,
  stop,
  broke,
  borrow,
  symbols,
  roles,
  flags,
} from "./engine/game.ts";

let s = initial(),
  fast = false,
  sound = true,
  auto = false,
  autoAt = 0,
  autoTarget = 0,
  reserved = false,
  force: Flag | "" = "",
  timer: ReturnType<typeof setTimeout>;
function warn(text: string) {
  $("warning").textContent = text;
  $("warning").hidden = false;
}
function load() {
  try {
    const saved = restore(localStorage);
    if (!saved) return false;
    ({ s, fast, sound, force } = saved);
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
  return { s, fast, sound, levels, force };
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
  reserved = false;
  auto = false;
  endMovie();
  if ($("panel").open) $("panel").close();
  syncSound(sound, s);
  update();
  if (broke(s)) credit();
});
const stops = [
  ...document.querySelectorAll<HTMLButtonElement>(".stops button"),
];
const reels = stops.map((btn, i) => {
  btn.onclick = () => halt(i);
  const el = document.createElement("div");
  el.className = "reel";
  el.onclick = () => halt(i);
  $("reels").append(el);
  return Object.assign(el, { started: 0 });
});
function drawReel(i: number, running: boolean) {
  const el = reels[i];
  const pos = position(s, i);
  const id = running ? "spin" : String(pos);
  if (el.dataset.id === id) return;
  const justStopped = el.dataset.id === "spin" && !running;
  el.dataset.id = id;
  el.classList.toggle("spinning", running);
  const strip = document.createElement("div");
  strip.className = "strip";
  if (running) {
    el.started = performance.now();
    strip.style.animationDuration = period + "ms";
  }
  if (justStopped) strip.classList.add("land");
  for (let n = -1; n < (running ? 23 : 3); n++) {
    const img = new Image();
    const index = strips[i][wrap(pos + n)];
    img.src = asset("assets/reels/" + symbols[index] + ".png");
    img.alt =
      running || n === 2
        ? ""
        : (Object.values(roles).find((r) => r[2] === index)?.[0] ??
          symbols[index]);
    strip.append(img);
  }
  el.replaceChildren(strip);
}
const wait = () => waitLeft(s.started, fast);
function action() {
  return buttonAction(s, { auto, waiting: wait() > 0, movie: showing() });
}
function update() {
  clearTimeout(timer);
  keepScreen(auto && !document.hidden && !$("panel").open);
  for (const id of ["games", "at", "hits", "coins", "pay"] as const)
    $(id).textContent = s[id].toLocaleString();
  for (const [id, on] of Object.entries({ fast, auto, sound }))
    $(id).setAttribute("aria-pressed", String(on));
  $("filmLine").hidden =
    s.subtitles === "off" ||
    (s.subtitles === "auto" &&
      sound &&
      levels.voice > 0 &&
      !!window.AudioContext);
  const speed = fast && auto ? s.autoSpeed : 1;
  const remaining = auto && autoTarget ? Math.max(0, autoTarget - s.games) : 0;
  $("auto").querySelector("span")!.textContent = remaining
    ? "残り" + remaining + "G"
    : "オート";
  $("auto").querySelector("i")!.textContent = speed > 1 ? "×" + speed : "⟳";
  $("stage").textContent = {
    normal: s.cue ? "セッション予告" : locations[place(s)],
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
            ? roles[s.bonusType][0]
            : "ボーナス",
  }[s.mode];
  $("count").textContent =
    s.mode === "normal"
      ? s.cue
        ? "残り " + s.cue.left + " G"
        : s.since + " G"
      : "残り " + s.left + (s.mode === "bonus" ? " 枚" : " G");
  const signal = signalFor(s);
  $("signalLamp").hidden = !signal;
  $("signalLamp").dataset.light = signal;
  $("signalLamp").textContent =
    signal === "victory" ? "V  LIVE !!" : "♪  CHANCE";
  setScene(s);
  const reach = showReach(s);
  stageFilm(
    s,
    reach || showing() || $("panel").open || !$("recap").hidden || speed > 1,
  );
  $("queued").textContent = force ? "次回　" + flags[force] : "";
  displayRhythm(s, auto || showing() || $("panel").open);
  stops.forEach((b, i) => {
    const running = !!s.spin && !s.spin.stopped.includes(i);
    b.disabled = !running;
    if (s.spin?.nav && running)
      b.dataset.nav = String(s.spin.nav.indexOf(i) + 1);
    else delete b.dataset.nav;
    b.classList.toggle("next", !!s.spin?.nav && nextReel(s.spin) === i);
    drawReel(i, running);
  });
  const lock = showMotion(s);
  const delay = wait();
  paint($("start"), action(), delay, reserved);
  // The inter-game pause and the cabinet wait run concurrently.
  if (!auto || s.spin || showing() || s.attack) autoAt = 0;
  else if (!autoAt)
    autoAt =
      Date.now() +
      (!$("recap").hidden ? (fast ? 1450 : 3000) : fast ? 320 : 650) / speed;
  if ($("panel").open || showing()) return;
  if (auto && s.spin)
    timer = setTimeout(
      stopNext,
      (lock
        ? fast
          ? 395
          : 840
        : reach
          ? fast
            ? 560
            : 1480
          : fast
            ? 180
            : 420) / speed,
    );
  else if (s.spin) return;
  else if (s.attack) {
    if (auto) timer = setTimeout(play, (fast ? 165 : 320) / speed);
  } else if (delay) timer = setTimeout(update, Math.min(delay, 100));
  else if (reserved) timer = setTimeout(play, 0);
  else if (auto) timer = setTimeout(play, Math.max(0, autoAt - Date.now()));
}
function play() {
  if ($("panel").open) return;
  const command = action();
  if (command === "skip") return endMovie();
  if (command === "stop") return stopNext();
  if (command === "credit") return credit();
  if (command === "wait") {
    if (!auto) {
      reserved = !reserved;
      unlock(sound, s);
      chime(reserved ? "cue" : "cancel");
      update();
    }
    return;
  }
  reserved = false;
  if (command === "push" && s.attack) {
    unlock(sound, s);
    const { step, kind } = s.attack;
    const amount = tapNote(s);
    pick(step, amount, !s.attack);
    if (!s.attack)
      void speak(
        { blue: "soloEnd", double: "duetEnd", countdown: "jackpot" }[kind],
      );
    else if (!auto && !step) void speak("soloStart");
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
  if (!auto) feedback(s, "lever");
  if (!start(s, force)) return;
  force = "";
  s.started = Date.now();
  unlock(sound, s);
  const signal = signalFor(s);
  if (signal) chime(signal);
  else lever();
  const call = onLever(s, auto);
  if (call) void speak(call);
  save();
  update();
}
function stopNext() {
  if (!s.spin) return;
  const i = nextReel(s.spin);
  if (i !== undefined) halt(i);
}
function halt(i: number) {
  if ($("panel").open || !s.spin || s.spin.stopped.includes(i)) return;
  const part = instrument(s);
  if (!auto) {
    feedback(s, "stop");
    scoreTap(s, i);
    unlock(sound, s);
  }
  const prior = {
    boost: s.boost,
    legend: !!s.legend,
    reverse: s.spin.reverse,
    mode: s.mode,
    phase: s.phase,
    role: s.spin.role,
    points: s.points,
    skills: s.skills.join(),
    doubleNext: s.doubleNext,
    hold: s.hold,
    stamps: s.stamps,
    up: s.spin.rush?.up,
  };
  playLane(i, part, s);
  if (!stop(s, i, performance.now() - reels[i].started)) return;
  if (!s.spin) {
    const clip = s.lastClip;
    syncSound(sound, s);
    if (clip) {
      if (autoPause(s.autoPause, clip)) auto = false;
      const prelude = ["drum", "guitar", "duo", "encore"].includes(clip);
      if (s.moviesMode === "off" || (s.moviesMode === "major" && prelude))
        chime(clip);
      else
        playMovie(clip, () => {
          syncSound(sound, s);
          update();
        });
    } else if (s.legend?.value) {
      pick(
        (s.legend.gains - 1) % 7,
        s.legend.value,
        s.legend.value >= 300 ||
          (prior.mode === "legend" && s.mode === "bonus"),
      );
    } else if (s.pay || s.replay)
      chime(s.replay ? "replay" : s.pay === 15 ? "bell" : "rare");
    if (auto && autoTarget && s.games >= autoTarget) auto = false;
    const call = onResult(s, prior, auto);
    if (call) void speak(call);
  }
  save();
  update();
  if (prior.reverse && !s.spin) reverse(s);
  if (broke(s)) credit();
}
function dialog(title: string, html: string) {
  reserved = false;
  auto = false;
  endMovie();
  $("content").innerHTML = "<h2>" + title + "</h2>" + html;
  $("panel").showModal();
  $("panel").scrollTop = 0;
  update();
}
$("panel").onclose = () => {
  leaveSession();
  endMovie();
  stopVoice();
  syncSound(sound, s);
  update();
};
$("story").onclick = () => gallery(s, dialog, save, sound);
function credit() {
  dialog(
    "安心めるちゃもクレジット",
    "<p>3枚掛けに必要なメダルが足りません。</p><p>所持 " +
      s.coins +
      " 枚　累計借入 " +
      s.loan +
      ' 枚</p><button class="primary" id="borrow">500枚借りる</button><p>ゲーム内専用の無料メダルです。課金・換金はありません。</p>',
  );
  $("borrow").onclick = () => {
    borrow(s);
    unlock(sound, s);
    void speak("coin");
    save();
    $("panel").close();
    update();
  };
}
function importSave(next: Snapshot) {
  try {
    persist(localStorage, next);
  } catch {
    return false;
  }
  ({ s, fast, sound, force } = next);
  Object.assign(levels, next.levels);
  reserved = auto = false;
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
$("menu").onclick = () =>
  settings(s, dialog, save, {
    sound,
    force,
    choose: (value) => {
      force = value;
      save();
    },
  });
bindCenter($("start"), play);
$("attack").onclick = play;
$("fast").onclick = () => {
  reserved = false;
  autoAt = 0;
  fast = !fast;
  save();
  update();
};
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
$("auto").onclick = () => {
  if (broke(s)) return credit();
  reserved = false;
  auto = !auto;
  autoTarget = auto && s.autoLimit ? s.games + s.autoLimit : 0;
  unlock(sound, s);
  resumeFilmScore();
  chime("auto");
  update();
};
document.addEventListener("keydown", (e) => {
  if (e.repeat || $("panel").open || e.altKey || e.ctrlKey || e.metaKey) return;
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
    reserved = false;
    auto = false;
    update();
  }
});
update();
if (broke(s)) credit();
else showDemo(s, force);
if (
  import.meta.env.PROD &&
  "serviceWorker" in navigator &&
  location.protocol !== "file:"
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* Play online when storage is restricted. */
    });
  });
}
