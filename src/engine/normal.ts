import { standardSetting, settingZeroNormalScale } from "./settings.ts";
import { activeCeiling, ceilings } from "./ceiling.ts";
import type { Random, Setting, Cue, Spin, GameState } from "./types.ts";
import { parkDraw, settlePark, type ParkPreset } from "./park.ts";
import {
  boostCheckpointRates,
  boostDuration,
  nextBoostPhase,
  settleBoost,
} from "./boost.ts";
export { boostDuration };
import {
  practiceEntry,
  advanceCue,
  inPractice,
  highRoll,
  practiceCheckpointGame,
} from "./practice.ts";
import { countStamp, drawFullStamp, stampCapacity } from "./stamp.ts";
// 通常時の抽選。すべてレバー時に確定し、第3停止まで結果を spin に保持する。
const normalRates = {
  1: {
    commonBell: 95.8,
    chanceBoost: 0.383,
    boost151: 0.5,
    direct: 22429.5,
    shorter: [0.008, 0.023, 0.012],
    high: 0.026,
  },
  2: {
    commonBell: 95.8,
    chanceBoost: 0.383,
    boost151: 0.5,
    direct: 19006.5,
    shorter: [0.008, 0.027, 0.012],
    high: 0.03,
  },
  3: {
    commonBell: 95.8,
    chanceBoost: 0.391,
    boost151: 0.5,
    direct: 15454.1,
    shorter: [0.012, 0.031, 0.016],
    high: 0.039,
  },
  4: {
    commonBell: 87.6,
    chanceBoost: 0.41,
    boost151: 0.547,
    direct: 10809.3,
    shorter: [0.02, 0.051, 0.023],
    high: 0.042,
  },
  5: {
    commonBell: 83.2,
    chanceBoost: 0.43,
    boost151: 0.586,
    direct: 7809.6,
    shorter: [0.027, 0.07, 0.031],
    high: 0.051,
  },
  6: {
    commonBell: 79.1,
    chanceBoost: 0.449,
    boost151: 0.625,
    direct: 6263.7,
    shorter: [0.035, 0.078, 0.047],
    high: 0.08,
  },
} as const;
export function nextCeiling(setting: Setting, r: number) {
  const [a, b, c] = normalRates[standardSetting(setting)].shorter;
  if ((r -= a) < 0) return ceilings[0];
  if ((r -= b) < 0) return ceilings[1];
  if ((r -= c) < 0) return ceilings[2];
  return r < 0.074 ? ceilings[3] : ceilings[4];
}
export function commonBell(s: GameState, rng: Random) {
  return (
    rng() < 1 / (normalRates[standardSetting(s.setting)].commonBell * 0.061)
  );
}
export function direct(s: GameState, rng: Random) {
  return (
    s.since + 1 >= activeCeiling(s) ||
    (s.setting !== 0 &&
      rng() < 1 / normalRates[standardSetting(s.setting)].direct)
  );
}
function stageChange(s: GameState, spin: Spin, rng: Random, reserved: boolean) {
  spin.boostView = nextBoostPhase(s);
  if (s.boost || s.cue || reserved) return;
  const g = s.since + 1;
  const row = normalRates[standardSetting(s.setting)];
  const scheduled = boostCheckpointRates[g];
  const checkpoint = scheduled === "setting" ? row.boost151 : scheduled;
  const rare =
    spin.role === "strong"
      ? 1
      : spin.role === "chance"
        ? row.chanceBoost
        : spin.role === "cherry" || spin.role === "melon"
          ? 0.5
          : 0;
  if (!checkpoint && !rare) return;
  if (spin.boostView !== "second") spin.boostView = "first";
  const scale = s.setting === 0 ? settingZeroNormalScale : 1;
  if (
    (checkpoint && rng() < checkpoint * scale) ||
    (rare && rng() < rare * scale)
  ) {
    spin.boost = boostDuration(rng());
  }
}
export function normalDraw(
  s: GameState,
  spin: Spin,
  rng: Random,
  preset?: ParkPreset,
  skipParkGate = false,
) {
  const { role } = spin;
  const g = s.since + 1;
  const high = normalRates[standardSetting(s.setting)].high;
  const nearCeiling = !s.cue && activeCeiling(s) - g === 22;
  if (
    !s.cue &&
    !nearCeiling &&
    parkDraw(s, spin, rng, { high }, preset, skipParkGate)
  )
    return;
  // 進行中は別の規定Gと重なっても再抽選しない。レア役と
  // 既に貯めたスタンプの追加抽選だけを前兆の上書きに使う。
  const atBeat = !s.cue && g === practiceCheckpointGame;
  let stamps = countStamp(s.stamps, role);
  const full = stamps === stampCapacity;
  stageChange(s, spin, rng, atBeat || nearCeiling || full);
  // 前兆中はマスの色で抽選する。突入時に当選を決めるのは強セッション目だけ。
  const rare =
    !s.cue && (s.boost || spin.boost) ? highRoll(role, rng, s.setting) : null;
  const win = rare === true;
  let result: Cue["prize"] = win ? (rng() < high ? "high" : "cz") : "";
  if (full) {
    if (drawFullStamp(s.setting, rng)) result = result ? "high" : "cz";
    stamps = null;
  }
  if (s.cue) {
    advanceCue(s.cue, spin, result, rng, high);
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
