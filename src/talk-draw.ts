import { boostPhase } from "./engine/boost.ts";
import type { GameState, Random, Role } from "./engine/types.ts";
import { rareRole } from "./engine/rules.ts";
import { suits } from "./talk-picture.ts";
import { smallTalk, talkPool } from "./talk-pool.ts";
import type { Talk, Tone } from "./talk-script.ts";
import { type TalkChoice, talkPools, talks, validChoice } from "./talks.ts";
import { keyRate } from "./training-room.ts";

// Presentation only. These draws use their own source, never the game's
// random stream, and their weights change no wager, stay or destination.
export interface TalkHistory {
  // Identifiers shown in play, oldest first.
  recent: string[];
  // The last game with a conversation.
  last: number;
}
const historyLimit = 48;
const groupMemory = 8;
// Keep this share of a script available however long the history grows.
const openShare = 0.3;
// An independent dial for the talks with their own picture.
const artWeight = 1;

// Small talk after this many silent games. See docs/after-school.md.
export const talkRates = {
  rest: 2,
  base: 0.5,
  long: 9,
  longRate: 0.75,
  limit: 14,
};

// The share of the ordinary replies in a live that become a longer call.
export const liveRate = 0.1;

// The visible role chooses the mood of an invitation. The result is not
// read, so an eager line can still end in a detour.
export const toneRates: Readonly<
  Partial<Record<Role, Readonly<Record<Tone, number>>>>
> = {
  cherry: { calm: 0.52, near: 0.37, hot: 0.11 },
  melon: { calm: 0.52, near: 0.37, hot: 0.11 },
  chance: { calm: 0.45, near: 0.4, hot: 0.15 },
  strong: { calm: 0.1, near: 0.35, hot: 0.55 },
};
function drawTone(role: Role, r: number): Tone {
  const rates = toneRates[role];
  if (!rates) return "calm";
  return r < rates.calm ? "calm" : r < rates.calm + rates.near ? "near" : "hot";
}

const display: Random = () =>
  crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

function weighted<T>(
  list: readonly T[],
  weight: (item: T) => number,
  r: number,
) {
  let rest = r * list.reduce((sum, item) => sum + weight(item), 0);
  for (const item of list) if ((rest -= weight(item)) < 0) return item;
  return list[list.length - 1];
}
// Forget the oldest talks first until enough of the script is available.
function fresh(pool: readonly Talk[], recent: readonly string[]) {
  const enough = Math.max(1, Math.ceil(pool.length * openShare));
  for (let from = 0; ; from++) {
    const ids = new Set(recent.slice(from));
    const groups = new Set(
      recent
        .slice(Math.max(from, recent.length - groupMemory))
        .map((id) => talks.get(id)?.group),
    );
    const open = pool.filter(
      ({ id, group }) => !ids.has(id) && !groups.has(group),
    );
    if (open.length >= enough || from >= recent.length) return open;
  }
}
export function pickTalk(
  pool: readonly Talk[],
  recent: readonly string[],
  rng: Random,
): TalkChoice {
  const talk = weighted(
    fresh(pool, recent),
    ({ weight, turns }) =>
      weight * (turns[0].some(({ art }) => art) ? artWeight : 1),
    rng(),
  );
  if (!talk.endings.length) return { id: talk.id };
  const ending = weighted(
    [{ id: "", weight: 1 }, ...talk.endings],
    (e) => e.weight,
    rng(),
  );
  return { id: talk.id, ...(ending.id ? { ending: ending.id } : {}) };
}

function speaks(s: GameState, rng: Random) {
  const { rest, base, long, longRate, limit } = talkRates;
  const quiet = s.talks ? s.games - s.talks.last - 1 : long;
  if (quiet < rest) return false;
  return quiet >= limit || rng() < (quiet >= long ? longRate : base);
}
// A forced debug spin shows its conversation without entering the history.
function remember(s: GameState, id?: string) {
  if (s.spin?.forced) return;
  const recent = s.talks?.recent ?? [];
  s.talks = {
    recent: id
      ? [...recent.filter((old) => old !== id), id].slice(-historyLimit)
      : recent,
    last: s.games,
  };
}

// The conversations of a scene that fit the picture on screen.
function script(s: GameState, pool: string) {
  return talkPools.get(pool)?.filter((talk) => suits(talk, s.daily)) ?? [];
}
function invite(s: GameState, rng: Random) {
  const { role } = s.spin!;
  if (!rareRole(role)) return pickTalk(script(s, "invite"), recent(s), rng).id;
  if (rng() < keyRate) return pickTalk(script(s, "key"), recent(s), rng).id;
  const tone = drawTone(role, rng());
  return pickTalk(
    script(s, "invite." + s.daily.place).filter((talk) => talk.tone === tone),
    recent(s),
    rng,
  ).id;
}
const recent = (s: GameState) => s.talks?.recent ?? [];

// Called once, after the accepted lever has drawn everything else and has
// settled which place is on screen. Painting only reads the choice.
export function chooseTalk(s: GameState, rng: Random = display) {
  const { spin } = s;
  if (!spin || spin.idle) return;
  delete spin.talk;
  delete spin.boostTalk;
  const phase = boostPhase(s);
  if (phase === "first") {
    spin.boostTalk = invite(s, rng);
    remember(s, spin.boostTalk);
    return;
  }
  if (phase === "second" || phase === "miss") {
    remember(s);
    return;
  }
  const pool = talkPool(s);
  const open = pool ? script(s, pool) : [];
  if (!pool || !open.length || (smallTalk(pool) && !speaks(s, rng))) return;
  // The short replies of a live keep their own words when this draw misses.
  if (pool === "live" && rng() >= liveRate) return;
  spin.talk = pickTalk(open, recent(s), rng);
  remember(s, spin.talk.id);
}

// Unknown titles from another version keep the wager and only lose their
// words. A choice must also belong to the restored screen.
export function restoreTalks(s: GameState, saved: GameState) {
  const { spin } = s;
  if (
    spin?.talk !== undefined &&
    (!validChoice(spin.talk) || talks.get(spin.talk.id)?.pool !== talkPool(s))
  )
    delete spin.talk;
  const history = saved.talks;
  if (
    !history ||
    typeof history !== "object" ||
    !Array.isArray(history.recent) ||
    !Number.isSafeInteger(history.last) ||
    history.last > s.games
  )
    return;
  s.talks = {
    recent: history.recent
      .filter((id) => typeof id === "string" && talks.has(id))
      .slice(-historyLimit),
    last: history.last,
  };
}
