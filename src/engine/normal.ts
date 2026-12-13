import type { Role, Random, Setting, Cue, Spin, GameState } from "./types.ts";
// 通常時の抽選。すべてレバー時に確定し、第3停止まで結果を spin に保持する。
const settings = [
  // 共通ベル分母、弱セッション目・150Gの高確移行率、400GのCZ率、直撃分母
  [95.8, 0.383, 0.5, 0.109, 22429.5],
  [95.8, 0.383, 0.5, 0.117, 19006.5],
  [95.8, 0.391, 0.5, 0.145, 15454.1],
  [87.6, 0.41, 0.547, 0.168, 10809.3],
  [83.2, 0.43, 0.586, 0.195, 7809.6],
  [79.1, 0.449, 0.625, 0.254, 6263.7],
];
const shorter = [
  [0.008, 0.023, 0.012],
  [0.008, 0.027, 0.012],
  [0.012, 0.031, 0.016],
  [0.02, 0.051, 0.023],
  [0.027, 0.07, 0.031],
  [0.035, 0.078, 0.047],
];
export function nextCeiling(setting: Setting, r: number) {
  const [a, b, c] = shorter[setting - 1];
  if ((r -= a) < 0) return 250;
  if ((r -= b) < 0) return 400;
  if ((r -= c) < 0) return 600;
  return r < 0.074 ? 750 : 850;
}
export function commonBell(s: GameState, rng: Random) {
  return rng() < 1 / (settings[s.setting - 1][0] * 0.061);
}
export function direct(s: GameState, rng: Random) {
  return (
    s.since + 1 >= (s.ceiling ?? 850) || rng() < 1 / settings[s.setting - 1][4]
  );
}
export function boostDuration(r: number) {
  return r < 0.555 ? 20 : r < 0.836 ? 25 : r < 0.934 ? 30 : 35;
}
function stageChange(s: GameState, spin: Spin, rng: Random) {
  if (s.boost > 1) return;
  const g = s.since + 1;
  const row = settings[s.setting - 1];
  const checkpoint =
    g === 150 ? row[2] : { 50: 0.5, 300: 1, 450: 0.5, 650: 0.25 }[g];
  const rare =
    spin.role === "chance"
      ? row[1]
      : spin.role === "cherry" || spin.role === "melon"
        ? 0.5
        : 0;
  if ((checkpoint && rng() < checkpoint) || (rare && rng() < rare)) {
    spin.boost = boostDuration(rng());
    spin.secret = rng() < 0.1;
  }
}
// 本作独自の配分。通常変換、規定G、高期待度CZ、天井まで170G未満の変換、
// 天井20G前の最終予告の順。終盤の抽選を含む初当たりを tools/simulate.ts で計測。
const balance = [
  [0.0127, 0.099, 0.026, 0.61, 0.76],
  [0.017, 0.111, 0.03, 0.56, 0.7],
  [0.02755, 0.13, 0.039, 0.49, 0.66],
  [0.04, 0.205, 0.042, 0.32, 0.18],
  [0.063, 0.234, 0.051, 0.18, 0.1],
  [0.081, 0.256, 0.061, 0.102, 0.015],
];
const stampsAt: Partial<Record<number, number>> = {
  100: 0.098,
  250: 0.204,
  400: 0.098,
};
export function normalDraw(s: GameState, spin: Spin, rng: Random) {
  const { role } = spin;
  const g = s.since + 1;
  const [outside, zone, high, final, last] = balance[s.setting - 1];
  const check =
    (s.ceiling ?? 850) - g === 20
      ? last
      : g === 400
        ? settings[s.setting - 1][3]
        : { 100: zone, 250: zone * 1.2, 600: zone * 1.2, 750: 0.1 }[g];
  const strong = role === "strong";
  const weak = role === "cherry" || role === "melon" || role === "chance";
  const opportunity = (s.ceiling ?? 850) - g < 170 ? final : outside;
  const convert = strong || (weak && rng() < (s.boost ? 0.625 : opportunity));
  if (convert && !s.cue) spin.reverse = true;
  const win =
    (convert && rng() < (strong ? 0.66 : 0.33)) || (check && rng() < check);
  let result: Cue["prize"] = win ? (rng() < high ? "high" : "cz") : "";
  stageChange(s, spin, rng);
  let stamps = s.stamps;
  if (stamps !== null && role === "replay") stamps++;
  const full = stamps === 12;
  if (full) {
    if (rng() < 0.14 + 0.015 * s.setting) result = result ? "high" : "cz";
    stamps = null;
  }
  // 前兆途中の当選を取りこぼさない。失敗した規定G前兆の終了時だけカードを出す。
  if (s.cue) {
    const prize = s.cue.prize && result ? "high" : s.cue.prize || result;
    const left = s.cue.left - 1;
    spin.cue = left ? { ...s.cue, left, prize } : null;
    spin.event = left ? "" : prize;
    if (!left && !prize && s.cue.card && stamps === null) stamps = 0;
  } else if (result || check || full || convert || (weak && rng() < 0.06)) {
    const track = full
      ? "duo"
      : role === "cherry"
        ? "drum"
        : role === "melon"
          ? "guitar"
          : rng() < 0.5
            ? "drum"
            : "guitar";
    const card = !!check && stamps === null && rng() < (stampsAt[g] ?? 0.047);
    spin.cue = { prize: result, track, left: 3, card };
  }
  spin.stamps = stamps;
}
export function settleNormal(s: GameState, spin: Spin) {
  if (spin.boost) {
    s.boost = spin.boost;
    s.secret = !!spin.secret;
  } else if (s.boost > 0) s.boost--;
  const prev = s.cue;
  s.cue = spin.cue ?? null;
  if (spin.stamps !== undefined) s.stamps = spin.stamps;
  if (s.cue && !prev) {
    s.lastClip = s.cue.track;
    s.message = {
      duo: "セッション予告！",
      drum: "ドラムソロ！",
      guitar: "ギターソロ！",
    }[s.cue.track];
  } else if (prev && !s.cue && !spin.event) {
    s.message = prev.card && s.stamps === 0 ? "スタンプ開始！" : "次の曲へ…";
  }
  if (!spin.event && s.returning && !s.cue && s.since >= 100)
    s.returning = false;
}
export function passage(s: GameState, role: Role, rng: Random): "pass" | "" {
  const strong = role === "strong";
  const weak = role === "cherry" || role === "melon" || role === "chance";
  if (s.passed || strong) return "pass";
  if (s.mode === "extra") {
    const power = role === "chance" ? 0.62 : weak ? 0.46 : 0.094;
    return rng() < power ? "pass" : "";
  }
  if (weak && (s.high || s.left === 1)) return "pass";
  // 非入賞の押し順ベルも成功抽選を行う。
  const power = s.high
    ? 0.161
    : weak
      ? 0.551
      : role === "replay"
        ? 0.004
        : role === "bell"
          ? 0.078
          : s.setting === 6
            ? 0.07735
            : 0.076;
  return rng() < power ? "pass" : "";
}
