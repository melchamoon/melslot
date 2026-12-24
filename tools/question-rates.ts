import assert from "node:assert/strict";
import { borrow, initial, start, stop } from "../src/engine/game.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { inPractice } from "../src/engine/practice.ts";
import { questionKind, questionRate } from "../src/question-color.ts";
import { beforeSettlement } from "../src/scene-view.ts";

const games = Number(process.argv[2] ?? 3_000_000);
const seed = Number(process.argv[3] ?? 131071);
assert(Number.isSafeInteger(games) && games > 0);
assert(Number.isInteger(seed) && seed > 0 && seed <= 0x7fffffff);

const counts = new Map<
  NonNullable<ReturnType<typeof questionKind>>,
  {
    won: number;
    lost: number;
  }
>();

for (const setting of [1, 2, 3, 4, 5, 6] as const) {
  const s = initial();
  s.setting = setting;
  let draw = seed ^ (setting << 28) || 1;
  function random() {
    draw ^= draw << 13;
    draw ^= draw >>> 17;
    draw ^= draw << 5;
    return (draw >>> 0) / 2 ** 32;
  }

  for (let i = 0; i < games; i++) {
    openJudge(s);
    if (s.judge?.step === "ready") assert(decideJudge(s, random));
    borrow(s);
    assert(start(s, "", random));
    assert(s.spin);
    const order = s.spin.nav ?? [0, 1, 2];
    for (const reel of order.slice(0, 2)) assert(stop(s, reel));
    const before =
      s.mode === "cz" ||
      s.mode === "extra" ||
      (s.mode === "normal" && s.cue && !inPractice(s.cue))
        ? beforeSettlement(s)
        : undefined;
    assert(stop(s, order[2]));
    if (!before) continue;
    const kind = questionKind(s, before);
    if (!kind) continue;
    const entry = counts.get(kind) ?? { won: 0, lost: 0 };
    if (s.verdict?.won) entry.won++;
    else entry.lost++;
    counts.set(kind, entry);
  }
}

for (const [kind, { won, lost }] of counts) {
  const redWins = won * questionRate(kind, true);
  const redLosses = lost * questionRate(kind, false);
  console.log(
    JSON.stringify({
      kind,
      won,
      lost,
      suggestedMissRate: redWins / (3 * lost),
      expectation: redWins / (redWins + redLosses),
    }),
  );
}
