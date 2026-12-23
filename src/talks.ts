import type { DailyPlace } from "./daily-stage.ts";
import { type Beat, type Talk, readTalks } from "./talk-script.ts";
import * as arcade from "./talks/arcade.ts";
import * as diner from "./talks/diner.ts";
import * as duo from "./talks/duo.ts";
import * as instruments from "./talks/instruments.ts";
import * as invites from "./talks/invites.ts";
import * as night from "./talks/night.ts";
import * as outing from "./talks/outing.ts";
import * as practice from "./talks/practice.ts";
import * as records from "./talks/records.ts";
import * as river from "./talks/river.ts";
import * as sessions from "./talks/sessions.ts";
import * as songs from "./talks/songs.ts";
import * as store from "./talks/store.ts";
import * as studio from "./talks/studio.ts";
import * as walk from "./talks/walk.ts";

const places = {
  night,
  arcade,
  duo,
  walk,
  diner,
  instruments,
  records,
  store,
  river,
  outing,
} as const satisfies Record<
  DailyPlace,
  Record<"daily" | "rare" | "call", string>
>;

// The identifiers are written to saves. Keep an identifier when its words
// are corrected, and never reuse one for a different conversation.
export const talks: ReadonlyMap<string, Talk> = new Map(
  [
    ...Object.entries(places).flatMap(([place, { daily, rare }]) => [
      ...readTalks("daily." + place, place + ".", daily),
      ...readTalks("invite." + place, place + ".rare.", rare),
    ]),
    ...readTalks("invite", "", invites.checkpoint),
    ...readTalks("key", "", invites.key),
    ...readTalks("studio", "studio.", studio.daily),
    ...readTalks("studio.rare", "studio.rare.", studio.rare),
    ...Object.entries(practice).flatMap(([part, script]) =>
      readTalks("practice." + part, "practice." + part + ".", script),
    ),
    ...Object.entries(songs).flatMap(([part, script]) =>
      readTalks("song." + part, "song." + part + ".", script),
    ),
    ...Object.entries(sessions).flatMap(([part, script]) =>
      readTalks(part, part + ".", script),
    ),
  ].map((talk) => [talk.id, talk] as const),
);
const pools = new Map<string, Talk[]>();
for (const talk of talks.values()) {
  const pool = pools.get(talk.pool);
  if (pool) pool.push(talk);
  else pools.set(talk.pool, [talk]);
}
export const talkPools: ReadonlyMap<string, readonly Talk[]> = pools;

// A saved choice. The words are always read back from the script.
export interface TalkChoice {
  id: string;
  ending?: string;
}
export function validChoice(value: unknown): value is TalkChoice {
  if (!value || typeof value !== "object" || !("id" in value)) return false;
  const talk = typeof value.id === "string" ? talks.get(value.id) : undefined;
  return (
    !!talk &&
    (!("ending" in value) ||
      value.ending === undefined ||
      talk.endings.some(({ id }) => id === value.ending))
  );
}

export function talkBeat(
  { id, ending }: TalkChoice,
  stops: number,
  turn = 0,
): Beat | undefined {
  const talk = talks.get(id);
  if (!talk) return undefined;
  const last = stops >= 3 && talk.endings.find((e) => e.id === ending);
  return last ? last.beat : talk.turns[turn]?.[stops];
}

// Ordinary talks seldom lead to practice. Each place has one call that either
// of the two can make after any subject there.
const calls: ReadonlyMap<string, string> = new Map([
  ...Object.entries(places).flatMap(([place, { call }]) =>
    ["daily.", "invite."].map((kind) => [kind + place, call] as const),
  ),
  ["studio", studio.call],
]);

// The third stop of a game that has just led to practice. The one who heard
// the second stop answers it, in the words of the talk itself if it has some.
// In the training room this is always the count-in over the raised sticks.
export function practiceBeat(id: string, turn = 0): Beat | undefined {
  const talk = talks.get(id);
  if (!talk) return undefined;
  const second = talk.turns[turn][2];
  const { speaker } = second.aside ?? second;
  const beat: Beat = talk.practice[turn] ?? {
    ...(second.art ? { art: second.art } : {}),
    speaker: speaker === "M" ? "N" : "M",
    mood: "joy",
    text: calls.get(talk.pool) ?? "ねえ、練習したくなってきた！",
  };
  return talk.pool.startsWith("studio") ? { ...beat, art: "count" } : beat;
}

// Every picture a chosen conversation can still show. Nothing else is fetched.
export function talkArt({ id, ending }: TalkChoice) {
  const talk = talks.get(id);
  const beats = talk ? [...talk.turns.flat(), ...talk.practice] : [];
  const last = talk?.endings.find((e) => e.id === ending);
  if (last) beats.push(last.beat);
  return [...new Set(beats.flatMap(({ art }) => art ?? []))];
}
