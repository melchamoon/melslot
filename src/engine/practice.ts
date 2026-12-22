import type {
  Cue,
  Random,
  Role,
  Setting,
  GameState,
  Spin,
  Hint,
  Route,
} from "./types.ts";
import { settings, settingZeroNormalScale } from "./settings.ts";
import {
  commonBellShare,
  normalBellRate,
  roleRates,
  triggerRates,
} from "./draw-role.ts";

export const practiceCheckpointGame = 750;
export const practiceFlags = {
  practice8: "当選済み・楽曲で決着",
  practice16: "当選済み・ギター練習へ続行",
  retry16: "当選済み・楽曲失敗から継続",
  fail8: "未当選・楽曲で決着",
  fail16: "未当選・ギター練習へ続行",
  skillUp: "青・いい音！／いい感じ！",
  fullCombo: "緑・ノッてきた！／指が動く！",
  excellent: "赤・今のすごい！／鳥肌立った！",
  songDrum: "楽曲・ドラム",
  songGuitar: "楽曲・ギター",
  songDuo: "楽曲・セッション",
} as const;
export function isPracticeFlag(key: string): key is keyof typeof practiceFlags {
  return Object.hasOwn(practiceFlags, key);
}
// The color carries the odds. The words belong to the instrument in hand,
// and a red mark is always the partner's reaction to it.
export const hintNames = ["白", "青", "緑", "赤"] as const;
export const cheers = {
  drum: ["", "いい音！", "ノッてきた！", "今のすごい！"],
  guitar: ["", "いい感じ！", "指が動く！", "鳥肌立った！"],
} as const;
export function cheerSpeaker(guitar: boolean, hint: Hint) {
  return guitar === (hint === 3) ? "める" : "ナギ";
}
export const hintColors = ["white", "blue", "green", "red"] as const;
export const challenges = {
  drum: ["星屑スネア", "DRUM", 1],
  guitar: ["群青リフレイン", "GUITAR", 2],
  duo: ["彗星ユニゾン", "SESSION", 3],
} as const;

// The local preview can start a three-game challenge without a course.
export function inPractice(cue: Cue) {
  return !!cue.course && cue.course.marks.length < 8;
}
export function finalSong(s: GameState) {
  return s.mode === "normal" && s.cue?.left === 1 && !inPractice(s.cue);
}
// Only the 8G pass changes rooms on the checkpoint lever. A song is
// selected in the same draw as before but remains hidden until its first G.
export function practiceChange(
  s: Pick<GameState, "mode" | "cue" | "spin">,
): Cue | null {
  const { cue, spin } = s;
  if (
    s.mode !== "normal" ||
    !cue ||
    !inPractice(cue) ||
    cue.left !== 1 ||
    !spin?.cue
  )
    return null;
  const next = spin.cue;
  if (!inPractice(next)) return null;
  return cue.course?.target === 8 &&
    next.course?.target === 16 &&
    next.course.continued === "skip"
    ? next
    : null;
}
export function practiceDisplay(s: Pick<GameState, "mode" | "cue" | "spin">) {
  return s.mode === "normal" ? (practiceChange(s) ?? s.cue) : null;
}
// The settled screen is a projection of the last practice spin. Preserve
// the eighth white lamp without adding a mark to the draw a second time.
export function practiceCheckpoint(s: GameState) {
  const { cue, spin, scene } = s;
  return (
    !!cue &&
    inPractice(cue) &&
    cue.left === 1 &&
    (spin ? !practiceChange(s) : scene?.cue === cue)
  );
}
export function songEnded(s: GameState) {
  const last = s.scene?.cue;
  return !!last && !s.spin && last.left === 1 && !inPractice(last);
}
function retrying(cue: Cue) {
  return cue.course?.target === 8 && cue.course.route === "retry";
}
// A retry can lose its first song and still win the whole practice.
function clearsThisSong(cue: Cue) {
  return !!cue.prize && !retrying(cue);
}
function challengeTrack(win: boolean, r: number): Cue["track"] {
  if (win) return r < 0.16 ? "drum" : r < 0.51 ? "guitar" : "duo";
  return r < 0.58 ? "drum" : r < 0.92 ? "guitar" : "duo";
}
function course(target: 8 | 16, route: Route) {
  return { target, route, marks: [] as Hint[] };
}
const shortRouteRate = 0.6;
const skipRouteLimit = 0.87;

export function practiceEntry(
  prize: Cue["prize"],
  card: boolean,
  rng: Random,
): Cue {
  // The route does not depend on the prize. Most wins are drawn later
  // from the lamps, so a 16G route has more chances to win.
  const r = rng();
  const route =
    r < shortRouteRate ? "short" : r < skipRouteLimit ? "skip" : "retry";
  return { prize, card, track: "duo", left: 8, course: course(8, route) };
}
export function highRoll(role: Role, rng: Random, setting: Setting = 1) {
  const scale = setting === 0 ? settingZeroNormalScale : 1;
  if (role === "strong") return setting !== 0 && rng() < 0.33;
  if (role !== "cherry" && role !== "melon" && role !== "chance") return null;
  // A weak role only enters the practice. Its lamps decide the session.
  return rng() < 0.625 * scale ? false : null;
}
const replayBlueLimit = 0.86;
const replayGreenLimit = 0.98;
const rareGreenLimit = 0.66;

