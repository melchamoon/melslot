import { showReach } from "./aim.js";
import { tapNote } from "./attack.js";
import { asset } from "./files.js";
import { restore, persist, key } from "./storage.js";
import { displayRhythm, scoreTap } from "./rhythm.js";
import { settings, showStats } from "./panels.js";
import { locations, place } from "./story.js";
import { gallery } from "./gallery.js";
import { period, position, strips, wrap } from "./reels.js";
import {
  pick,
  syncSound,
  unlock,
  levels,
  pad,
  lever,
  chime,
  speak,
  stopVoice,
} from "./audio.js";
import { showing, playMovie, endMovie, setScene } from "./show.js";
import {
  initial,
  start,
  stop,
  broke,
  borrow,
  symbols,
  roles,
  flags,
} from "./game.js";
const $ = (id) => document.getElementById(id);

let s = initial(),
  fast = false,
  sound = true,
  auto = false,
  force = "",
  timer;
function warn(text) {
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
function save() {
  try {
    persist(localStorage, { s, fast, sound, levels, force });
  } catch {
    warn("保存できません。この画面でのみ遊べます。");
  }
}
window.addEventListener("storage", (e) => {
  if (e.key !== key || !load()) return;
  auto = false;
  endMovie();
  if ($("panel").open) $("panel").close();
  syncSound(sound, s);
  update();
  if (!s.attack && broke(s)) credit();
});
const stops = [...document.querySelectorAll(".stops button")];
const reels = stops.map((btn, i) => {
  btn.onclick = () => halt(i);
  const el = document.createElement("div");
  el.className = "reel";
  el.onclick = () => halt(i);
  $("reels").append(el);
  return el;
});
function drawReel(i, running) {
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
        : Object.values(roles).find((r) => r[2] === index)[0];
    strip.append(img);
  }
  el.replaceChildren(strip);
}
const wait = () =>
  fast ? 0 : Math.max(0, (s.started || 0) + 4100 - Date.now());
function update() {
  clearTimeout(timer);
  for (const id of ["games", "at", "hits", "coins", "pay"])
    $(id).textContent = s[id].toLocaleString();
  for (const [id, on] of Object.entries({ fast, auto, sound }))
    $(id).setAttribute("aria-pressed", on);
  $("stage").textContent = {
    normal: s.cue ? "セッション予告" : locations[place(s)],
    cz: s.high ? "CZ 超セッション" : "CZ セッション",
    extra: "上位CZ",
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
        : roles[s.bonusType]?.[0] || "ボーナス",
  }[s.mode];
  $("count").textContent =
    s.mode === "normal"
      ? s.cue
        ? "残り " + s.cue.left + " G"
        : s.since + " G"
      : "残り " + s.left + (s.mode === "bonus" ? " 枚" : " G");
  setScene(s);
  const reach = showReach(s);
  $("queued").textContent = force ? "次回　" + flags[force] : "";
  displayRhythm(s, auto || showing() || $("panel").open);
  stops.forEach((b, i) => {
    const running = !!s.spin && !s.spin.stopped.includes(i);
    b.disabled = !running;
    if (s.spin?.nav && running) b.dataset.nav = s.spin.nav.indexOf(i) + 1;
    else delete b.dataset.nav;
    b.classList.toggle(
      "next",
      !!s.spin?.nav &&
        s.spin.nav.find((n) => !s.spin.stopped.includes(n)) === i,
    );
    drawReel(i, running);
  });
  const delay = s.attack ? 0 : wait();
  $("start").disabled = !!s.spin || delay > 0;
  $("start").classList.toggle("push", !!s.attack);
  $("start").textContent = s.attack
    ? "PUSH"
    : s.spin
      ? "STOP !"
      : delay
        ? "WAIT " + (delay / 1000).toFixed(1)
        : broke(s)
          ? "借りる"
          : s.replay
            ? "REPLAY"
            : "START";
  if ($("panel").open) return;
  if (showing()) {
    if (delay) timer = setTimeout(update, Math.min(delay, 100));
    return;
  }
  if (auto && s.spin)
    timer = setTimeout(
      () =>
        halt(
          s.spin.nav?.find((n) => !s.spin.stopped.includes(n)) ??
            stops.findIndex((b) => !b.disabled),
        ),
      reach ? (fast ? 560 : 1480) : fast ? 180 : 420,
    );
  else if (!s.spin && delay) timer = setTimeout(update, Math.min(delay, 100));
  else if (auto) timer = setTimeout(play, fast ? 320 : 650);
}
function play() {
  if (s.spin || $("panel").open) return;
  if (s.attack) {
    endMovie();
    unlock(sound, s);
    const step = s.attack.step;
    const amount = tapNote(s);
    pick(step, amount, !s.attack);
    save();
    update();
    if (!s.attack && broke(s)) credit();
    return;
  }
  if (wait()) return;
  if (!s.attack && broke(s)) return credit();
  endMovie();
  start(s, force);
  force = "";
  s.started = Date.now();
  unlock(sound, s);
  lever();
  if (s.spin.nav && !auto) speak(["left", "center", "right"][s.spin.nav[0]]);
  else if (!s.games) speak("start");
  else if (s.upper && s.mode === "rush" && s.left === 50) speak("upper");
  else if (s.mode === "normal" && !s.cue && !auto) {
    const call = { 35: place(s) === "frets" ? "guitar" : "step", 70: "ready" }[
      s.since % 100
    ];
    if (call) speak(call);
  }
  save();
  update();
}
function halt(i) {
  if ($("panel").open || !s.spin || s.spin.stopped.includes(i)) return;
  if (!auto) scoreTap(s);
  const priorMode = s.mode,
    priorPhase = s.phase,
    priorRole = s.spin.role;
  if (!stop(s, i, performance.now() - reels[i].started)) return;
  if (!s.spin) {
    const clip = s.lastClip;
    syncSound(sound, s);
    if (clip) {
      playMovie(clip, update);
    } else if (s.pay || s.replay)
      chime(s.replay ? "replay" : s.pay === 15 ? "bell" : "rare");
    if (!clip) {
      if (["extra", "rush"].includes(priorMode) && s.mode === "normal")
        speak("finish");
      else if (s.phase === "st" && priorPhase !== "st") speak("st");
      else if (priorRole === "strong") speak("strong");
    }
  }
  pad(i);
  save();
  update();
  if (!s.attack && broke(s)) credit();
}
function dialog(title, html) {
  auto = false;
  endMovie();
  $("content").innerHTML = "<h2>" + title + "</h2>" + html;
  $("panel").showModal();
  $("panel").scrollTop = 0;
  update();
}
$("panel").onclose = () => {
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
    save();
    $("panel").close();
    update();
  };
}
$("data").onclick = () => showStats(s, dialog);
$("menu").onclick = () =>
  settings(s, dialog, save, {
    sound,
    force,
    choose: (value) => {
      force = value;
      save();
    },
  });
$("start").onclick = play;
$("attack").onclick = play;
$("fast").onclick = () => {
  fast = !fast;
  save();
  update();
};
$("sound").onclick = () => {
  sound = !sound;
  if (sound) {
    unlock(true, s);
    chime("on");
  } else syncSound(false, s);
  save();
  update();
};
$("auto").onclick = () => {
  if (!s.attack && broke(s)) return credit();
  auto = !auto;
  unlock(sound, s);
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
  if (document.hidden) {
    auto = false;
    update();
  }
});
update();
if (!s.attack && broke(s)) credit();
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
