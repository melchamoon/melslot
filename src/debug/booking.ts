import { enterDaily, isDailyPlace } from "../daily-stage.ts";
import { stageLengths } from "../engine/boost.ts";
import type { GameState } from "../engine/types.ts";
import type { OutingArt } from "../outing.ts";
import { drawScenery, hasScenery } from "../scenery.ts";
import { locations } from "../story.ts";
import { isPreset, presetOf, type Tile, tileFor } from "./catalog.ts";
import { type Draft, staysInPlay } from "./draw-fields.ts";
import { enterZone } from "./draw.ts";
import type { DebugPreferences } from "./preferences.ts";
import { remember } from "./recent.ts";
import { needsSceneReset, resetForScene } from "./scenes.ts";
import { remembered } from "./selection.ts";
import { prepareStage, type StageId } from "./stages.ts";
import { inviteDetails, placeTalk } from "./talk-stage.ts";
import type { TalkRequest } from "./talk-view.ts";

export interface Visit {
  place: string;
  art?: OutingArt;
  scenery: string;
}
interface Desk {
  state: () => GameState;
  replaceState: (state: GameState) => void;
  // Dissolve into the new screen and save it. A jump always dissolves, even
  // between two screens that the game itself never puts side by side.
  changeScreen: (state: GameState, jump?: boolean) => void;
  preferences: DebugPreferences;
  stopAuto: () => void;
  leavePreview: () => void;
  // Save and draw the result, then hand the keys back to the cabinet.
  done: () => void;
}

function clearDraw(prefs: DebugPreferences) {
  prefs.force = "";
  delete prefs.details;
  delete prefs.fixedStory;
  delete prefs.talk;
}
function clearRunning(prefs: DebugPreferences) {
  delete prefs.inFlight;
  delete prefs.judge;
}

// A conversation one lever ahead, on a cabinet with nothing else running.
export function prepareTalk(
  own: GameState,
  prefs: DebugPreferences,
  { id, ending, route }: TalkRequest,
) {
  const state = structuredClone(resetForScene(own));
  placeTalk(state, id, own.daily);
  if (state.daily.place === own.daily.place && own.scenery)
    state.scenery = { ...own.scenery };
  clearDraw(prefs);
  const details = inviteDetails(id, route);
  if (details) {
    prefs.force = "boost";
    prefs.details = details;
  } else
    prefs.talk = {
      id,
      ...(ending ? { ending } : {}),
      ...(route ? { practice: true } : {}),
    };
  prefs.skipParkGate = true;
  return state;
}

