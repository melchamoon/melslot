import { locations, place } from "./story.js";
import { gallery } from "./gallery.js";
import { period, position, strips, wrap } from "./reels.js";
import {
  syncSound,
  unlock,
  levels,
  pad,
  lever,
  chime,
  speak,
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
const key = "melslot.v1";
let s = initial(),
  fast = false,
  sound = true,
  auto = false,
  force = "",
  timer;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved) {
    ({ s, fast, sound } = saved);
    s = { ...initial(), ...s };
    if (s.mode === "rush" && !s.phase)
      s.phase = s.left <= 20 ? "intro" : "main";
    if (s.mode === "bonus" && !s.phase) {
      s.phase = "main";
      s.resume = 50;
      s.bonusType = "bonus";
    }
    Object.assign(levels, saved.levels);
  }
} catch {
  $("warning").hidden = false;
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify({ s, fast, sound, levels }));
  } catch {
    $("warning").hidden = false;
  }
}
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
    img.src = "./assets/reels/" + symbols[index] + ".png";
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
    normal: locations[place(s)],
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
      ? s.since + " G"
      : "残り " + s.left + (s.mode === "bonus" ? " 枚" : " G");
  setScene(s);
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
  const delay = wait();
  $("start").disabled = !!s.spin || delay > 0;
  $("start").textContent = s.spin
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
      fast ? 180 : 420,
    );
  else if (!s.spin && delay) timer = setTimeout(update, Math.min(delay, 100));
  else if (auto) timer = setTimeout(play, fast ? 320 : 650);
}
function play() {
  if (s.spin || wait() || $("panel").open) return;
  if (broke(s)) return credit();
  endMovie();
  start(s, force);
  force = "";
  s.started = Date.now();
  unlock(sound, s.mode);
  lever();
  save();
  update();
}
function halt(i) {
  if ($("panel").open || !stop(s, i, performance.now() - reels[i].started))
    return;
  if (!s.spin) {
    const clip = s.lastClip;
    syncSound(sound, s.mode);
    if (clip) {
      chime(clip);
      playMovie(clip, update);
    } else if (s.pay || s.replay)
      chime(s.replay ? "replay" : s.pay === 15 ? "bell" : "rare");
  }
  pad(i);
  save();
  update();
  if (broke(s)) credit();
}
function dialog(title, html) {
  auto = false;
  endMovie();
  $("content").innerHTML = "<h2>" + title + "</h2>" + html;
  $("panel").showModal();
  $("panel").scrollTop = 0;
  update();
}
$("panel").onclose = update;
$("story").onclick = () => gallery(s, dialog, save);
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
$("data").onclick = () =>
  dialog(
    "遊技データ",
    Object.entries({
      総回転数: s.games + " G",
      AT間: s.since + " G",
      CZ突入: s.cz + " 回",
      AT初当たり: s.at + " 回",
      大当たり: s.hits + " 回",
      累計借入: s.loan + " 枚",
      差枚: s.coins - 500 - s.loan + " 枚",
    })
      .map(([k, v]) => "<p>" + k + '<b style="float:right">' + v + "</b></p>")
      .join(""),
  );
$("menu").onclick = () => {
  dialog(
    "遊び方・設定",
    Object.entries({ music: "BGM", fx: "効果音", voice: "ボイス" })
      .map(
        ([key, label]) =>
          '<label class="volume">' +
          label +
          '<input type="range" id="' +
          key +
          '" min="0" max="100" value="' +
          levels[key] +
          '"><output>' +
          levels[key] +
          "</output></label>",
      )
      .join("") +
      '<p>START で3枚掛け。光ったボタンを好きな順に押して全リールを止めよう。中段の横1ラインが有効です。</p><p>数字が出たら1→2→3の順で15枚。押し順ミスは1枚。ピエロでリプレイ。CZでセッションに成功するとATに突入！ AT中に赤7が揃えばボーナス。</p><label>台設定<select id="setting"></select></label><label>次のゲームの強制フラグ<select id="force"></select></label><p>強制フラグの結果も遊技データに含まれます。</p><button class="primary" id="ok">戻る</button>',
  );
  for (const key of Object.keys(levels)) {
    $(key).oninput = (e) => {
      levels[key] = e.target.valueAsNumber;
      e.target.nextElementSibling.value = levels[key];
      unlock(sound, s.mode);
      save();
    };
    $(key).onchange = () => {
      if (key === "voice") speak("セッション、スタート！");
      if (key === "fx") pad(1);
    };
  }
  for (const [v, label] of Object.entries({
    "": "通常抽選",
    ...flags,
  }))
    $("force").add(new Option(label, v, false, v === force));
  for (let i = 1; i <= 6; i++)
    $("setting").add(new Option("設定 " + i, i, false, s.setting === i));
  $("setting").onchange = (e) => {
    s.setting = Number(e.target.value);
    save();
  };
  $("force").onchange = (e) => (force = e.target.value);
  $("ok").onclick = () => $("panel").close();
};
$("start").onclick = play;
$("fast").onclick = () => {
  fast = !fast;
  save();
  update();
};
$("sound").onclick = () => {
  sound = !sound;
  if (sound) {
    unlock(true, s.mode);
    chime("on");
  } else syncSound(false, s.mode);
  save();
  update();
};
$("auto").onclick = () => {
  if (broke(s)) return credit();
  auto = !auto;
  unlock(sound, s.mode);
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
  syncSound(sound, s.mode);
  if (document.hidden) {
    auto = false;
    update();
  }
});
update();
if (broke(s)) credit();
