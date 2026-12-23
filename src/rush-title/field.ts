/** Pixels along each side of a glyph's cell, and pixels to 1em inside it. */
export const cell = 512;
export const em = 320;
/** From the middle of the cell to its side, in em. */
export const reach = cell / em / 2;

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
 * Turns the coverage of one glyph (top row first) into two distances from its
 * outline in em, negative inside: a sharp one that shapes the metal, and a
 * wide one that lights its sides. The bottom row comes first, as in WebGL.
 */
export function distanceField(coverage: Uint8Array) {
  let sharp = measure(trace(coverage)).map(
    (distance, i) => (coverage[i] > 127 ? -distance : distance) / em,
  );
  sharp = soften(soften(sharp, 1, cell), cell, 1);
  let wide = average(average(sharp, 1, cell), cell, 1);
  wide = average(average(wide, 1, cell), cell, 1);
  const out = new Float32Array(cell * cell * 2);
  for (let y = 0; y < cell; y++)
    for (let x = 0; x < cell; x++) {
      const to = ((cell - 1 - y) * cell + x) * 2;
      out[to] = sharp[y * cell + x];
      out[to + 1] = wide[y * cell + x];
    }
  return out;
}
