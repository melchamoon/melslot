import { enterDaily, isDailyPlace } from "../daily-stage.ts";
import { byPlace } from "../engine/parody.ts";
import { lengths } from "../engine/parody-lengths.ts";
import { titles } from "../parody/titles.ts";
import { borrow, broke, start, stop } from "../engine/game.ts";
import type { GameState, Flag } from "../engine/types.ts";
import { resetForScene } from "./scenes.ts";
import { prepareStage } from "./stages.ts";

export const choices = {
  ...titles,
  shop: titles.shop + "（ポイント）",
  mai: titles.shop + "（枚数）",
};
function isChoice(key: string): key is keyof typeof choices {
  return Object.hasOwn(choices, key);
}
export function prepareParody(own: GameState, key: string) {
  if (!isChoice(key)) return undefined;
  const id = key;
  const state = structuredClone(resetForScene(own));
  state.setting = 1;
  function play(flag: Flag) {
    if (broke(state)) borrow(state);
    if (!start(state, flag, () => 0.98)) throw Error("preview unavailable");
    for (const reel of state.spin?.nav ?? [0, 1, 2]) stop(state, reel);
  }
  const place = Object.entries(byPlace).find(([, value]) => value === id)?.[0];
  if (isDailyPlace(place)) state.daily = enterDaily(place);
  else if (id === "sniper") {
    state.since = 101;
    state.park = {
      gate: 101,
      total: 16,
      left: 15,
      cue: null,
      tone: "normal",
      line: 0,
      gap: 0,
    };
  } else if (id === "sentai") {
    state.boost = 16;
    state.boostView = "stage";
  } else if (id === "finale") play("practice8");
  else if (id === "mai") {
    const payout = prepareStage(state, "pay", () => 0.98);
    if (!payout) return undefined;
    Object.assign(state, payout);
  } else {
    play("at");
    play("miss");
    if (id === "shinken") while (state.mode === "bonus") play("bell");
  }
  const games = lengths[id === "mai" ? "shop" : id];
  return { state, title: choices[id], games };
}