// Every press takes effect at once. What it swept away can be put back until
// the next lever, however many tiles were tried in between.
export function setupBooking(desk: Desk) {
  const { preferences: prefs, state: current } = desk;
  let origin: string | undefined;
  // The save read at startup keeps the conditions but not the pressed tile.
  let reloaded = remembered("booking", () => ({ origin: origin ?? "" })).origin;
  let before:
    | {
        text: string;
        state: GameState;
        prefs: DebugPreferences;
        origin?: string;
      }
    | undefined;

  function keep(text: string) {
    before = before
      ? { ...before, text }
      : {
          text,
          state: structuredClone(current()),
          prefs: structuredClone(prefs),
          origin,
        };
  }
  return {
    get tile() {
      return tileFor(prefs, origin);
    },
    get undoText() {
      return before?.text;
    },
    take(tile: Tile, details: Draft | undefined = presetOf(tile)) {
      desk.leavePreview();
      const moves =
        !staysInPlay(tile.flag) ||
        (tile.flag === "omen" && current().mode !== "normal");
      if (moves) {
        desk.stopAuto();
        keep("遊技をリセットして予約しました");
        clearRunning(prefs);
        delete prefs.skipParkGate;
      }
      clearDraw(prefs);
      prefs.force = tile.flag;
      if (details) prefs.details = details;
      if (tile.scene?.fixed) prefs.fixedStory = true;
      origin = tile.key;
      if (moves) {
        const next = structuredClone(resetForScene(current()));
        if (enterZone(next, prefs)) {
          keep(`「${tile.label}」へ移動しました`);
          origin = undefined;
        }
        desk.changeScreen(next, true);
      }
      remember({
        draw: tile.key,
        ...(details && !isPreset(tile, details) ? { details } : {}),
      });
      desk.done();
    },
    takeTalk(request: TalkRequest) {
      desk.leavePreview();
      desk.stopAuto();
      const own = current();
      keep(
        needsSceneReset(own)
          ? "進行中の遊技をリセットして予約しました"
          : "台を0Gに戻して予約しました",
      );
      const state = prepareTalk(own, prefs, request);
      clearRunning(prefs);
      origin = undefined;
      const { id, ending, route } = request;
      remember({ talk: { id, ...(ending ? { ending } : {}), route } });
      desk.replaceState(state);
      desk.done();
    },
    // Straight to the blue sevens or the end of the LIVE JUDGE. The next lever
    // opens the stage.
    takeStage(id: StageId) {
      desk.leavePreview();
      desk.stopAuto();
      const state = prepareStage(current(), id);
      if (!state) return;
      const places = {
        sky: "STAR MINE の直前",
        climb: "DUAL DRIVE の直前",
        pay: "DUAL BONUS",
      };
      keep(places[id] + "へ移動しました");
      clearRunning(prefs);
      clearDraw(prefs);
      delete prefs.skipParkGate;
      origin = undefined;
      desk.changeScreen(state, true);
      desk.done();
    },
    move({ place, art, scenery }: Visit) {
      const studio = place === "training-room";
      if (!studio && !isDailyPlace(place)) return;
      desk.leavePreview();
      desk.stopAuto();
      const state = current();
      const reset = needsSceneReset(state);
      keep(
        `「${locations[place]}」へ移動しました` +
          (reset ? "（遊技をリセット）" : ""),
      );
      const next = reset ? resetForScene(state) : { ...state };
      delete next.reply;
      delete next.scene;
      if (studio) {
        next.boost = stageLengths[0];
        next.boostView = "stage";
      } else next.daily = enterDaily(place, art);
      // The record of this arrival, so the next lever does not draw again.
      next.scenery =
        scenery === "auto"
          ? drawScenery(place)
          : { place, alt: scenery === "alt" && hasScenery(place) };
      if (reset) {
        clearRunning(prefs);
        clearDraw(prefs);
        origin = undefined;
      }
      prefs.skipParkGate = true;
      desk.changeScreen(next);
      desk.done();
    },
    reset() {
      desk.leavePreview();
      desk.stopAuto();
      keep("通常時0Gに戻しました");
      clearRunning(prefs);
      clearDraw(prefs);
      delete prefs.skipParkGate;
      origin = undefined;
      desk.replaceState(resetForScene(current()));
      desk.done();
    },
    cancel() {
      clearDraw(prefs);
      origin = undefined;
    },
    undo() {
      if (!before) return;
      desk.leavePreview();
      desk.stopAuto();
      const { state, prefs: old } = before;
      // These are settings of the menu itself, not part of the lost game.
      state.setting = current().setting;
      const { autoSpeed, autoLimit, autoPause, skyLuck, climbLuck } = prefs;
      const settings = {
        autoSpeed,
        autoLimit,
        autoPause,
        skyLuck,
        climbLuck,
      };
      clearRunning(prefs);
      clearDraw(prefs);
      delete prefs.skipParkGate;
      Object.assign(prefs, old, settings);
      origin = before.origin;
      before = undefined;
      // Like a reload: the change of picture does not play again.
      if (state.spin) delete state.scene;
      desk.replaceState(state);
      desk.done();
    },
    // The lever makes the new game real. Another save brings its own.
    settle() {
      before = undefined;
    },
    forget() {
      before = undefined;
      origin = reloaded;
      reloaded = undefined;
    },
  };
}
export type Booking = ReturnType<typeof setupBooking>;
