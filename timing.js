// Reel sessions are short repeating grooves. Stops are always legal, even
// away from a note. The three lanes correspond to the three reel buttons.
const grooves = {
  drum: [
    [0, 1.5, 2, 3.5],
    [1, 3],
    [0.5, 1.5, 2.5, 3.5],
  ],
  guitar: [
    [0, 2],
    [0.75, 1.5, 2.75, 3.5],
    [1, 2.5, 3],
  ],
};
export function offsets(part, lane, beat) {
  const inBar = beat - 4 * Math.floor(beat / 4);
  const out = [];
  for (const pos of grooves[part][lane]) {
    const delta = pos - inBar;
    if (delta > 2) out.push(delta - 4);
    out.push(delta);
    if (delta < 0) out.push(delta + 4);
  }
  return out;
}
export function nearest(part, lane, beat) {
  return offsets(part, lane, beat).reduce(
    (best, delta) => (Math.abs(delta) < Math.abs(best) ? delta : best),
    4,
  );
}
export function timingRange(n) {
  return Number.isInteger(n) && Math.abs(n) <= 250 ? n : 0;
}
