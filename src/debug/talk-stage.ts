import { type DailyStage, enterDaily, isDailyPlace } from "../daily-stage.ts";
import { placeRush } from "../engine/entry.ts";
import { broke, start } from "../engine/game.ts";
import { prepareCZ } from "../engine/session-cz.ts";
import type { Flag, GameState, Random } from "../engine/types.ts";
import { suits, talkPicture } from "../talk-picture.ts";
import { talkPool } from "../talk-pool.ts";
import type { Talk } from "../talk-script.ts";
import { talks, validChoice } from "../talks.ts";
import type { Draft } from "./draw-fields.ts";
import { describe } from "./draw-plans.ts";
import {
  type PracticeDetails,
  practiceCue,
  practiceStart,
} from "./practice.ts";
import type { DebugPreferences } from "./preferences.ts";

const groups = [
  ["daily.night", "放課後"],
  ["daily.arcade", "ゲームセンター"],
  ["daily.duo", "めるの部屋"],
  ["daily.walk", "帰り道"],
  ["daily.diner", "ファミレス"],
  ["daily.instruments", "楽器屋"],
  ["daily.records", "レコードショップ"],
  ["daily.store", "コンビニ前"],
  ["daily.river", "河川敷"],
  ["daily.outing", "休日のおでかけ"],
  ["invite.night", "放課後・レア役"],
  ["invite.arcade", "ゲームセンター・レア役"],
  ["invite.duo", "めるの部屋・レア役"],
  ["invite.walk", "帰り道・レア役"],
  ["invite.diner", "ファミレス・レア役"],
  ["invite.instruments", "楽器屋・レア役"],
  ["invite.records", "レコードショップ・レア役"],
  ["invite.store", "コンビニ前・レア役"],
  ["invite.river", "河川敷・レア役"],
  ["invite.outing", "休日のおでかけ・レア役"],
  ["invite", "規定Gの誘い"],
  ["key", "借りた鍵"],
  ["studio", "秘密の特訓場"],
  ["studio.rare", "秘密の特訓場・レア役"],
  ["practice.", "練習"],
  ["song.", "楽曲チャレンジ"],
  ["session", "セッション"],
  ["unison", "超セッション"],
  ["breaks", "セッション・熱い役"],
  ["opening", "プロローグBONUS"],
  ["live", "ライブRUSH"],
] as const;
const inGroup = (group: string, pool: string) =>
  group.endsWith(".") ? pool.startsWith(group) : pool === group;
export const talkGroups = groups.map(([id, title]) => ({
  id,
  title,
  talks: [...talks.values()].filter(({ pool }) => inGroup(id, pool)),
}));

// Where the third stop leads. An invitation reaches the training room after two
// games or passes by it in a third, and either of the two can end in practice.
const invited = [
  ["", "特訓場へ"],
  ["miss", "見送り"],
  ["practice", "1G目で練習へ"],
  ["practice2", "2G目で練習へ"],
] as const;
export type TalkRoute = (typeof invited)[number][0];
export function talkRoutes({
  pool,
  turns,
}: Talk): readonly (readonly [TalkRoute, string])[] {
  if (turns.length === 3) return invited;
  const usual = ["", "通常のオチ"] as const;
  return /^(daily|studio)\b/.test(pool)
    ? [usual, ["practice", "練習へ"]]
    : [usual];
}
// The games of a talk on this route. A success leaves the third to the room.
export function routeTurns({ turns }: Talk, route: TalkRoute) {
  if (route === "practice2") return [1];
  if (turns.length < 3 || route === "practice") return [0];
  return route === "miss" ? [0, 1, 2] : [0, 1];
}

// Which practice game shows this script. A song starts from its own game.
function practiceGame(pool: string): PracticeDetails | undefined {
  const song = /^song\.(drum|guitar|duo)([123])$/.exec(pool);
  if (song) {
    const [, track, game] = song;
    return {
      track: track === "drum" || track === "guitar" ? track : "duo",
      songGame: game === "1" ? 1 : game === "2" ? 2 : 3,
      game: 8,
      prize: "cz",
    };
  }
  const game = {
    "practice.drumOpen": 2,
    "practice.drum": 4,
    "practice.lesson": 4,
    "practice.drumLast": 8,
    "practice.handoff": 10,
    "practice.guitar": 12,
    "practice.guitarLast": 16,
  }[pool];
  return game
    ? { game, songGame: 0, route: game > 8 ? "skip" : "short" }
    : undefined;
}