function roleHint(
  { role, common }: Pick<Spin, "role" | "common">,
  r: number,
): Hint {
  switch (role) {
    case "miss":
      return 0;
    case "bell":
      // Only a common bell is drawn. A bell with a stop order stays white.
      return common ? 1 : 0;
    case "replay":
      return r < replayBlueLimit ? 1 : r < replayGreenLimit ? 2 : 3;
    case "cherry":
    case "melon":
    case "chance":
      return r < rareGreenLimit ? 2 : 3;
    default:
      return 3;
  }
}
const hintWinRates = [0, 0.08, 0.2, 0.34] as const;
const hintWinRatesSix = [0, 0.125, 0.311, 0.528] as const;

type HintWinRates = typeof hintWinRates | typeof hintWinRatesSix;
// Average win rate of one practice game when this many bells light blue.
function lampAverage(
  [, blue, green, red]: HintWinRates,
  bells: number,
  rates: ReturnType<typeof roleRates> = triggerRates,
) {
  const weak = rates.cherry + rates.melon + rates.chance;
  return (
    bells * blue +
    rates.replay *
      (replayBlueLimit * blue +
        (replayGreenLimit - replayBlueLimit) * green +
        (1 - replayGreenLimit) * red) +
    weak * (rareGreenLimit * green + (1 - rareGreenLimit) * red) +
    rates.strong * red
  );
}
function practiceWinScale(hints: HintWinRates) {
  const expected = lampAverage(hints, normalBellRate);
  // Middle cherry takes its own award path. Match the original weighted
  // probability of no practice win across the three routes.
  const mean = expected / (1 - triggerRates.middleCherry);
  const originalMiss =
    shortRouteRate * (1 - mean) ** 7 + (1 - shortRouteRate) * (1 - mean) ** 14;
  let low = 0;
  let high = mean;
  for (let i = 0; i < 40; i++) {
    const win = (low + high) / 2;
    const miss = 1 - win;
    // With no win, the routes play 11, 19, or 22 draws through the last song.
    const zoneMiss =
      shortRouteRate * miss ** 11 +
      (skipRouteLimit - shortRouteRate) * miss ** 19 +
      (1 - skipRouteLimit) * miss ** 22;
    if (zoneMiss > originalMiss) low = win;
    else high = win;
  }
  return (low + high) / (2 * mean);
}

const winScale = practiceWinScale(hintWinRates);
const winScaleSix = practiceWinScale(hintWinRatesSix);
// Bells with a stop order no longer win. Raise every colour by the same
// factor so that one game, and so the whole practice, wins as often as when
// all bells were drawn.
const commonBellBalance = settings.map((setting) => {
  const hints = setting >= 6 ? hintWinRatesSix : hintWinRates;
  const rates = roleRates(setting);
  const bells = normalBellRate * (setting === 7 ? 2 : 1);
  return (
    lampAverage(hints, bells, rates) /
    lampAverage(hints, bells * commonBellShare(setting), rates)
  );
});
// Compensate for the changed HOLD lengths at the CZ entry lottery. Keep
// the mark colours, routes and all ST presentation weights independent.
const entryBalance = [1, 0.986, 0.995, 0.99, 1.01, 1.033, 1.008, 1] as const;

function drawPracticePrize(
  mark: Hint,
  rng: Random,
  high: number,
  setting: Setting,
): Cue["prize"] {
  if (!mark || setting === 0) return "";
  const rates = setting >= 6 ? hintWinRatesSix : hintWinRates;
  const scale = setting >= 6 ? winScaleSix : winScale * 1.09;
  const balance = entryBalance[setting] * commonBellBalance[setting];
  if (rng() >= rates[mark] * scale * balance) return "";
  return rng() < high ? "high" : "cz";
}

