// Only the existing cabinet chimes use synthesized notes. No default
// two-tone fallback for a silent lamp, a session or a future event.
export const accents = new Set([
  "drum",
  "guitar",
  "duo",
  "live",
  "encore",
  "downbeat",
]);

const simple = [660, 880];
const notes = new Map<string, readonly number[]>([
  ["finale", [311, 466, 622, 784, 932, 1244, 1568, 1865]],
  ["legend", [659, 988, 1318, 1976, 2637]],
  ["bet", [1318, 1568, 1760]],
  ["drum", [220, 330, 392, 494, 587]],
  ["guitar", [392, 523, 659, 784, 1047]],
  ["duo", [330, 392, 523, 659, 784, 988, 1319]],
  ["bell", [988, 1319, 1568]],
  ["live", [392, 494, 587, 784, 988, 1175]],
  ["encore", [659, 784, 880, 988, 1175, 1318]],
  ["downbeat", [262, 330, 392, 523, 659, 784, 1047, 1318, 1568, 2093]],
  ["on", simple],
  ["auto", simple],
  ["reward", simple],
  ["opening", simple],
  ["stage-drum", simple],
  ["stage-guitar", simple],
  ["stage-duo", simple],
]);
export function chimeNotes(type: string) {
  return notes.get(type) ?? [];
}
