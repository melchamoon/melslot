import type { GameState } from "../engine/types.ts";
import { asset } from "../files.ts";
import type { DebugPreferences } from "./preferences.ts";
import { segment, segments } from "./segments.ts";
import { isSkyLuck, skyLucks } from "./sky.ts";
import { filmTile, resetMark, tileGrid } from "./tiles.ts";

export function skyPane() {
  return (
    "<section><h3>SKY BONUS</h3>" +
    tileGrid(
      1,
      filmTile(
        'id="skyStart"',
        "青7揃いから STAR MINE へ",
        asset("posters/sky-mine.jpg"),
        resetMark,
      ),
    ) +
    '<div class="debug-options"><span>上乗せ</span>' +
    segments("skyLuck", "上乗せの結果", [
      ["", "抽選"],
      ...Object.entries(skyLucks),
    ]) +
    "</div><p>「大量」は大きな玉が出やすくなります。<br>「復活」「終了」は玉を込めたあとから始まります。</p></section>"
  );
}

export function setupSky(
  prefs: DebugPreferences,
  take: () => void,
  commit: () => void,
) {
  const luck = segment("skyLuck");
  const tile = document.querySelector<HTMLButtonElement>("#skyStart")!;
  tile.onclick = take;
  luck.group.onchange = () => {
    const { value } = luck;
    prefs.skyLuck = isSkyLuck(value) ? value : undefined;
    commit();
  };
  return ({ amount, amountResult, judge }: GameState) => {
    const { skyLuck = "" } = prefs;
    if (luck.value !== skyLuck) luck.value = skyLuck;
    const sevens = judge?.step === "seven" && judge.kind === "blue";
    const on = !!amount || !!amountResult || sevens;
    tile.setAttribute("aria-pressed", String(on));
  };
}
