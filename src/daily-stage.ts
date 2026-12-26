import { boostCheckpointRates, boostPhase } from "./engine/boost.ts";
import { parkDisplay, parkGates } from "./engine/park.ts";
import { practiceCheckpointGame } from "./engine/practice.ts";
import { rareRole } from "./engine/rules.ts";
import type { GameState, Random } from "./engine/types.ts";
import {
  newOuting,
  nextOuting,
  type Outing,
  type OutingArt,
  restoreOuting,
} from "./outing.ts";

export const dailyLocations = {
  night: "放課後",
  arcade: "ゲームセンター",
  // Saves keep the original id of this slot.
  duo: "めるの部屋",
  walk: "帰り道",
  diner: "ファミレス",
  instruments: "楽器屋",
  records: "レコードショップ",
  store: "コンビニ前",
  river: "河川敷",
  outing: "休日のおでかけ",
} as const;
export type DailyPlace = keyof typeof dailyLocations;
export interface DailyStage {
  place: DailyPlace;
  remaining: number;
  pending: boolean;
  returnPending?: true;
  // Which picture of this place is on screen. Kept only during that stay.
  outing?: Outing;
}

const places = Object.keys(dailyLocations).filter(isDailyPlace);
const minimumDailyStay = 24;
// The last games of a stay keep their picture, so two changes never meet.
export const outingFinish = 5;
const scheduledGames = [
  ...parkGates,
  ...Object.keys(boostCheckpointRates).map(Number),
  practiceCheckpointGame,
];
export function isDailyPlace(value: unknown): value is DailyPlace {
  return typeof value === "string" && Object.hasOwn(dailyLocations, value);
}

export function dailyDuration(r: number) {
  return r < 0.1
    ? minimumDailyStay
    : r < 0.3
      ? 32
      : r < 0.7
        ? 40
        : r < 0.9
          ? 48
          : 56;
}

export function newDaily(
  previous?: DailyPlace,
  rng?: Random,
  destination?: DailyPlace,
): DailyStage {
  const choices = places.filter((place) => place !== previous);
  const [venue, duration] = rng
    ? [rng(), rng()]
    : Array.from(
        crypto.getRandomValues(new Uint32Array(2)),
        (n) => n / 2 ** 32,
      );
  return stayAt(
    destination && destination !== previous
      ? destination
      : choices[Math.floor(venue * choices.length)],
    dailyDuration(duration),
  );
}
function stayAt(
  place: DailyPlace,
  remaining: number,
  art?: OutingArt,
): DailyStage {
  return {
    place,
    remaining,
    pending: false,
    outing: newOuting(undefined, art, place),
  };
}
// A new stay at a chosen place, for the debug menu.
export function enterDaily(place: DailyPlace, art?: OutingArt) {
  return stayAt(
    place,
    dailyDuration(crypto.getRandomValues(new Uint32Array(2))[1] / 2 ** 32),
    art,
  );
}

export function validDaily(value: unknown): value is DailyStage {
  if (
    !value ||
    typeof value !== "object" ||
    !("place" in value) ||
    !("remaining" in value) ||
    !("pending" in value)
  )
    return false;
  const { place, remaining, pending } = value;
  return (
    isDailyPlace(place) &&
    typeof remaining === "number" &&
    Number.isInteger(remaining) &&
    remaining >= 0 &&
    remaining <= 56 &&
    pending === (remaining === 0) &&
    (!("returnPending" in value) || value.returnPending === true)
  );
}

// The picture is decoration. Repair it without touching the stay itself.
export function restoreDaily({ outing, ...daily }: DailyStage): DailyStage {
  return { ...daily, outing: restoreOuting(outing, daily.place) };
}

function dailyScene(s: GameState) {
  return (
    s.mode === "normal" &&
    !s.cue &&
    !s.pledge &&
    !s.spin?.verdict &&
    !parkDisplay(s) &&
    boostPhase(s) !== "stage"
  );
}

// The call-and-response before a high stage still uses the daily background.
export function dailyGame(s: GameState) {
  return !!s.spin && dailyScene(s) && !boostPhase(s);
}

function waitForDailyReturn(s: GameState) {
  if (!s.daily.returnPending) s.daily = { ...s.daily, returnPending: true };
}

// Also recognize an outgoing scene in saves made before the return flag existed.
export function prepareDaily(s: GameState) {
  const shown = s.scene;
  if (
    !dailyScene(s) ||
    s.resultNotice ||
    s.bonusNotice ||
    (shown && (shown.mode !== "normal" || shown.cue || shown.parkTurn))
  )
    waitForDailyReturn(s);
}

// Only public, fixed checkpoints can postpone a voluntary place change.
function nearScheduledGame(s: GameState) {
  const game = s.since + 1;
  return scheduledGames.some(
    (next) => next >= game && next - game < minimumDailyStay,
  );
}

// Called after the accepted lever has established which scene takes priority.
export function beginDaily(s: GameState, rng?: Random) {
  if (!dailyScene(s)) {
    waitForDailyReturn(s);
    return;
  }
  if (
    s.daily.returnPending ||
    (s.daily.pending && dailyGame(s) && !s.spin?.idle && !nearScheduledGame(s))
  ) {
    s.daily = newDaily(s.daily.place, rng, s.skills?.destination);
    if (s.skills) delete s.skills.destination;
  }
}

// Only a lever with nothing to say may change the picture of the outing.
export function outingLever(s: GameState) {
  const { spin, daily } = s;
  return (
    !!spin &&
    !spin.idle &&
    !spin.stopped.length &&
    !daily.pending &&
    daily.remaining > outingFinish &&
    dailyGame(s) &&
    !spin.talk &&
    !spin.nav &&
    !spin.event &&
    !spin.cue &&
    !rareRole(spin.role)
  );
}
// Called once per accepted lever, after the place and the conversation.
// A postponed change keeps its order and waits at zero.
export function turnOuting(s: GameState, rng?: Random) {
  const { outing } = s.daily;
  if (!outing || outing.remaining || !outingLever(s)) return;
  s.daily = { ...s.daily, outing: nextOuting(outing, rng, s.daily.place) };
}

export function completeDaily(s: GameState) {
  // An older save may have been restored partway through a special game.
  if (!dailyScene(s)) {
    waitForDailyReturn(s);
    return;
  }
  if (!dailyGame(s) || s.daily.pending || s.spin?.idle) return;
  const remaining = s.daily.remaining - 1;
  s.daily = { ...s.daily, remaining, pending: remaining === 0 };
  const { outing } = s.daily;
  if (outing?.remaining)
    s.daily.outing = { ...outing, remaining: outing.remaining - 1 };
}
