import { $ } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { asset } from "../files.ts";
import type { DebugPreferences } from "./preferences.ts";
import { segment, segments } from "./segments.ts";
import {
  climbLucks,
  isClimbLuck,
  isSkyLuck,
  payLucks,
  payNote,
  skyLucks,
  type StageId,
} from "./stages.ts";
import { filmTile, resetMark, tileGrid } from "./tiles.ts";

const panes = {
  sky: {
    title: "SKY BONUS",
    tile: "青7揃いから STAR MINE へ",
    art: "posters/sky-mine.jpg",
    lucks: skyLucks,
    note: "「大量」は大きな玉が出やすくなります。<br>「復活」「終了」は玉を込めたあとから始まります。",
  },
  climb: {
    title: "DUAL DRIVE",
    tile: "LIVE JUDGE から DUAL DRIVE へ",
    art: "posters/sky-climb.jpg",
    lucks: climbLucks,
    note: "「月まで」は毎ゲーム1段ずつ昇ります。<br>「復活」「終了」は残り0Gの大気圏から始まります。",
  },
  pay: {
    title: "DUAL BONUS",
    tile: "DUAL DRIVE のあとの払い出しへ",
    art: "posters/stage-duo.jpg",
    lucks: payLucks,
    note: "枚数を選ぶと、払い出し中の毎ゲームでその枚数を上乗せします。",
  },
} as const;

function pane(id: StageId) {
  const { title, tile, art, lucks, note } = panes[id];
  return (
    `<section><h3>${title}</h3>` +
    tileGrid(1, filmTile(`id="${id}Start"`, tile, asset(art), resetMark)) +
    '<div class="debug-options"><span>上乗せ</span>' +
    segments(id + "Luck", title + " の上乗せの結果", [
      ["", "抽選"],
      ...Object.entries(lucks),
    ]) +
    `</div><p>${note}</p></section>`
  );
}
export const stagePanes = () => pane("sky") + pane("climb") + pane("pay");

export function setupStages(
  prefs: DebugPreferences,
  take: (id: StageId) => void,
  commit: () => void,
) {
  const lucks = {
    sky: segment("skyLuck"),
    climb: segment("climbLuck"),
    pay: segment("payLuck"),
  };
  const tile = (id: StageId) =>
    document.querySelector<HTMLButtonElement>(`#${id}Start`)!;
  const tiles = { sky: tile("sky"), climb: tile("climb"), pay: tile("pay") };
  tiles.sky.onclick = () => take("sky");
  tiles.climb.onclick = () => take("climb");
  tiles.pay.onclick = () => take("pay");
  // A choice made with the pointer leaves the keys to the cabinet.
  const settle = () => {
    commit();
    if (!document.activeElement?.matches(":focus-visible"))
      $("lowerPanel").focus({ preventScroll: true });
  };
  lucks.sky.group.onchange = () => {
    const { value } = lucks.sky;
    prefs.skyLuck = isSkyLuck(value) ? value : undefined;
    settle();
  };
  lucks.climb.group.onchange = () => {
    const { value } = lucks.climb;
    prefs.climbLuck = isClimbLuck(value) ? value : undefined;
    settle();
  };
  lucks.pay.group.onchange = () => {
    prefs.payNote = payNote(Number(lucks.pay.value));
    settle();
  };
  return ({ amount, amountResult, judge, legend, mode }: GameState) => {
    const { skyLuck = "", climbLuck = "", payNote: medals = "" } = prefs;
    if (lucks.sky.value !== skyLuck) lucks.sky.value = skyLuck;
    if (lucks.climb.value !== climbLuck) lucks.climb.value = climbLuck;
    if (lucks.pay.value !== String(medals)) lucks.pay.value = medals;
    const sevens = judge?.step === "seven" && judge.kind === "blue";
    const mine = !!amount || !!amountResult || sevens;
    tiles.sky.setAttribute("aria-pressed", String(mine));
    tiles.climb.setAttribute("aria-pressed", String(!!legend?.climb));
    const paying = mode === "bonus" && !!legend && !legend.climb;
    tiles.pay.setAttribute("aria-pressed", String(paying));
  };
}
