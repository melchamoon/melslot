import { showing, playMovie, endMovie, setScene } from "./show.js";
import { initial, start, stop, broke, borrow, symbols, roles } from "./game.js";
const $ = (id) => document.getElementById(id);
const key = "melslot.v1";
let s = initial(),
  fast = false,
  sound = true,
  auto = false,
  force = "",
  timer,
  ctx;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved) ({ s, fast, sound } = saved);
} catch {
  $("warning").hidden = false;
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify({ s, fast, sound }));
  } catch {
    $("warning").hidden = false;
  }
}
function beep(f, d = 0.09) {
  if (!sound) return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.frequency.value = f;
  o.type = "triangle";
  g.gain.setValueAtTime(0.14, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + d);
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
  const id = running ? "spin" : String(s.centers[i]);
  if (el.dataset.id === id) return;
  el.dataset.id = id;
  el.classList.toggle("spinning", running);
  const strip = document.createElement("div");
  strip.className = "strip";
  for (let n = -1; n < (running ? 10 : 2); n++) {
    const img = new Image();
    const index = (s.centers[i] + (i === 1 ? -n : n) + 8 * 2) % 8;
    img.src = "./assets/reels/" + symbols[index] + ".png";
    img.alt = Object.values(roles).find((r) => r[2] === index)[0];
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
    normal: "リハーサル",
    cz: "CZ セッション",
    rush: "AT ライブRUSH",
    bonus: "ボーナス",
  }[s.mode];
  $("count").textContent =
    s.mode === "normal"
      ? s.since + " G"
      : "残り " + s.left + (s.mode === "bonus" ? " 枚" : " G");
  setScene(s);
  stops.forEach((b, i) => {
    const running = !!s.spin && !s.spin.stopped.includes(i);
    b.disabled = !running;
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
      () => halt(stops.findIndex((b) => !b.disabled)),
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
  beep(220, 0.22);
  save();
  update();
}
function halt(i) {
  const before = s.mode;
  const event = s.spin?.event;
  if ($("panel").open || !stop(s, i)) return;
  if (!s.spin) {
    const clip =
      { cz: "session", at: "live", bonus: "bonus", premium: "premium" }[
        event
      ] || (before === "bonus" && s.mode === "rush" ? "encore" : "");
    if (clip) playMovie(clip, update);
  }
  beep(!s.spin && s.pay ? 988 : 440 + i * 110, 0.15);
  save();
  update();
  if (broke(s)) credit();
}
function dialog(title, html) {
  auto = false;
  endMovie();
  $("content").innerHTML = "<h2>" + title + "</h2>" + html;
  $("panel").showModal();
  update();
}
$("panel").onclose = update;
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
    '<p>START で3枚掛け。光ったボタンを好きな順に押して全リールを止めよう。中段の横1ラインが有効です。</p><p>ピエロでリプレイ。CZでセッションに成功するとATに突入！ AT中に赤7が揃えばボーナス。</p><label>次のゲームの強制フラグ<select id="force"></select></label><p>強制フラグの結果も遊技データに含まれます。</p><button class="primary" id="ok">戻る</button>',
  );
  for (const [v, label] of Object.entries({
    "": "通常抽選",
    cz: "CZ",
    at: "AT",
    ...Object.fromEntries(Object.entries(roles).map(([k, r]) => [k, r[0]])),
  }))
    $("force").add(new Option(label, v, false, v === force));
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
  beep(880);
  save();
  update();
};
$("auto").onclick = () => {
  if (broke(s)) return credit();
  auto = !auto;
  beep(660);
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
  if (document.hidden) {
    auto = false;
    update();
  }
});
update();
if (broke(s)) credit();
