import type {
  Cue,
  Random,
  Role,
  GameState,
  Spin,
  Hint,
  Route,
} from "./types.ts";

export const practiceFlags = {
  practice8: "前半でクリア",
  practice16: "後半へ続行 → クリア",
  retry16: "前半で失敗 → 後半で再挑戦",
  fail8: "前半で失敗",
  fail16: "後半で失敗",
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
export function practiceChange(s: GameState): Cue | null {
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
export function practiceDisplay(s: GameState) {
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
export function challengeTrack(win: boolean, r: number): Cue["track"] {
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
  // Select the route after deciding the prize. The proportions include
  // the subsequent opportunities for a miss to become a win.
  const r = rng();
  const route = prize
    ? r < 0.39
      ? "short"
      : r < 0.73
        ? "skip"
        : "retry"
    : r < 0.54
      ? "short"
      : r < 0.82
        ? "skip"
        : "retry";
  return { prize, card, track: "duo", left: 8, course: course(8, route) };
}
export function highRoll(role: Role, rng: Random) {
  if (role === "strong") return rng() < 0.66;
  if (role !== "cherry" && role !== "melon" && role !== "chance") return null;
  if (rng() >= 0.625) return null;
  return rng() < 0.25;
}
function hint(win: boolean, r: number): Hint {
  if (win) return r < 0.48 ? 0 : r < 0.75 ? 1 : r < 0.93 ? 2 : 3;
  return r < 0.8 ? 0 : r < 0.956 ? 1 : r < 0.994 ? 2 : 3;
}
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
function practiceStep(c: Cue, rng: Random, forced?: Hint): Cue {
  const stage = c.course!;
  const mark =
    c.left === 1 ? 0 : (forced ?? stage.nextHint ?? hint(!!c.prize, rng()));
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
) {
  const c = { ...prev };
  if (hit) {
    c.prize = c.prize ? "high" : hit;
    // A new hit during the deliberately missed first song clears it now.
    if (c.course && retrying(c)) c.course = { ...c.course, route: "short" };
  }
  if (inPractice(c)) spin.cue = practiceStep(c, rng);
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
