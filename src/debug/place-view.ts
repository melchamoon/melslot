import {
  dailyLocations,
  type DailyPlace,
  isDailyPlace,
  outingFinish,
} from "../daily-stage.ts";
import { $ } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { gameZone } from "../engine/zone.ts";
import { pictures } from "../outing.ts";
import { sceneryRates } from "../scenery.ts";
import { locations, screenPlace } from "../story.ts";
import type { Visit } from "./booking.ts";
import { remembered } from "./selection.ts";
import { segment, segments } from "./segments.ts";
import { picture, resetMark, seamed, tileGrid } from "./tiles.ts";

const studio = "training-room";
const places = [...Object.keys(dailyLocations).filter(isDailyPlace), studio];
const view = (place: string) =>
  "assets/" + (isDailyPlace(place) ? pictures[place][0][2] : studio);
const nameOf = (place: string) =>
  isDailyPlace(place) ? locations[place] : locations[studio];

export function placePane() {
  const changing = Object.keys(sceneryRates).map(nameOf).join("・");
  return (
    "<section><h3>押した場所へすぐ移動</h3>" +
    tileGrid(
      3,
      places
        .map(
          (place) =>
            `<div class="tile" data-kind="photo">` +
            `<button type="button" class="tile-main" data-visit="${place}">` +
            `${picture(view(place))}<span>${seamed(nameOf(place))}</span>${resetMark}</button></div>`,
        )
        .join(""),
    ) +
    '</section><section><h3>移動したときの見え方</h3><div class="debug-options"><span>最初の絵</span>' +
    segments("outingArt", "最初の絵", [
      ["", "ランダム"],
      [0, "A"],
      [1, "B"],
      [2, "C"],
    ]) +
    "<span>背景</span>" +
    segments("scenery", "背景", [
      ["normal", "通常"],
      ["alt", "小さな変化"],
      ["auto", "抽選"],
    ]) +
    `</div><p>小さな変化は${changing}にあり、日常ではAの絵だけに出ます。</p></section>` +
    '<section><h3>いまの絵</h3><div class="debug-now"><p id="outingStatus"></p>' +
    '<button type="button" class="debug-key" id="turnOuting">次の静かなレバーで切替</button></div></section>'
  );
}

function status(s: GameState) {
  if (screenPlace(s) === studio) return nameOf(studio) + "にいます";
  const { outing, remaining, place } = s.daily;
  if (!outing) return "場所へ移動すると、絵の状態を表示します。";
  const labels = Object.fromEntries(
    pictures[place].map(([id, label]) => [id, label]),
  );
  const next = outing.next.length
    ? labels[outing.next[0]]
    : labels[outing.art] + "以外から抽選";
  const wait = outing.remaining
    ? `残り${outing.remaining}G`
    : remaining > outingFinish
      ? "切替待ち"
      : "場所を離れるまで維持";
  return `現在の絵：${labels[outing.art]}（${wait}）／次の絵：${next}／場所の残り：${remaining}G`;
}

export function setupPlaces(
  state: () => GameState,
  move: (visit: Visit) => void,
  commit: () => void,
) {
  const art = segment("outingArt");
  const scenery = segment("scenery");
  const last = remembered("place", () => ({
    art: art.value,
    scenery: scenery.value,
  }));
  if (last.art) art.value = last.art;
  if (last.scenery) scenery.value = last.scenery;
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-visit]");
  const chosen = (place: DailyPlace) =>
    art.value ? pictures[place][Number(art.value)]?.[0] : undefined;
  for (const button of buttons)
    button.onclick = () => {
      const place = button.dataset.visit ?? "";
      move({
        place,
        art: isDailyPlace(place) ? chosen(place) : undefined,
        scenery: scenery.value,
      });
    };
  // Bring the change forward to zero games. The ordinary lever still decides
  // whether the moment is quiet and whether enough of the stay is left.
  $("turnOuting").onclick = () => {
    const { daily } = state();
    if (!daily.outing) return;
    state().daily = { ...daily, outing: { ...daily.outing, remaining: 0 } };
    commit();
  };
  let here: string | undefined;
  return () => {
    const s = state();
    const text = status(s);
    if ($("outingStatus").textContent !== text)
      $("outingStatus").textContent = text;
    $("turnOuting").disabled =
      screenPlace(s) === studio || !s.daily.outing?.remaining;
    const now = gameZone(s) === "normal" ? screenPlace(s) : "";
    if (now === here) return;
    here = now;
    for (const button of buttons)
      if (button.dataset.visit === now)
        button.setAttribute("aria-current", "location");
      else button.removeAttribute("aria-current");
  };
}
