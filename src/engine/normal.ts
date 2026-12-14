import type { Role, Random, Setting, Cue, Spin, GameState } from "./types.ts";
import { parkDraw, settlePark, type ParkPreset } from "./park.ts";
import { boostDuration, nextBoostPhase, settleBoost } from "./boost.ts";
export { boostDuration };
import { practiceEntry, advanceCue, inPractice, highRoll } from "./practice.ts";
// 通常時の抽選。すべてレバー時に確定し、第3停止まで結果を spin に保持する。
const settings = [
  // 共通ベル分母、弱セッション目・151Gの高確移行率、401Gの公園係数、直撃分母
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
export const ceilings = [250, 400, 600, 750, 850] as const;
export function nextCeiling(setting: Setting, r: number) {
  const [a, b, c] = shorter[setting - 1];
  if ((r -= a) < 0) return ceilings[0];
  if ((r -= b) < 0) return ceilings[1];
  if ((r -= c) < 0) return ceilings[2];
  return r < 0.074 ? ceilings[3] : ceilings[4];
}
export function commonBell(s: GameState, rng: Random) {
  return rng() < 1 / (settings[s.setting - 1][0] * 0.061);
}
export function direct(s: GameState, rng: Random) {
  return (
    s.since + 1 >= (s.ceiling ?? 850) || rng() < 1 / settings[s.setting - 1][4]
  );
}
function stageChange(s: GameState, spin: Spin, rng: Random, reserved: boolean) {
  spin.boostView = nextBoostPhase(s);
  if (s.boost || s.cue || reserved) return;
  const g = s.since + 1;
  const row = settings[s.setting - 1];
  const checkpoint =
    g === 151 ? row[2] : { 51: 0.5, 301: 1, 501: 0.5, 701: 0.25 }[g];
  const rare =
    spin.role === "strong"
      ? 1
      : spin.role === "chance"
        ? row[1]
        : spin.role === "cherry" || spin.role === "melon"
          ? 0.5
          : 0;
  if (!checkpoint && !rare) return;
  if (spin.boostView !== "second") spin.boostView = "first";
  if ((checkpoint && rng() < checkpoint) || (rare && rng() < rare)) {
    spin.boost = boostDuration(rng());
    spin.secret = false;
  }
}
// 本作用の調整値。規定Gでの練習移行率、超セッション比率。
const rates = [
  [0.72, 0.026],
  [0.74, 0.03],
  [0.76, 0.039],
  [0.84, 0.042],
  [0.92, 0.051],
  [1, 0.061],
];
export function normalDraw(
  s: GameState,
  spin: Spin,
  rng: Random,
  preset?: ParkPreset,
) {
  const { role } = spin;
  const g = s.since + 1;
  const [entry, high] = rates[s.setting - 1];
  const nearCeiling = !s.cue && (s.ceiling ?? 850) - g === 22;
  if (
    !s.cue &&
    !nearCeiling &&
    parkDraw(
      s,
      spin,
      rng,
      { entry, high, fourth: settings[s.setting - 1][3] },
      preset,
    )
  )
    return;
  // 進行中は別の規定Gと重なっても再抽選しない。レア役と
  // 既に貯めたスタンプの追加抽選だけを前兆の上書きに使う。
  const atBeat = !s.cue && g === 750 && rng() < entry;
  let stamps = s.stamps;
  if (stamps !== null && role === "replay") stamps++;
  const full = stamps === 12;
  stageChange(s, spin, rng, atBeat || nearCeiling || full);
  const rare = s.cue || s.boost || spin.boost ? highRoll(role, rng) : null;
  const win = rare === true || ((atBeat || nearCeiling) && rng() < 0.25);
  let result: Cue["prize"] = win ? (rng() < high ? "high" : "cz") : "";
  if (full) {
    if (rng() < 0.14 + 0.015 * s.setting) result = result ? "high" : "cz";
    stamps = null;
  }
  if (s.cue) {
    advanceCue(s.cue, spin, result, rng);
    if (!spin.cue && !spin.event && s.cue.card && stamps === null) stamps = 0;
  } else if (rare !== null || atBeat || nearCeiling || full) {
    const card = atBeat && stamps === null && rng() < 0.047;
    spin.cue = practiceEntry(result, card, rng);
  }
  spin.stamps = stamps;
}
export function settleNormal(s: GameState, spin: Spin) {
  settleBoost(s, spin);
  const prev = s.cue;
  s.cue = settlePark(s, spin);
  if (spin.stamps !== undefined) s.stamps = spin.stamps;
  if (s.cue && !inPractice(s.cue) && (!prev || inPractice(prev))) {
    s.lastClip = s.cue.track;
  } else if (prev && !s.cue && !spin.event) {
    s.message =
      prev.card && s.stamps === 0
        ? "チャレンジ失敗　スタンプ開始！"
        : "チャレンジ失敗";
  }
  if (!spin.event && s.returning && !s.cue && !s.park?.left && s.since >= 101)
    s.returning = false;
}
export function passage(s: GameState, role: Role, rng: Random): "pass" | "" {
  if (s.passed || role === "strong" || role === "middleCherry") return "pass";
  const weak = role === "cherry" || role === "melon" || role === "chance";
  if (weak && (s.left === 1 || (s.mode === "cz" && s.high))) return "pass";
  if (s.mode === "extra") {
    const rate = weak ? 0.5 : role === "replay" ? 0.25 : 0.047;
    return rng() < rate ? "pass" : "";
  }
  if (weak) return rng() < 0.551 ? "pass" : "";
  if (role === "replay" || role === "bell") {
    const rate = s.high ? 0.156 : role === "replay" ? 0.004 : 0.078;
    return rng() < rate ? "pass" : "";
  }
  // 非入賞の押し順ベル相当は従来の推定値を維持する。
  const hiddenBell = s.high ? 0.161 : s.setting === 6 ? 0.07735 : 0.076;
  return rng() < hiddenBell ? "pass" : "";
}
