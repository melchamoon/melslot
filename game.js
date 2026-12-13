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
  strong: ["強チャンス目", 1, 3],
  premium: ["プレミア", 0, 7],
  bonus: ["ボーナス", 0, 0],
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
    replay: false,
    pay: 0,
    spin: null,
    message: "",
  };
}
function draw(mode, r) {
  const odds = [
    ["premium", 1 / 16384],
    ["strong", 1 / 728.2],
    ["cherry", 1 / 89.2],
    ["melon", 1 / 89.2],
    ["chance", 1 / 50.3],
    ["replay", 1 / 7.3],
    ["bell", mode === "bonus" ? 0.75 : 0.061],
  ];
  for (const [key, p] of odds) if ((r -= p) < 0) return key;
  return "miss";
}
export function start(s, force = "", rng = Math.random) {
  if (s.spin || (!s.replay && s.coins < 3)) return false;
  if (!s.replay) s.coins -= 3;
  s.replay = false;
  s.pay = 0;
  s.message = "";
  let role = Object.hasOwn(roles, force) ? force : draw(s.mode, rng());
  let event = force === "cz" || force === "at" ? force : "";
  if (role === "premium" || role === "bonus") event = role;
  if (!event) {
    const p = { strong: 0.95, chance: 0.14, cherry: 0.12, melon: 0.12 }[role];
    switch (s.mode) {
      case "normal":
        if (s.since >= 849) event = "at";
        else if (rng() < (p ?? 0.003)) event = "cz";
        break;
      case "cz":
        if (rng() < (p ? Math.min(1, p * 4) : 0.07)) event = "at";
        break;
      case "rush":
        if (rng() < (p ? Math.min(1, p * 3) : 0.026)) event = "bonus";
        break;
    }
  }
  if (event === "bonus") role = "bonus";
  const idx = roles[role][2];
  const centers =
    idx === undefined
      ? Array.from({ length: 3 }, () => Math.floor(rng() * symbols.length))
      : [idx, idx, idx];
  if (idx === undefined && centers.every((n) => n === centers[0]))
    centers[2] = (centers[2] + 1) % symbols.length;
  s.spin = { role, event, centers, stopped: [] };
  return true;
}
export function stop(s, i) {
  const spin = s.spin;
  if (!spin || ![0, 1, 2].includes(i) || spin.stopped.includes(i)) return false;
  s.centers[i] = spin.centers[i];
  spin.stopped.push(i);
  if (spin.stopped.length !== 3) return true;
  s.spin = null;
  s.games++;
  const { role, event } = spin;
  s.pay = roles[role][1];
  s.coins += s.pay;
  s.replay = role === "replay";
  s.message = role === "miss" ? "" : roles[role][0];
  if (s.mode === "normal" || s.mode === "cz") s.since++;
  if (event === "cz") {
    s.mode = "cz";
    s.left = 8;
    s.cz++;
    s.message = "チャンスゾーン！";
  } else if (event === "at") {
    s.mode = "rush";
    s.left = 20;
    s.at++;
    s.since = 0;
    s.message = "めるちゃもRUSH！";
  } else if (event === "bonus" || event === "premium") {
    if (s.mode !== "rush" && s.mode !== "bonus") s.at++;
    s.since = 0;
    s.hits++;
    s.mode = "bonus";
    s.left = event === "premium" ? 500 : 100;
    s.message = event === "premium" ? "PREMIUM BONUS" : "BIG BONUS";
  } else if (s.mode === "bonus") {
    s.left -= s.pay;
    if (s.left <= 0) {
      s.mode = "rush";
      s.left = 60;
      s.message = "RUSH 継続！";
    }
  } else if (s.mode !== "normal" && --s.left <= 0) {
    s.message = s.mode === "cz" ? "チャレンジ終了" : "RUSH 終了";
    s.mode = "normal";
  }
  return true;
}
export function broke(s) {
  return !s.spin && !s.replay && s.coins < 3;
}
export function borrow(s) {
  if (broke(s)) {
    s.loan += 500;
    s.coins += 500;
  }
}
