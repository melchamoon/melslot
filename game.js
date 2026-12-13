import { openLive, closeLive } from "./results.js";
import { soloFor, total } from "./attack.js";
import {
  baseSkills,
  rushDraw,
  settleHold,
  pointDraw,
  awardPoints,
} from "./rush.js";
import { land } from "./reels.js";
export const symbols = [
  "7-red",
  "bell",
  "cherry",
  "7-blue",
  "watermelon",
  "bar",
  "pierrot",
  "7-gold",
];
export const roles = {
  miss: ["ハズレ", 0],
  bell: ["ベル", 15, 1],
  replay: ["リプレイ", 0, 6],
  cherry: ["チェリー", 2, 2],
  melon: ["スイカ", 5, 4],
  chance: ["チャンス目", 1, 5],
  strong: ["強チャンス目", 1],
  premium: ["プレミア", 0, 7],
  bonus: ["赤7ボーナス", 0, 0],
  double: ["ダブルボーナス", 0, 0],
  episode: ["エピソード", 0, 0],
  blue: ["青7ボーナス", 0, 3],
};
export const flags = {
  prelude: "連続演出（CZ当選）",
  hold: "HOLD（ボーナス当選）",
  countdown: "カウントダウン",
  stamp: "スタンプカード",
  cz: "CZ",
  high: "高期待度CZ",
  at: "AT",
  extra: "上位CZ",
  top: "上位AT",
  ...Object.fromEntries(Object.entries(roles).map(([k, r]) => [k, r[0]])),
};
export function initial() {
  return {
    coins: 500,
    loan: 0,
    games: 0,
    at: 0,
    hits: 0,
    cz: 0,
    since: 0,
    mode: "normal",
    left: 0,
    centers: [2, 0, 1],
    positions: [1, 1, 1],
    replay: false,
    pay: 0,
    spin: null,
    message: "",
    setting: 1,
    phase: "",
    points: 0,
    skills: baseSkills(),
    doubleNext: false,
    hold: null,
    attack: null,
    chain: 0,
    upper: false,
    high: false,
    passed: false,
    track: "drum",
    resume: 0,
    earned: 0,
    best: 0,
    live: null,
    lives: [],
    retry: false,
    bonusType: "",
    totalIn: 0,
    totalOut: 0,
    forced: 0,
    extra: 0,
    top: 0,
    history: [],
    graph: [0],
    lastClip: "",
    movies: {},
    stamps: null,
    cue: null,
    rhythm: true,
    manualBet: false,
    bet: false,
    vibrate: false,
    autoPause: "never",
    moviesMode: "all",
    timing: 0,
    scores: {},
    records: {},
  };
}
const orders = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
const amounts = {
  bonus: 100,
  double: 200,
  episode: 300,
  blue: 385,
  premium: 500,
};
const rare = { strong: 1, chance: 0.62, cherry: 0.46, melon: 0.46 };
const checkpoints = { 100: 0.19, 250: 0.22, 400: 0.1, 600: 0.22, 750: 0.1 };
const settingData = [
  // 通常CZの倍率、直撃確率、高期待度CZの割合
  [1.115, 0.000015, 0.01],
  [1.122, 0.000029, 0.02],
  [1.154, 0.000064, 0.04],
  [1.206, 0.000195, 0.07],
  [1.261, 0.00028, 0.095],
  [1.315, 0.000346, 0.115],
];
function draw(mode, r) {
  if ((r -= 1 / 16384) < 0) return "premium";
  if ((r -= 1 / 728.2) < 0) return "strong";
  if ((r -= 1 / 89.2) < 0) return "cherry";
  if ((r -= 1 / 89.2) < 0) return "melon";
  if ((r -= 1 / 50.3) < 0) return "chance";
  if ((r -= 1 / 7.3) < 0) return "replay";
  if (r < (mode === "bonus" ? 0.726 : 0.061)) return "bell";
  return "miss";
}
function lottery(s, role, rng) {
  const [scale, direct, high] = settingData[s.setting - 1];
  const power = rare[role] || 0;
  switch (s.mode) {
    case "normal": {
      if (s.since >= 849 || rng() < direct) return "at";
      const rate =
        { strong: 0.65, chance: 0.056, cherry: 0.046, melon: 0.046 }[role] ??
        0.00049;
      if (rng() < (rate + (checkpoints[s.since + 1] || 0)) * scale)
        return rng() < high ? "high" : "cz";
      break;
    }
    case "cz":
    case "extra": {
      const base = s.mode === "extra" ? 0.094 : s.high ? 0.183 : 0.069;
      if (s.passed || rng() < (power || base)) return "pass";
      break;
    }
  }
  return "";
}
function resultCenters(role, rng) {
  if (role === "strong") return [5, 2, 5];
  const id = roles[role][2];
  if (id !== undefined) return [id, id, id];
  const a = Math.floor(rng() * 8),
    b = Math.floor(rng() * 8),
    c = Math.floor(rng() * 8);
  return [
    a,
    b,
    (a === b && b === c) || (a === 5 && b === 2 && c === 5) ? (c + 1) % 8 : c,
  ];
}
// CZの抽選と告知を分離する。残りゲーム中も通常抽選を続け、当選を上書きしない。
function preview(s, spin, rng) {
  const { role, event } = spin;
  const check = checkpoints[s.since + 1];
  let stamps = s.stamps;
  let result = event;
  if (stamps !== null && role === "replay") stamps++;
  const full = stamps === 12;
  if (full) {
    if (rng() < 0.14 + 0.015 * s.setting) result = event ? "high" : "cz";
    stamps = null;
  }
  if (stamps === null && check && !result && rng() < 0.33) stamps = 0;
  spin.stamps = stamps;
  if (s.cue) {
    const prize = s.cue.prize && result ? "high" : s.cue.prize || result;
    const left = s.cue.left - 1;
    spin.cue = left ? { ...s.cue, left, prize } : null;
    spin.event = left ? "" : prize;
  } else if (result || check || full || (rare[role] && rng() < 0.24)) {
    const track = full
      ? "duo"
      : role === "cherry"
        ? "drum"
        : role === "melon"
          ? "guitar"
          : rng() < 0.5
            ? "drum"
            : "guitar";
    spin.cue = { prize: result, track, left: 3 };
    spin.event = "";
  }
}
export function maxBet(s) {
  if (s.spin || s.bet || s.replay || s.coins < 3 || s.attack) return false;
  s.bet = true;
  s.coins -= 3;
  s.totalIn += 3;
  s.pay = 0;
  return true;
}
export function start(s, force = "", rng = Math.random) {
  if (s.spin || s.attack || (!s.bet && !s.replay && s.coins < 3)) return false;
  if (!s.replay && !s.bet) {
    s.coins -= 3;
    s.totalIn += 3;
  }
  s.retry = false;
  s.bet = false;
  s.replay = false;
  s.pay = 0;
  s.attack = null;
  s.message = "";
  s.lastClip = "";
  if (Object.hasOwn(flags, force)) s.forced++;
  let role = Object.hasOwn(roles, force) ? force : draw(s.mode, rng());
  let event, rush;
  if (force && Object.hasOwn(flags, force) && !Object.hasOwn(roles, force)) {
    event = force === "countdown" ? "double" : force;
    role = "miss";
  } else if (Object.hasOwn(amounts, role)) event = role;
  else if (s.mode === "rush") {
    rush = rushDraw(s, role, rng);
    event = rush?.event || "";
  } else event = lottery(s, role, rng);
  if (Object.hasOwn(amounts, event)) role = event;
  const nav =
    s.mode === "bonus" && role === "bell"
      ? orders[Math.floor(rng() * 6)]
      : null;
  const track =
    event === "at" || event === "pass" || event === "top"
      ? rng() < 0.5
        ? "drum"
        : "guitar"
      : s.track;
  s.spin = {
    role,
    event,
    centers: resultCenters(role, rng),
    stopped: [],
    nav,
    track,
    rush: rush ?? null,
    attack: soloFor(event, force, rng),
    points:
      s.mode === "bonus" && s.bonusType !== "opening" && !event
        ? pointDraw(s, role, rng)
        : null,
  };
  if (
    s.mode === "normal" &&
    ["", "cz", "high"].includes(event) &&
    force !== "cz" &&
    force !== "high"
  )
    preview(s, s.spin, rng);
  return true;
}
function log(s, label) {
  s.history.unshift({ g: s.games, label, diff: s.coins - 500 - s.loan });
  if (s.history.length > 30) s.history.pop();
}
function announce(s, clip, label) {
  s.lastClip = clip;
  s.message = label;
  log(s, label);
}
function beginCZ(s, type) {
  s.high = type === "high";
  s.passed = false;
  if (type === "extra") {
    if (!s.live && (s.mode === "normal" || s.mode === "cz")) {
      s.earned = 0;
      s.chain = 0;
      openLive(s);
    }
    s.mode = "extra";
    s.left = 10;
    s.extra++;
    s.points = 0;
    announce(s, "session", "上位CZ 突入！");
  } else {
    s.live = null;
    s.cz++;
    s.mode = "cz";
    s.left = 8;
    announce(s, "session", s.high ? "超セッション！" : "セッション開始！");
  }
}
function beginAT(s, track, upper = false) {
  openLive(s);
  s.at++;
  s.since = 0;
  s.upper = upper;
  s.skills = baseSkills();
  s.doubleNext = false;
  s.hold = null;
  s.track = track;
  s.points = 0;
  s.chain = 0;
  s.earned = 0;
  s.phase = "intro";
  s.resume = 20;
  s.left = 100;
  s.mode = "bonus";
  s.bonusType = "opening";
  if (upper) {
    s.top++;
    s.phase = "main";
    s.resume = 50;
  }
  announce(s, "live", upper ? "上位ライブRUSH！" : "ライブRUSH！");
}
function beginBonus(s, event, track, attack) {
  if (s.mode !== "rush" && s.mode !== "bonus") beginAT(s, track);
  if (event === "premium" && !s.upper) {
    s.upper = true;
    s.top++;
  }
  if (s.phase === "intro" || event === "premium") {
    s.phase = "main";
    s.resume = 50;
  } else if (s.phase === "st") s.resume = 10;
  else if (s.mode === "rush") s.resume = s.left - 1;
  s.doubleNext = false;
  s.hits++;
  s.chain++;
  s.mode = "bonus";
  s.bonusType = event;
  s.attack = attack ?? null;
  s.left = attack ? total(attack) : amounts[event];
  if (attack?.kind === "countdown")
    return announce(s, "countdown", "エクストラトラック！");
  announce(
    s,
    event,
    {
      premium: "EXCELLENT！",
      bonus: "BIG BONUS",
      double: "W BONUS",
      episode: "EPISODE",
      blue: "BLUE BONUS",
    }[event],
  );
}
function finishAT(s) {
  closeLive(s);
  s.mode = "normal";
  s.left = 0;
  s.phase = "";
  s.upper = false;
  s.points = 0;
  s.message = "ライブ終了　" + s.earned + "枚";
  log(s, (s.chain ? s.chain + "連　" : "") + "払出 " + s.earned + "枚");
}
function advanceRush(s) {
  if (
    s.phase !== "intro" &&
    s.points >= 1000 &&
    (s.phase === "st" || !s.left)
  ) {
    if (!s.upper) return beginCZ(s, "extra");
    s.points -= 1000;
    s.phase = "main";
    s.left = 50;
    announce(s, "encore", "上位RUSH 復活！");
  }
  if (s.left > 0) return;
  if (s.phase === "main") {
    s.phase = "st";
    s.left = 10;
    s.message = "ラストフレーズ！";
  } else finishAT(s);
}
function settle(s, spin) {
  const { event, role, track } = spin;
  const mistake = spin.nav && spin.stopped.some((n, i) => n !== spin.nav[i]);
  s.pay = mistake ? 1 : roles[role][1];
  s.coins += s.pay;
  s.totalOut += s.pay;
  s.replay = role === "replay";
  s.message = mistake ? "押し順ミス" : role === "miss" ? "" : roles[role][0];
  if (s.mode === "normal" || s.mode === "cz") s.since++;
  else {
    s.earned += s.pay;
    s.best = Math.max(s.best, s.earned);
  }
  if (s.mode === "rush" && settleHold(s, spin.rush)) return;
  if (event === "hold") {
    if (s.mode !== "rush") {
      beginAT(s, track);
      s.lastClip = "";
      s.mode = "rush";
      s.left = 20;
      s.cue = null;
      s.stamps = null;
    }
    settleHold(s, {
      hold: {
        prize: s.upper || s.doubleNext ? "double" : "bonus",
        part: -1,
        left: 2,
      },
    });
    return;
  }
  if (event === "prelude" || event === "stamp") {
    s.mode = "normal";
    s.since = 0;
    s.live = null;
    s.left = 0;
    s.phase = "";
    s.upper = false;
    s.stamps = event === "stamp" ? 0 : null;
    s.cue = event === "prelude" ? { track: "duo", left: 3, prize: "cz" } : null;
    if (s.cue) s.lastClip = s.cue.track;
    s.message = event === "prelude" ? "セッション予告！" : "スタンプ開始！";
    return;
  }
  if (s.mode === "normal") {
    const previous = s.cue;
    s.cue = spin.cue ?? null;
    if (spin.stamps !== undefined) s.stamps = spin.stamps;
    if (s.cue && !previous) s.lastClip = s.cue.track;
    if (s.cue && !previous)
      s.message =
        s.cue.track === "duo"
          ? "セッション予告！"
          : s.cue.track === "drum"
            ? "ドラムソロ！"
            : "ギターソロ！";
    else if (previous && !s.cue && !event) s.message = "次の曲へ…";
  }
  if (event && event !== "pass") {
    s.stamps = null;
    s.cue = null;
  }
  if (event === "cz" || event === "high" || event === "extra")
    return beginCZ(s, event);
  if (event === "at" || event === "top")
    return beginAT(s, track, event === "top");
  if (Object.hasOwn(amounts, event))
    return beginBonus(s, event, track, spin.attack);
  switch (s.mode) {
    case "extra":
    case "cz":
      if (event === "pass") s.passed = true;
      if (--s.left === 0 || (s.mode === "cz" && s.since >= 850)) {
        if (s.mode === "extra") {
          if (!s.passed) return finishAT(s);
          s.upper = true;
          s.top++;
          s.mode = "rush";
          s.phase = "main";
          s.left = 50;
          return announce(s, "premium", "上位ライブRUSH！");
        }
        if (s.passed || s.since >= 850) return beginAT(s, track);
        s.mode = "normal";
        s.message = "リハーサルへ";
        s.retry = true;
      } else if (s.passed && rare[role]) s.message = "PERFECT！";
      break;
    case "bonus":
      s.left -= s.pay;
      if (s.bonusType !== "opening") {
        awardPoints(
          s,
          spin.points ?? {
            gain: rare[role] ? 30 : s.replay ? 10 : 5,
            gifts: [],
          },
        );
      }
      if (s.left <= 0) {
        s.mode = "rush";
        s.left = s.resume;
        if (s.bonusType === "opening") s.message = "演奏スタート！";
        else announce(s, "encore", "アンコール！");
        advanceRush(s);
      }
      break;
    case "rush":
      s.left--;
      advanceRush(s);
      break;
  }
}
export function stop(s, i, elapsed) {
  const spin = s.spin;
  if (!spin || ![0, 1, 2].includes(i) || spin.stopped.includes(i)) return false;
  if (Number.isFinite(elapsed)) land(s, i, elapsed);
  s.centers[i] = spin.centers[i];
  spin.stopped.push(i);
  if (spin.stopped.length !== 3) return true;
  s.spin = null;
  s.games++;
  settle(s, spin);
  if (s.lastClip) s.movies[s.lastClip] = (s.movies[s.lastClip] || 0) + 1;
  if (s.games % 10 === 0) {
    s.graph.push(s.coins - 500 - s.loan);
    if (s.graph.length > 201) s.graph.shift();
  }
  return true;
}
export function broke(s) {
  return !s.spin && !s.bet && !s.attack && !s.replay && s.coins < 3;
}
export function borrow(s) {
  if (broke(s)) {
    s.loan += 500;
    s.coins += 500;
  }
}
