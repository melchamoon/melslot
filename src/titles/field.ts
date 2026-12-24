/** Pixels along each side of a glyph's cell, and pixels to 1em inside it. */
export const cell = 512;
export const em = 320;
/** Room for the plates around the ink, in em. */
const margin = 0.17;
/** The far field holds one pixel for four of the cell. */
const coarse = 4;
export const farCell = cell / coarse;

/** Distances from the outline of a glyph in em, negative inside. */
export type Field = {
  /** Fine enough to shape metal, but only around the ink. */
  near: Float32Array<ArrayBuffer>;
  /** Pixels across and up the near field. */
  size: readonly [columns: number, rows: number];
  /** Pairs over the whole cell: the distance and a wide average of it. */
  far: Float32Array<ArrayBuffer>;
};

// Follows the half-covered line between pixels as short segments, four numbers
// each. Steps of a whole pixel would show as teeth in the reflections.
const corners = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
] as const;
function trace(coverage: Uint8Array) {
  const segments: number[] = [];
  for (let i = 0; i < cell * (cell - 1); i++) {
    const solid = coverage[i] > 127;
    if (
      solid === coverage[i + 1] > 127 &&
      solid === coverage[i + cell] > 127 &&
      solid === coverage[i + cell + 1] > 127
    )
      continue;
    const [x, y] = [i % cell, Math.floor(i / cell)];
    if (x === cell - 1) continue;
    const level = ([dx, dy]: readonly [number, number]) =>
      coverage[i + dx + dy * cell] - 127.5;
    corners.forEach((from, k) => {
      const to = corners[(k + 1) % 4];
      const [a, b] = [level(from), level(to)];
      if (a > 0 === b > 0) return;
      const share = a / (a - b);
      segments.push(
        x + from[0] + (to[0] - from[0]) * share,
        y + from[1] + (to[1] - from[1]) * share,
      );
    });
  }
  return new Float32Array(segments);
}

// Hands the nearest segment from pixel to pixel, down the cell and back up.
function measure(segments: Float32Array) {
  const nearest = new Int32Array(cell * cell).fill(-1);
  const distance = new Float32Array(cell * cell).fill(Infinity);
  function offer(x: number, y: number, segment: number) {
    const i = y * cell + x;
    if (segment < 0 || segment === nearest[i]) return;
    const x0 = segments[segment];
    const y0 = segments[segment + 1];
    const dx = segments[segment + 2] - x0;
    const dy = segments[segment + 3] - y0;
    const along = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1);
    const k = along < 0 ? 0 : along > 1 ? 1 : along;
    const awayX = x0 + dx * k - x;
    const awayY = y0 + dy * k - y;
    const squared = awayX * awayX + awayY * awayY;
    if (squared >= distance[i]) return;
    distance[i] = squared;
    nearest[i] = segment;
  }
  for (let i = 0; i < segments.length; i += 4) {
    const x = Math.floor(Math.min(segments[i], segments[i + 2]));
    const y = Math.floor(Math.min(segments[i + 1], segments[i + 3]));
    for (const dy of [0, 1]) for (const dx of [0, 1]) offer(x + dx, y + dy, i);
  }
  const last = cell - 1;
  for (const step of [1, -1]) {
    const [first, end] = step > 0 ? [0, cell] : [last, -1];
    for (let y = first; y !== end; y += step) {
      const row = y * cell;
      const behind = (y - step) * cell;
      if (y !== first)
        for (let x = 0; x < cell; x++) {
          offer(x, y, nearest[behind + x]);
          if (x > 0) offer(x, y, nearest[behind + x - 1]);
          if (x < last) offer(x, y, nearest[behind + x + 1]);
        }
      for (let x = 1; x < cell; x++) offer(x, y, nearest[row + x - 1]);
      for (let x = last - 1; x >= 0; x--) offer(x, y, nearest[row + x + 1]);
    }
  }
  return distance.map(Math.sqrt);
}

const inside = (i: number) => Math.min(cell - 1, Math.max(0, i));
// A small bell curve rounds the corners between segments.
const bell = [0.2606, 0.1612, 0.1171, 0.0645, 0.0269];
function soften(field: Float32Array, step: number, next: number) {
  const out = new Float32Array(field.length);
  for (let start = 0; start < cell * next; start += next)
    for (let i = 0; i < cell; i++) {
      let sum = field[start + i * step] * bell[0];
      for (let k = 1; k < bell.length; k++)
        sum +=
          bell[k] *
          (field[start + inside(i - k) * step] +
            field[start + inside(i + k) * step]);
      out[start + i * step] = sum;
    }
  return out;
}
const radius = 7;
function average(field: Float32Array, step: number, next: number) {
  const out = new Float32Array(field.length);
  for (let start = 0; start < cell * next; start += next) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++)
      sum += field[start + inside(k) * step];
    for (let i = 0; i < cell; i++) {
      out[start + i * step] = sum / (2 * radius + 1);
      sum +=
        field[start + inside(i + radius + 1) * step] -
        field[start + inside(i - radius) * step];
    }
  }
  return out;
}

/**
 * Turns the coverage of one glyph (top row first) into its distance field. The
 * bottom row comes first there, as in WebGL.
 */
export function distanceField(
  coverage: Uint8Array,
  ink: { width: number; height: number },
): Field {
  let sharp = measure(trace(coverage)).map(
    (distance, i) => (coverage[i] > 127 ? -distance : distance) / em,
  );
  sharp = soften(soften(sharp, 1, cell), cell, 1);
  let wide = average(average(sharp, 1, cell), cell, 1);
  wide = average(average(wide, 1, cell), cell, 1);

  const pixels = (length: number) =>
    Math.min(cell, 2 * Math.ceil((length / 2 + margin) * em));
  const [columns, rows] = [pixels(ink.width), pixels(ink.height)];
  const near = new Float32Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    const from = ((cell - rows) / 2 + y) * cell + (cell - columns) / 2;
    near.set(sharp.subarray(from, from + columns), (rows - 1 - y) * columns);
  }
  const far = new Float32Array(farCell * farCell * 2);
  for (let y = 0; y < farCell; y++)
    for (let x = 0; x < farCell; x++) {
      // The middle of a far pixel is the corner of four pixels in the cell.
      const i = (y * coarse + coarse / 2 - 1) * cell + (x + 0.5) * coarse - 1;
      const middle = (field: Float32Array) =>
        (field[i] + field[i + 1] + field[i + cell] + field[i + cell + 1]) / 4;
      far.set(
        [middle(sharp), middle(wide)],
        ((farCell - 1 - y) * farCell + x) * 2,
      );
    }
  return { near, size: [columns, rows], far };
}

/** The same from the pixels of a canvas, which cover a glyph by their alpha. */
export function glyphField(
  pixels: Uint8ClampedArray,
  ink: Parameters<typeof distanceField>[1],
) {
  const coverage = new Uint8Array(cell * cell);
  for (let i = 0; i < coverage.length; i++) coverage[i] = pixels[i * 4 + 3];
  return distanceField(coverage, ink);
}
