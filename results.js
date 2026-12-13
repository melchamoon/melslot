// The opening spin is settled before the live starts. The closing spin is
// included. Borrowing cannot affect these totals, even halfway through a run.
export function openLive(s) {
  s.live = {
    game: s.games,
    anchor: 0,
    spent: s.totalIn,
    best: s.best,
    perfect: 0,
    great: 0,
    good: 0,
    combo: 0,
    longest: 0,
  };
}
export function liveNet(s) {
  return s.live ? s.earned - (s.totalIn - s.live.spent) : null;
}
export function readyForFinale(s, potential = 0) {
  return !!s.live && liveNet(s) + potential - (s.live.anchor ?? 0) >= 2400;
}
export function recordTiming(s, grade) {
  const live = s.live;
  if (!live) return;
  live[grade]++;
  live.combo = grade === "good" ? 0 : live.combo + 1;
  live.longest = Math.max(live.combo, live.longest);
}
export function closeLive(s) {
  const live = s.live;
  const summary = {
    end: s.games,
    games: live ? s.games - live.game : null,
    paid: s.earned,
    net: liveNet(s),
    chain: s.chain,
    upper: s.upper,
    best: !!live && s.earned > live.best,
    longest: live?.longest || 0,
    taps: live ? live.perfect + live.great + live.good : 0,
    perfect: live?.perfect || 0,
  };
  s.lives.unshift(summary);
  if (s.lives.length > 10) s.lives.pop();
  s.live = null;
}
export function latest(s) {
  if (s.mode !== "normal" || s.bet || s.spin) return null;
  const run = s.lives[0];
  return run?.end === s.games ? run : null;
}
const uint = (n) => Number.isSafeInteger(n) && n >= 0;
export function validLive(s) {
  const r = s.live;
  return (
    !r ||
    ([
      "game",
      "spent",
      "best",
      "combo",
      "longest",
      "perfect",
      "great",
      "good",
    ].every((k) => uint(r[k])) &&
      r.game <= s.games &&
      r.spent <= s.totalIn &&
      (r.anchor === undefined || Number.isSafeInteger(r.anchor)))
  );
}
export function validSummary(r) {
  return (
    !!r &&
    ["end", "paid", "chain", "longest", "taps", "perfect"].every((k) =>
      uint(r[k]),
    ) &&
    (uint(r.games) || r.games === null) &&
    (r.net === null || Number.isSafeInteger(r.net)) &&
    typeof r.upper === "boolean" &&
    typeof r.best === "boolean"
  );
}
