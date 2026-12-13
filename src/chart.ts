import {
  challengeScores,
  isSong,
  songDrums,
  songFrets,
} from "./challenge-score.ts";
import type { Track } from "./tracks.ts";
import type { Instrument, Grade, Scores, GameState } from "./engine/types.ts";
import { tracks, trackNames } from "./tracks.ts";

// A sixteenth is one step. These accents follow the kick, fill and melody
// patterns in tools/compose.py. Each loop has 16 measures in 4/4.
export const instruments = ["drum", "guitar"] as const;
export function isInstrument(key: unknown): key is Instrument {
  return key === "drum" || key === "guitar";
}
export const courses = ["BASIC", "ADVANCED", "EXPERT"];
export const beatLength = (track: Track) => 60000 / tracks[track][1];
const roots = {
  finale: [44, 46, 43, 48, 41, 46, 39, 48],
  normal: [41, 43, 40, 45, 41, 43, 45, 48],
  chance: [40, 38, 36, 35, 40, 43, 45, 35],
  cz: [38, 38, 39, 41, 38, 41, 43, 45],
  rush: [41, 43, 45, 48, 41, 40, 38, 40],
  bonus: [48, 43, 45, 40, 41, 48, 38, 43],
  legend: [40, 43, 38, 45, 48, 38, 40, 47],
  upper: [38, 46, 41, 48, 38, 46, 43, 45],
};
export function chordRoot(id: Track, bar: number) {
  if (isSong(id)) return challengeScores[id].bars[((bar % 16) + 16) % 16].root;
  return roots[id][((bar % 8) + 8) % 8];
}
function lead(id: Track, bar: number) {
  if (id === "chance") {
    // Glass / guitar call and response in tools/chance.py.
    const taps = bar % 2 === 0 ? [0, 3, 6, 8, 13] : [0, 4, 7, 10, 14];
    const pattern = [
      [0, 1, 2, 2, 1],
      [2, 1, 0, 0, 1],
      [0, 1, 1, 2, 1],
      [1, 0, 1, 1, 2],
      [2, 2, 1, 0, 1],
      [0, 1, 1, 2, 1],
      [2, 1, 1, 0, 0],
      [0, 1, 1, 2, 2],
    ][bar % 8];
    return taps.map((n, i) => [n, pattern[i]]);
  }
  if (id === "finale") {
    const taps =
      bar % 2 === 0
        ? [0, 3, 6, 8, 12]
        : bar % 4 === 3
          ? [0, 4, 6, 8, 14]
          : [0, 4, 6, 10, 14];
    const pattern = [
      [1, 0, 1, 2, 1],
      [2, 0, 1, 0, 2],
      [0, 1, 2, 1, 2],
      [2, 1, 0, 1, 0],
      [0, 1, 2, 1, 2],
      [2, 1, 0, 1, 0],
      [0, 1, 2, 1, 0],
      [2, 1, 0, 1, 2],
    ][bar % 8];
    return taps.map((n, i) => [n, pattern[i]]);
  }
  if (id === "legend") {
    // The lead in tools/legend.py jumps two frets on the bent notes.
    return [
      [
        [0, 0],
        [3, 1],
        [5, 2],
        [8, 1],
        [10, 2],
      ],
      [
        [0, 2],
        [2, 1],
        [4, 0],
        [7, 1],
        [10, 2],
        [12, 0],
      ],
      [
        [0, 0],
        [6, 1],
        [8, 0],
        [12, 2],
        [14, 1],
      ],
      [
        [0, 2],
        [8, 1],
        [10, 0],
        [12, 1],
      ],
      [
        [0, 0],
        [3, 1],
        [5, 2],
        [7, 0],
        [12, 2],
        [14, 1],
      ],
      [
        [0, 2],
        [4, 1],
        [8, 0],
      ],
      [
        [0, 0],
        [2, 1],
        [4, 2],
        [8, 1],
        [10, 2],
        [12, 0],
      ],
      [
        [0, 2],
        [3, 1],
        [6, 0],
        [10, 2],
      ],
    ][bar % 8];
  }
  if (id === "upper") {
    if (bar % 4 === 3)
      return [0, 1, 2, 3, 5, 4, 3, 2].map((n, i) => [2 * i, n]);
    return bar % 2 === 0
      ? [
          [0, 1],
          [2, 2],
          [4, 3],
          [7, 4],
          [10, 3],
          [12, 2],
          [14, 3],
        ]
      : [
          [0, 5],
          [6, 4],
          [8, 3],
          [11, 1],
          [14, 2],
        ];
  }
  if (id === "normal" && [0, 3].includes(bar % 4))
    return [
      [0, 0],
      [6, 1],
      [10, 2],
    ];
  let notes =
    bar % 2 === 0
      ? [
          [0, 2],
          [3, 3],
          [6, 4],
          [10, 2],
          [12, 1],
        ]
      : [
          [0, 3],
          [4, 2],
          [6, 1],
          [8, 2],
          [14, 0],
        ];
  if (id === "cz") notes = [0, 1, 2, 3, 4, 3, 2, 1].map((n, i) => [i * 2, n]);
  return bar >= 8 ? notes.map(([t, n]) => [t, 5 - n]) : notes;
}
function drum(id: Track, bar: number, course: number) {
  if (isSong(id)) return songDrums(challengeScores[id].bars[bar], course);
  const fill = id === "legend" ? bar % 8 === 7 : bar % 4 === 3;
  if (!course) {
    // Four hits every bar. The third beat in the calmer rehearsal track
    // lands on the hat. Every fourth measure opens on a crash.
    return [
      [0, bar % 4 === 0 ? 2 : 0],
      [4, 1],
      [8, id === "normal" ? 2 : 0],
      [12, 1],
    ];
  }
  if (id === "finale" && bar < 4) {
    // The first four measures use a restrained half-time groove.
    return [
      [0, 0],
      [4, 1],
      [8, 0],
      [12, 1],
      ...(course === 1 ? [2, 10] : [0, 2, 4, 6, 8, 10, 12, 14]).map((t) => [
        t,
        2,
      ]),
    ];
  }
  const part = [];
  const fast = course === 2;
  const kicks =
    id === "normal"
      ? [0, 6, 10]
      : fast
        ? [0, 3, 6, 8, 10, 11, 14]
        : [0, 6, 8, 10];
  for (let n = 0; n < 16; n++) {
    if (id === "legend" && (bar % 8 === 2 || (bar % 8 === 4 && n >= 8))) {
      if (fast || n % 2 === 0) part.push([n, [1, 2, 1, 2, 0, 1, 2, 0][n % 8]]);
      continue;
    }
    if (fill && n >= 12) {
      if (fast || n % 2 === 0) part.push([n, [1, 2, 1, 0][n - 12]]);
      continue;
    }
    if (
      kicks.includes(n) ||
      (fast && bar >= 8 && id === "upper" && n % 4 === 1)
    )
      part.push([n, 0]);
    if (n === 4 || n === 12) part.push([n, 1]);
    if (fast ? n % 2 === 0 : [2, 14].includes(n) || (n === 0 && bar % 4 === 0))
      part.push([n, 2]);
  }
  return part;
}
function guitar(id: Track, bar: number, course: number) {
  if (isSong(id)) return songFrets(challengeScores[id].bars[bar], course);
  const notes = lead(id, bar);
  const frets = [0, 1, 2, 0, 1, 2];
  const result = [];
  for (const [i, [t, pitch]] of notes.entries()) {
    const lane = frets[pitch];
    if (!course && i !== 0 && (t - (result.at(-1)?.[0] ?? 0) < 4 || t > 12))
      continue;
    result.push([t, lane]);
    if (course === 2 && i === 0 && bar % 2 === 0)
      result.push([t, (lane + 2) % 3]);
  }
  if (course === 2 && id !== "cz" && id !== "upper" && id !== "normal") {
    for (const i of [0, 6, 8, 12]) {
      if (!result.some(([t]) => t === i)) result.push([i, bar % 3]);
    }
  }
  return result;
}
export function chart(track: Track, part: Instrument, course: number) {
  const beat = beatLength(track);
  const list = [];
  for (let bar = 0; bar < 16; bar++) {
    const notes =
      part === "drum" ? drum(track, bar, course) : guitar(track, bar, course);
    for (const [step, lane] of notes) {
      const tick = bar * 16 + step;
      list.push({
        lane,
        tick,
        ms: (beat * tick) / 4,
        accent: step === 0 && bar % 4 === 0,
      });
    }
  }
  return list.sort((a, b) => a.tick - b.tick || a.lane - b.lane);
}
export const windowMs = 132;
export function judgement(delta: number) {
  const error = Math.abs(delta);
  return error <= 42
    ? "perfect"
    : error <= 85
      ? "great"
      : error <= windowMs
        ? "good"
        : "miss";
}
export function emptyScore() {
  return {
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
    combo: 0,
    max: 0,
    early: 0,
    late: 0,
  };
}
export interface Note {
  lane: number;
  ms: number;
  tick: number;
  accent: boolean;
  result?: Grade | "miss";
}
export type Take = ReturnType<typeof newTake>;
export function newTake(notes: Note[]) {
  return { notes: notes.map((n) => ({ ...n })), first: 0, stats: emptyScore() };
}
export function expire(take: Take, ms: number) {
  let missed = 0;
  while (take.first < take.notes.length) {
    const note = take.notes[take.first];
    if (!note.result && ms <= note.ms + windowMs) break;
    if (!note.result) {
      note.result = "miss";
      take.stats.miss++;
      take.stats.combo = 0;
      missed++;
    }
    take.first++;
  }
  return missed;
}
export function hit(take: Take, lane: number, ms: number) {
  expire(take, ms);
  let which = null;
  for (let n = take.first; n < take.notes.length; n++) {
    const note = take.notes[n];
    if (note.ms - ms > windowMs) break;
    if (note.result || note.lane !== lane) continue;
    if (!which || Math.abs(note.ms - ms) < Math.abs(which.ms - ms))
      which = note;
  }
  if (!which) return null;
  const delta = ms - which.ms;
  const result = (which.result = judgement(delta));
  const stats = take.stats;
  stats[result]++;
  if (Math.abs(delta) > 18) stats[delta < 0 ? "early" : "late"]++;
  stats.combo = result === "good" ? 0 : stats.combo + 1;
  stats.max = Math.max(stats.max, stats.combo);
  return { result, delta, accent: which.accent } as const;
}
export function points(take: Take) {
  const { perfect, great, good } = take.stats;
  return Math.round(
    (1000000 * (perfect + 0.75 * great + 0.3 * good)) / take.notes.length,
  );
}
export function rating(score: number) {
  return score === 1000000
    ? "EXC"
    : score >= 950000
      ? "SS"
      : score >= 900000
        ? "S"
        : score >= 800000
          ? "A"
          : score >= 700000
            ? "B"
            : score >= 600000
              ? "C"
              : "D";
}
export function bestScore(
  s: Pick<GameState, "scores">,
  key: string,
  take: Take,
) {
  const score = points(take);
  const previous = s.scores[key];
  const record = !previous || score > previous.score;
  const full = take.stats.max === take.notes.length;
  s.scores[key] = {
    score: Math.max(previous?.score || 0, score),
    plays: (previous?.plays || 0) + 1,
    max: Math.max(previous?.max || 0, take.stats.max),
    full: previous?.full || full,
  };
  return {
    record,
    score,
    full,
    grade: rating(score),
    delta: previous ? score - previous.score : null,
  };
}
export function validScores(scores: Scores) {
  const clean: Scores = {};
  for (const track of trackNames)
    for (const part of instruments)
      for (let c = 0; c < courses.length; c++) {
        const id = [track, part, c].join("-");
        const best = scores?.[id];
        if (
          best &&
          (["score", "plays", "max"] as const).every(
            (k) => Number.isSafeInteger(best[k]) && best[k] >= 0,
          ) &&
          best.score <= 1000000 &&
          typeof best.full === "boolean"
        )
          clean[id] = {
            score: best.score,
            plays: best.plays,
            max: best.max,
            full: best.full,
          };
      }
  return clean;
}
