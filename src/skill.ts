import type { Track } from "./tracks.ts";
import type { Instrument } from "./engine/types.ts";
import { trackNames } from "./tracks.ts";
import { instruments, courses } from "./chart.ts";

// Two featured and nine regular songs. This small original library takes
// the two featured and the three highest regular scores per instrument.
// Levels, values and thresholds are integers in hundredths.
const featured = ["legend", "finale"];
const levels = {
  normal: [
    [145, 334, 603],
    [128, 288, 492],
  ],
  chance: [
    [192, 459, 787],
    [201, 411, 590],
  ],
  songDrum: [
    [249, 547, 877],
    [198, 397, 582],
  ],
  songGuitar: [
    [260, 569, 884],
    [286, 507, 787],
  ],
  songDuo: [
    [314, 681, 962],
    [343, 582, 853],
  ],
  cz: [
    [235, 519, 828],
    [217, 439, 611],
  ],
  rush: [
    [254, 573, 883],
    [281, 466, 692],
  ],
  bonus: [
    [279, 591, 915],
    [286, 482, 727],
  ],
  upper: [
    [330, 719, 988],
    [356, 596, 864],
  ],
  legend: [
    [259, 602, 897],
    [258, 464, 743],
  ],
  finale: [
    [192, 429, 758],
    [224, 432, 671],
  ],
};
export function level(track: Track, part: Instrument, course: number) {
  return levels[track][instruments.indexOf(part)][course];
}
export function valueFor(difficulty: number, score: number) {
  return score < 600000 ? 0 : Math.floor((difficulty * 20 * score) / 1000000);
}
const names: [number, string, string][] = [
  [0, "白", "white"],
  [5000, "黄", "yellow"],
  [11000, "緑", "green"],
  [19000, "青", "aqua"],
  [26000, "紫", "purple"],
  [35000, "赤", "red"],
  [43500, "銅", "bronze"],
  [51500, "銀", "silver"],
  [59000, "金", "gold"],
  [68000, "虹", "rainbow"],
];
export function color(value: number) {
  const index = names.findLastIndex(([point]) => value >= point);
  const [floor, name, tint] = names[index];
  const next = names[index + 1];
  return {
    floor,
    name: name + "ネーム",
    tint,
    next: next?.[0],
    target: next?.[1],
  };
}
export function skillBook(
  scores: Partial<Record<string, { score: number; full?: boolean }>>,
  part: Instrument,
) {
  const all = trackNames.map((id) => {
    const records = courses.map((_, course) => {
      const current = scores[[id, part, course].join("-")];
      const lv = level(id, part, course);
      const score = current?.score ?? 0;
      return {
        course,
        lv,
        score,
        value: valueFor(lv, score),
        full: !!current?.full,
      };
    });
    const best = records.sort(
      (a, b) => b.value - a.value || b.score - a.score,
    )[0];
    return { id, hot: featured.includes(id), ...best };
  });
  const sets = [true, false].map((hot) =>
    all
      .filter((r) => r.hot === hot)
      .sort((a, b) => b.value - a.value)
      .map((r, i) => ({ ...r, active: r.value > 0 && i < (hot ? 2 : 3) })),
  );
  const value = sets
    .flat()
    .filter((r) => r.active)
    .reduce((n, r) => n + r.value, 0);
  return { value, ...color(value), sets };
}
export const formatSkill = (n: number) => (n / 100).toFixed(2);
export type SkillBook = ReturnType<typeof skillBook>;