const roles: Partial<Record<string, Flag>> = {
  "studio.rare": "cherry",
  "practice.lesson": "cherry",
  session: "cherry",
  unison: "replay",
  breaks: "strong",
  opening: "cherry",
  live: "replay",
};

// A rehearsal at the same place keeps the stay and picture already on screen.
// Entering it anew here would drop a change that is waiting for a quiet game.
function sameOuting(stay: DailyStage, pool: string) {
  return (
    !stay.returnPending &&
    ["daily." + stay.place, "invite." + stay.place, "invite", "key"].includes(
      pool,
    )
  );
}

// Put a freshly reset cabinet one lever before a conversation.
export function placeTalk(s: GameState, id: string, previous = s.daily) {
  const talk = talks.get(id);
  if (!talk) return;
  const { pool } = talk;
  const place = pool.slice(pool.indexOf(".") + 1);
  if (sameOuting(previous, pool) && suits(talk, previous)) {
    // At a place boundary the next ordinary lever would leave immediately.
    // Give only the rehearsal a new stay and keep the queued picture.
    s.daily = previous.pending
      ? {
          ...enterDaily(previous.place),
          outing: structuredClone(previous.outing),
        }
      : structuredClone(previous);
  } else if (isDailyPlace(place))
    // Turn to a picture that the words were written for.
    s.daily = enterDaily(place, talkPicture(talk, place));
  else if (!suits(talk, s.daily)) s.daily = enterDaily("night");
  if (pool.startsWith("studio")) {
    s.boost = 10;
    s.boostView = "stage";
  }
  const practice = practiceGame(pool);
  if (practice) s.cue = practiceCue(practice);
  if (pool === "opening" || pool === "live") {
    s.mode = "rush";
    const { plan } = describe("at", {
      phase: pool === "live" ? "intro" : "opening",
    });
    if (plan?.zone === "at") placeRush(s, plan);
    s.verdict = null;
  }
}

// An invitation is an ordinary reservation of the high stage. Its details
// also decide where the conversation leads.
export function inviteDetails(id: string, route: TalkRoute): Draft | undefined {
  if (talks.get(id)?.turns.length !== 3) return undefined;
  return describe("boost", {
    boostPhase:
      route === "miss" ? "miss" : route === "practice2" ? "second" : "first",
    boostTalk: id,
    boostEnd: route.startsWith("practice") ? "practice" : "",
  }).data;
}

const tries = 200;
// Pull the ordinary lever, and redraw while another award takes the scene.
// The rejected draws never leave their copies.
export function startTalk(
  s: GameState,
  choice: NonNullable<DebugPreferences["talk"]>,
  rng: Random,
) {
  const talk = talks.get(choice.id);
  // The picture may have been changed by hand after the reservation.
  if (!talk || !validChoice(choice) || broke(s) || !suits(talk, s.daily))
    return false;
  const { pool } = talk;
  const practice =
    choice.practice && talkRoutes(talk).some(([route]) => route === "practice");
  for (let i = 0; i < tries; i++) {
    const next = structuredClone(s);
    if (pool === "session" || pool === "unison" || pool === "breaks")
      prepareCZ(next, {
        kind: pool === "unison" ? "high" : "cz",
        game: 2,
        result: "auto",
      });
    if (!start(next, roles[pool] ?? "miss", rng, undefined, true)) return false;
    if (!next.spin || talkPool(next) !== pool) continue;
    // A rare role in the training room often leads to practice by itself.
    if (practice) next.spin.cue ??= practiceStart();
    else if (!next.cue && next.spin.cue) continue;
    next.spin.talk = {
      id: choice.id,
      ...(choice.ending ? { ending: choice.ending } : {}),
    };
    // The ordinary draw may have been silent and changed the picture.
    if (next.daily.place === s.daily.place && s.daily.outing)
      next.daily = { ...next.daily, outing: s.daily.outing };
    Object.assign(s, next);
    return true;
  }
  return false;
}
