import type { Track } from "./tracks.ts";
import type { Instrument } from "./engine/types.ts";
import { beatLength, chart } from "./chart.ts";

export const scrollRates = [0.75, 1, 1.25, 1.5, 2] as const;

// Each drill starts with the same four count-in beats used in full play.
// Store only the visual settings. The next song starts as a scored run.
export function rehearsal(
  id: Track,
  part: Instrument,
  course: number,
  { section = -1, rate = 1, mirror = false } = {},
) {
  const start = section < 0 ? 0 : section * 4;
  const bars = section < 0 ? 16 : 4;
  const step = beatLength(id) / rate;
  const notes = chart(id, part, course)
    .filter((n) => n.tick >= start * 16 && n.tick < (start + bars) * 16)
    .map((n) => {
      const tick = n.tick - start * 16;
      return {
        ...n,
        tick,
        lane: mirror ? 2 - n.lane : n.lane,
        ms: (tick * step) / 4,
      };
    });
  return { start, bars, step, rate, notes, drill: bars < 16 || rate !== 1 };
}
export const drills =
  '<details id="drills"><summary>演奏オプション・区間練習</summary>' +
  '<label class="switch">左右ミラー<input type="checkbox" id="reverseLane"></label>' +
  '<label>ノーツの表示速度<select id="scrollRate">' +
  scrollRates
    .map((r) => `<option value="${r}">${r === 1 ? "標準" : r + " 倍"}</option>`)
    .join("") +
  "</select></label>" +
  '<label>練習区間<select id="practiceSection"><option value="-1">全16小節</option><option value="0">1〜4小節</option>' +
  '<option value="1">5〜8小節</option><option value="2">9〜12小節</option><option value="3">13〜16小節</option></select></label>' +
  '<label>曲の再生速度<select id="musicRate"><option value="1">標準</option><option value="0.8">0.8 倍</option><option value="0.6">0.6 倍</option></select></label>' +
  '<p class="hint">区間練習とスロー再生は記録対象外です。スロー再生では曲の音程も低くなります。ミラーとノーツの表示速度は記録に影響しません。</p></details>';