// The checkpoints and songs add no visible color to the practice history.
export function practiceTotal(
  marks: readonly Hint[],
  previous: readonly Hint[] = [],
) {
  let count = 0;
  let peak: Hint = 0;
  for (const row of [previous, marks]) {
    for (const mark of row.slice(0, 7)) {
      if (mark) count++;
      if (peak < mark) peak = mark;
    }
  }
  return { count, peak };
}
function secondHalf(c: Cue, marks: Hint[]): Cue {
  return {
    ...c,
    left: 8,
    course: {
      ...course(16, "short"),
      previous: marks,
      continued: inPractice(c) ? "skip" : "retry",
      ...(c.course?.fixedTrack ? { fixedTrack: c.course.fixedTrack } : {}),
      ...(c.course?.nextHint !== undefined
        ? { nextHint: c.course.nextHint }
        : {}),
    },
  };
}
function practiceStep(
  c: Cue,
  rng: Random,
  forced?: Hint,
  draw?: { spin: Spin; high: number },
): Cue {
  const stage = c.course!;
  const chosen = forced ?? stage.nextHint;
  const mark =
    c.left === 1 ? 0 : (chosen ?? (draw ? roleHint(draw.spin, rng()) : 0));
  // A won retry still loses its first song and wins after the second half.
  if (draw && chosen === undefined && !c.prize) {
    const prize = drawPracticePrize(mark, rng, draw.high, draw.spin.setting);
    if (prize) c = { ...c, prize };
  }
  const marks = [...stage.marks, mark];
  if (c.left === 1 && stage.route === "skip") return secondHalf(c, marks);
  const next = { ...stage, marks };
  delete next.nextHint;
  return {
    ...c,
    track:
      c.left === 1
        ? (stage.fixedTrack ?? challengeTrack(clearsThisSong(c), rng()))
        : c.track,
    left: c.left === 1 ? 3 : c.left - 1,
    course: next,
  };
}
export function advanceCue(
  prev: Cue,
  spin: Spin,
  hit: Cue["prize"],
  rng: Random,
  high = 0,
) {
  const c = { ...prev };
  const practice = inPractice(c);
  const latePrize =
    !hit && (!practice || c.left === 1) && (!c.prize || retrying(c))
      ? drawPracticePrize(roleHint(spin, rng()), rng, high, spin.setting)
      : "";
  if (hit) {
    c.prize = c.prize ? "high" : hit;
  } else if (latePrize && !c.prize) {
    c.prize = latePrize;
  }
  if (hit || latePrize) {
    // A late win can replace the planned failure of the first song.
    if (c.course && retrying(c)) c.course = { ...c.course, route: "short" };
  }
  if (practice) spin.cue = practiceStep(c, rng, undefined, { spin, high });
  else if (c.left > 1) spin.cue = { ...c, left: c.left - 1 };
  else if (c.course && retrying(c)) spin.cue = secondHalf(c, c.course.marks);
  else {
    spin.cue = null;
    spin.event = c.prize;
  }
}
export function presetCue(
  s: GameState,
  key: keyof typeof practiceFlags,
  rng: Random,
): Cue {
  const c: Cue = {
    track: "duo",
    left: 8,
    prize: "cz",
    course: course(8, "short"),
  };
  switch (key) {
    case "practice8":
      return c;
    case "practice16":
      return { ...c, course: course(8, "skip") };
    case "retry16":
      return { ...c, course: course(8, "retry") };
    case "fail8":
      return { ...c, prize: "" };
    case "fail16":
      return { ...c, prize: "", course: course(8, "skip") };
    case "songGuitar":
    case "songDrum":
    case "songDuo":
      return {
        track:
          key === "songGuitar" ? "guitar" : key === "songDrum" ? "drum" : "duo",
        prize: "cz",
        left: 3,
      };
    default: {
      const current = s.cue && inPractice(s.cue) && s.cue.left > 1 ? s.cue : c;
      return practiceStep(
        current,
        rng,
        key === "skillUp" ? 1 : key === "fullCombo" ? 2 : 3,
      );
    }
  }
}

export function validCue(cue?: Cue | null) {
  if (cue == null) return true;
  if (
    !["drum", "guitar", "duo"].includes(cue.track) ||
    !["", "cz", "high"].includes(cue.prize) ||
    (cue.card != null && typeof cue.card !== "boolean")
  )
    return false;
  const stage = cue.course;
  if (stage === undefined) return [1, 2, 3].includes(cue.left);
  if (
    !stage ||
    (stage.nextHint !== undefined && ![0, 1, 2, 3].includes(stage.nextHint)) ||
    (stage.fixedTrack !== undefined &&
      !["drum", "guitar", "duo"].includes(stage.fixedTrack)) ||
    (stage.continued !== undefined &&
      (stage.target !== 16 || !["skip", "retry"].includes(stage.continued)))
  )
    return false;
  const marks = (v: unknown): v is Hint[] =>
    Array.isArray(v) &&
    v.length <= 8 &&
    v.every((n) => [0, 1, 2, 3].includes(n)) &&
    (v.length < 8 || v[7] === 0);
  if (!marks(stage.marks) || !["short", "skip", "retry"].includes(stage.route))
    return false;
  if (stage.target === 16) {
    if (
      !marks(stage.previous) ||
      stage.previous.length !== 8 ||
      stage.route !== "short"
    )
      return false;
  } else if (stage.target !== 8 || stage.previous !== undefined) return false;
  return inPractice(cue)
    ? cue.left === 8 - stage.marks.length
    : stage.route !== "skip" && [1, 2, 3].includes(cue.left);
}
