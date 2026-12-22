import type { Random } from "./engine/types.ts";

// Keep the original window and bench IDs in saves even as the pictures change.
// No wager, destination or conversation reads which of them is on screen.
export const outingArts = {
  street: "街歩き",
  window: "雑貨屋",
  bench: "公園でクレープ",
} as const;
export type OutingArt = keyof typeof outingArts;
export interface Outing {
  art: OutingArt;
  // Pictures this round has not shown yet, in order.
  next: OutingArt[];
  // Games before the next change. Zero waits for a quiet lever.
  remaining: number;
}

const arts = Object.keys(outingArts).filter(isOutingArt);
const shortest = 8;
const longest = 16;
export function isOutingArt(value: unknown): value is OutingArt {
  return typeof value === "string" && Object.hasOwn(outingArts, value);
}

// A presentation draw of its own. Neither the game's stream nor the draws
// of the conversations move when a picture changes.
function rolls(rng?: Random) {
  return rng
    ? [rng(), rng(), rng()]
    : Array.from(
        crypto.getRandomValues(new Uint32Array(3)),
        (n) => n / 2 ** 32,
      );
}
function round(
  choices: readonly OutingArt[],
  [first, order, length]: number[],
): Outing {
  const art = choices[Math.floor(first * choices.length)];
  const next = arts.filter((other) => other !== art);
  if (order >= 0.5) next.reverse();
  return { art, next, remaining: outingLength(length) };
}
export function outingLength(r: number) {
  return shortest + Math.floor(r * (longest - shortest + 1));
}

export function newOuting(rng?: Random, art?: OutingArt) {
  return round(art ? [art] : arts, rolls(rng));
}
export function nextOuting({ art, next }: Outing, rng?: Random): Outing {
  const draw = rolls(rng);
  if (!next.length)
    return round(
      arts.filter((other) => other !== art),
      draw,
    );
  return {
    art: next[0],
    next: next.slice(1),
    remaining: outingLength(draw[2]),
  };
}

// An older or damaged save restarts on the original picture. Its place,
// stay and wager are none of this record's business.
export function restoreOuting(value: unknown): Outing {
  if (value && typeof value === "object") {
    const { art, next, remaining }: Partial<Record<keyof Outing, unknown>> =
      value;
    if (
      isOutingArt(art) &&
      Array.isArray(next) &&
      next.every(isOutingArt) &&
      new Set([art, ...next]).size === next.length + 1 &&
      typeof remaining === "number" &&
      Number.isInteger(remaining) &&
      remaining >= 0 &&
      remaining <= longest
    )
      return { art, next, remaining };
  }
  return { art: "street", next: ["window", "bench"], remaining: 12 };
}
