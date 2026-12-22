import type { Random } from "./engine/types.ts";

import type { DailyPlace } from "./daily-stage.ts";

// Each tuple is [save id, label, file stem, optional light centre]. IDs are unique across places,
// including the original three holiday ids used by older saves.
export const pictures = {
  night: [
    ["gate", "校門", "daily-school"],
    ["locker", "昇降口", "daily-night-locker", "86% 4%"],
    ["passage", "渡り廊下", "daily-night-passage", "27% 4%"],
  ],
  arcade: [
    ["aisle", "筐体の通路", "arcade"],
    ["prizes", "景品を選ぶ", "daily-arcade-prizes", "89% 12%"],
    ["rest", "ひと休み", "daily-arcade-rest", "10% 14%"],
  ],
  duo: [
    ["bed", "ベッドのそば", "daily-mel-room"],
    ["album", "アルバム", "daily-duo-album", "13% 6%"],
    ["room-window", "窓辺", "daily-duo-window", "4% 14%"],
  ],
  walk: [
    ["town", "住宅街", "daily-walk"],
    ["bridge", "歩道橋", "daily-walk-bridge", "93% 2%"],
    ["sunset", "夕焼けの坂", "daily-walk-sunset", "14% 15%"],
  ],
  diner: [
    ["seat", "窓際の席", "daily-diner"],
    ["menu", "メニュー選び", "daily-diner-menu", "82% 6%"],
    ["drinks", "ドリンクバー", "daily-diner-drinks", "14% 3%"],
  ],
  instruments: [
    ["wall", "ギターの壁", "daily-instruments"],
    ["sticks", "スティック選び", "daily-instruments-sticks", "79% 5%"],
    ["strings", "弦の棚", "daily-instruments-strings", "3% 12%"],
  ],
  records: [
    ["jackets", "ジャケット選び", "daily-records"],
    ["crate", "レコードの箱", "daily-records-crate", "21% 13%"],
    ["turntable", "ターンテーブル", "daily-records-turntable", "12% 6%"],
  ],
  store: [
    ["front", "店先", "daily-store"],
    ["awning", "軒下", "daily-store-awning", "6% 21%"],
    ["bikes", "自転車置き場", "daily-store-bikes", "80% 14%"],
  ],
  river: [
    ["grass", "草の斜面", "daily-river"],
    ["water", "水辺", "daily-river-water", "11% 5%"],
    ["path", "土手の道", "daily-river-path", "30% 3%"],
  ],
  outing: [
    ["street", "街歩き", "daily-outing"],
    ["window", "雑貨屋", "daily-outing-window"],
    ["bench", "公園でクレープ", "daily-outing-bench"],
  ],
} as const satisfies Record<DailyPlace, readonly [Picture, Picture, Picture]>;
type Picture = readonly [string, string, string, string?];
export type OutingArt = (typeof pictures)[DailyPlace][number][0];
export function ids(place: DailyPlace) {
  return pictures[place].map(([id]) => id);
}
export interface Outing {
  art: OutingArt;
  // Pictures this round has not shown yet, in order.
  next: OutingArt[];
  // Games before the next change. Zero waits for a quiet lever.
  remaining: number;
}

const shortest = 8;
const longest = 16;
export function isOutingArt(
  value: unknown,
  place: DailyPlace,
): value is OutingArt {
  return (
    typeof value === "string" && pictures[place].some(([id]) => id === value)
  );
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
  arts: OutingArt[],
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

export function newOuting(
  rng?: Random,
  art?: OutingArt,
  place: DailyPlace = "outing",
) {
  const arts = ids(place);
  return round(arts, art && isOutingArt(art, place) ? [art] : arts, rolls(rng));
}
export function nextOuting(
  { art, next }: Outing,
  rng?: Random,
  place: DailyPlace = "outing",
): Outing {
  const arts = ids(place);
  const draw = rolls(rng);
  if (!next.length)
    return round(
      arts,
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
export function restoreOuting(
  value: unknown,
  place: DailyPlace = "outing",
): Outing {
  if (value && typeof value === "object") {
    const { art, next, remaining }: Partial<Record<keyof Outing, unknown>> =
      value;
    if (
      isOutingArt(art, place) &&
      Array.isArray(next) &&
      next.every((id) => isOutingArt(id, place)) &&
      new Set([art, ...next]).size === next.length + 1 &&
      typeof remaining === "number" &&
      Number.isInteger(remaining) &&
      remaining >= 0 &&
      remaining <= longest
    )
      return { art, next, remaining };
  }
  const [art, ...next] = ids(place);
  return { art, next, remaining: 12 };
}
