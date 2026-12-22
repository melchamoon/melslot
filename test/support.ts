import assert from "node:assert/strict";
import { borrow, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { sealRecord } from "../src/save-codec.ts";
import type {
  Flag,
  GameState,
  JudgeKind,
  Snapshot,
} from "../src/engine/types.ts";

export function snapshot(s: GameState): Snapshot {
  return { s, sound: true, levels: {} };
}

// Encode invalid records without weakening the production writer.
export function malformed(data: unknown) {
  return sealRecord(JSON.stringify(data), "transfer", true);
}

export function playGame(s: GameState, flag: Flag | "", roll: number) {
  assert(start(s, flag, () => roll));
  assert(s.spin);
  for (const i of s.spin.nav ?? [0, 1, 2]) assert(stop(s, i));
}

function play(s: GameState, flag: Flag, roll = 0.98) {
  borrow(s);
  playGame(s, flag, roll);
}

export function finishDriveJudge(s: GameState) {
  assert(s.judge?.drive);
  play(s, "miss");
  assert(decideJudge(s, () => assert.fail("DUAL DRIVE rerolled")));
}

// Production enters every seven through LIVE JUDGE. Outside a RUSH the
// debug JUDGE flag wins it; inside, a story keeps the RUSH phase and games.
// Then the card, one paid reveal and the deciding lever land the kind.
export function enterBonus(s: GameState, kind: JudgeKind) {
  if (s.mode === "rush") {
    // Inside the winning interval of a cherry at any lamp level.
    play(s, "cherry", 0.2);
    while (s.hold) play(s, "miss");
  } else play(s, "judge");
  assert.equal(s.verdict?.kind, "judge");
  play(s, "miss");
  play(s, "miss");
  assert.equal(s.judge?.step, "ready");
  assert(decideJudge(s, () => 0.99, kind));
  assert.equal(s.bonusType, kind);
  return s;
}

// Conversations draw from their own source, outside the game's stream.
// Fix those draws to compare conversations, and count how often they are made.
export function fixTalkDraw(roll: number) {
  const random = crypto.getRandomValues.bind(crypto);
  let draws = 0;
  crypto.getRandomValues = (values) => {
    if (!(values instanceof Uint32Array) || values.length !== 1)
      return random(values);
    draws++;
    values[0] = Math.floor(roll * 2 ** 32);
    return values;
  };
  return {
    draws: () => draws,
    restore: () => {
      crypto.getRandomValues = random;
    },
  };
}
