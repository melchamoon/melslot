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

export const practiceFlags = {
  practice8: "当選済み・楽曲で決着",
  practice16: "当選済み・ギター練習へ続行",
  retry16: "当選済み・楽曲失敗から継続",
  fail8: "未当選・楽曲で決着",
  fail16: "未当選・ギター練習へ続行",
  skillUp: "青・スキルアップ",
  fullCombo: "緑・フルコンボ",
  excellent: "赤・エクセレント",
  songDrum: "楽曲・ドラム",
  songGuitar: "楽曲・ギター",
  songDuo: "楽曲・セッション",
} as const;
export function isPracticeFlag(key: string): key is keyof typeof practiceFlags {
  return Object.hasOwn(practiceFlags, key);
}
export const hints = [
  "",
  "スキルアップ",
  "フルコンボ",
  "エクセレント",
] as const;
export const hintColors = ["white", "blue", "green", "red"] as const;
export const challenges = {
  drum: ["星屑スネア", "DRUM", 1],
  guitar: ["群青リフレイン", "GUITAR", 2],
  duo: ["彗星ユニゾン", "SESSION", 3],
} as const;

// A cue without a course represents a three-game challenge saved by an
// older version or selected directly from the local preview controls.
export function inPractice(cue: Cue) {
  return !!cue.course && cue.course.marks.length < 8;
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
export function practiceEntry(
  prize: Cue["prize"],
  card: boolean,
  rng: Random,
): Cue {
  // The route does not depend on the prize. Most wins are drawn later
  // from the lamps, so a 16G route has more chances to win.
  const r = rng();
  const route = r < 0.6 ? "short" : r < 0.87 ? "skip" : "retry";
  return { prize, card, track: "duo", left: 8, course: course(8, route) };
}
export function highRoll(role: Role, rng: Random) {
  if (role === "strong") return rng() < 0.33;
  if (role !== "cherry" && role !== "melon" && role !== "chance") return null;
  // A weak role only enters the practice. Its lamps decide the session.
  return rng() < 0.625 ? false : null;
}
// The lamp of each practice game follows the role drawn at the lever.
export function roleHint(role: Role, r: number): Hint {
  switch (role) {
    case "miss":
      return 0;
    case "bell":
      return 1;
    case "replay":
      return r < 0.86 ? 1 : r < 0.98 ? 2 : 3;
    case "cherry":
    case "melon":
    case "chance":
      return r < 0.66 ? 2 : 3;
    default:
      return 3;
  }
}
// Each colored lamp draws the session by its color. With the role rates
// and the route split, the whole practice wins about 25% of the time.
export const hintWinRates = [0, 0.08, 0.2, 0.34] as const;
const hintWinRatesSix = [0, 0.125, 0.311, 0.528] as const;
// The two white checkpoints and the time spent playing a song never
// contribute. Only settled lamps are public, even with a draw in progress.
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
  draw?: { role: Role; high: number; setting: Setting },
): Cue {
  const stage = c.course!;
  const chosen = forced ?? stage.nextHint;
  const mark =
    c.left === 1 ? 0 : (chosen ?? (draw ? roleHint(draw.role, rng()) : 0));
  // A won retry still loses its first song and wins after the second half.
  const rates = draw?.setting === 6 ? hintWinRatesSix : hintWinRates;
  if (draw && chosen === undefined && !c.prize && rng() < rates[mark])
    c = { ...c, prize: rng() < draw.high ? "high" : "cz" };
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
  if (hit) {
    c.prize = c.prize ? "high" : hit;
    // A new hit during the deliberately missed first song clears it now.
    if (c.course && retrying(c)) c.course = { ...c.course, route: "short" };
  }
  if (inPractice(c))
    spin.cue = practiceStep(c, rng, undefined, {
      role: spin.role,
      high,
      setting: spin.setting,
    });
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
