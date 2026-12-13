// Sixteenths in 4/4. tools/challenge_music.py also reads these scores, so
// audio, taps and practice sections use one clock and the same arrangements.
const patterns = {
  break: { kick: [0, 3, 6, 10, 14], snare: [4, 12], ghost: [1, 7, 9, 15] },
  drag: { kick: [0, 2, 7, 8, 11, 14], snare: [4, 12], ghost: [3, 5, 10, 13] },
  roll: {
    kick: [0, 6, 8, 10],
    snare: [4, 12],
    ghost: [2, 3, 7, 11, 13, 14, 15],
  },
  riff: { kick: [0, 3, 6, 8, 11], snare: [4, 12], ghost: [7, 15] },
  drive: { kick: [0, 2, 6, 8, 10, 14], snare: [4, 12], ghost: [5, 11] },
  stop: { kick: [0, 3, 6, 8], snare: [4, 12], ghost: [9, 10, 11, 14, 15] },
  twin: { kick: [0, 1, 3, 6, 8, 9, 11, 14], snare: [4, 12], ghost: [7, 15] },
  flight: { kick: [0, 2, 5, 7, 8, 10, 13, 15], snare: [4, 12], ghost: [3, 11] },
};
const figures = {
  bell: [0, 3, 6, 10, 12],
  echo: [0, 4, 7, 11, 14],
  skip: [0, 2, 3, 6, 8, 12, 14],
  glide: [0, 3, 6, 8, 11, 14],
  surge: [0, 2, 4, 6, 8, 10, 12, 14],
  climb: [0, 2, 4, 5, 6, 8, 10, 12, 15],
  ring: [0, 6, 8, 12],
};
const harmony = {
  chop: [2, 6, 11, 14],
  power: [0, 3, 6, 8, 10, 13],
  open: [0, 6, 8, 14],
  gallop: [0, 2, 3, 6, 8, 10, 11, 14],
};
function bar(
  root: number,
  beat: keyof typeof patterns,
  backing: keyof typeof harmony,
  figure: keyof typeof figures,
  ...pitches: number[]
) {
  // Negative roots represent minor chords. Lead pitches are MIDI notes.
  const lead = figures[figure].map((step, i) => [step, pitches[i]]);
  return {
    root: Math.abs(root),
    third: root < 0 ? 3 : 4,
    beat,
    ...patterns[beat],
    hats: [0, 2, 4, 6, 8, 10, 12, 14],
    chords: harmony[backing],
    lead,
  };
}
export const challengeScores = {
  songDrum: {
    bpm: 156,
    bars: [
      bar(-38, "roll", "chop", "ring", 74, 81, 77, 76),
      bar(-38, "break", "chop", "bell", 74, 72, 69, 65, 69),
      bar(46, "drag", "chop", "echo", 70, 77, 74, 72, 69),
      bar(45, "roll", "open", "ring", 73, 76, 69, 73),
      bar(-38, "break", "chop", "bell", 74, 81, 77, 76, 74),
      bar(41, "drag", "chop", "echo", 72, 76, 77, 74, 72),
      bar(-43, "break", "chop", "skip", 70, 72, 74, 77, 79, 74, 70),
      bar(45, "stop", "open", "ring", 69, 73, 76, 81),
      bar(46, "drag", "chop", "bell", 82, 81, 77, 74, 77),
      bar(48, "break", "chop", "echo", 79, 76, 72, 74, 76),
      bar(-38, "drag", "chop", "bell", 77, 76, 74, 69, 72),
      bar(-38, "roll", "open", "ring", 74, 77, 81, 84),
      bar(-43, "break", "chop", "skip", 82, 81, 79, 77, 74, 79, 77),
      bar(48, "drag", "chop", "bell", 76, 72, 79, 76, 77),
      bar(46, "break", "chop", "echo", 74, 70, 77, 74, 70),
      bar(45, "roll", "open", "ring", 76, 73, 69, 73),
    ],
  },
  songGuitar: {
    bpm: 174,
    bars: [
      bar(-42, "riff", "power", "glide", 66, 69, 73, 76, 73, 71),
      bar(38, "drive", "power", "skip", 69, 68, 69, 73, 74, 73, 69),
      bar(45, "riff", "open", "glide", 76, 73, 69, 73, 76, 78),
      bar(40, "stop", "power", "echo", 80, 76, 71, 73, 76),
      bar(-42, "riff", "power", "glide", 78, 76, 73, 69, 73, 71),
      bar(38, "drive", "power", "skip", 69, 68, 69, 73, 74, 76, 78),
      bar(-47, "riff", "open", "surge", 83, 81, 78, 76, 74, 73, 71, 69),
      bar(37, "roll", "power", "ring", 68, 70, 73, 77),
      bar(38, "drive", "open", "echo", 78, 81, 78, 76, 74),
      bar(40, "riff", "power", "glide", 76, 71, 68, 71, 73, 76),
      bar(-37, "drive", "open", "echo", 80, 76, 73, 76, 80),
      bar(-42, "stop", "power", "glide", 81, 80, 78, 73, 76, 78),
      bar(38, "riff", "power", "skip", 81, 80, 81, 78, 74, 76, 78),
      bar(-47, "drive", "open", "surge", 83, 81, 78, 76, 74, 76, 78, 81),
      bar(37, "drive", "power", "climb", 80, 77, 73, 75, 77, 80, 83, 80, 77),
      bar(-42, "roll", "open", "ring", 78, 73, 69, 68),
    ],
  },
  songDuo: {
    bpm: 186,
    bars: [
      bar(40, "twin", "gallop", "skip", 76, 78, 80, 83, 88, 86, 83),
      bar(42, "flight", "open", "glide", 82, 78, 73, 78, 82, 83),
      bar(-39, "twin", "gallop", "surge", 87, 85, 83, 82, 78, 75, 78, 82),
      bar(-44, "roll", "open", "glide", 83, 80, 75, 80, 82, 83),
      bar(40, "flight", "gallop", "skip", 88, 87, 85, 83, 80, 78, 76),
      bar(-37, "twin", "open", "climb", 73, 75, 76, 78, 80, 83, 80, 76, 75),
      bar(42, "flight", "gallop", "surge", 73, 78, 82, 85, 88, 85, 82, 78),
      bar(47, "stop", "open", "ring", 83, 78, 75, 71),
      bar(40, "drive", "open", "echo", 76, 80, 83, 85, 83),
      bar(42, "riff", "open", "echo", 82, 78, 73, 78, 82),
      bar(-39, "drive", "power", "glide", 87, 83, 82, 78, 82, 83),
      bar(-44, "roll", "open", "climb", 80, 78, 75, 78, 80, 83, 85, 87, 83),
      bar(40, "twin", "gallop", "skip", 88, 87, 85, 83, 80, 83, 88),
      bar(-44, "flight", "gallop", "surge", 87, 83, 80, 78, 75, 78, 80, 83),
      bar(42, "twin", "gallop", "climb", 82, 78, 73, 75, 78, 82, 85, 88, 85),
      bar(47, "roll", "open", "ring", 87, 83, 78, 75),
    ],
  },
};
export type SongId = keyof typeof challengeScores;
export function isSong(id: string): id is SongId {
  return Object.hasOwn(challengeScores, id);
}
type Bar = ReturnType<typeof bar>;
export function songDrums(measure: Bar, course: number) {
  if (!course)
    return [
      [0, 0],
      [4, 1],
      [8, measure.kick.includes(8) ? 0 : 2],
      [12, 1],
    ];
  return [
    ...measure.kick.map((t) => [t, 0]),
    ...measure.snare.map((t) => [t, 1]),
    ...measure.hats
      .filter((t) => course === 2 || t % 4 === 0)
      .map((t) => [t, 2]),
    ...(course === 2 ? measure.ghost.map((t) => [t, 1]) : []),
  ];
}
export function songFrets(measure: Bar, course: number) {
  const result: number[][] = [];
  for (const [step, note] of measure.lead) {
    if (!course && (step - (result.at(-1)?.[0] ?? -4) < 4 || step > 12))
      continue;
    result.push([step, note <= 73 ? 0 : note <= 79 ? 1 : 2]);
  }
  if (course === 2) {
    for (const step of measure.chords) {
      const melody = result.find(([t]) => t === step);
      result.push([step, melody?.[1] === 0 ? 2 : 0]);
    }
  }
  return result;
}
