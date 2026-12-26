import { offerShrine } from "../src/engine/shrine.ts";
import { activeCeiling } from "../src/engine/ceiling.ts";
import { isSetting, settings } from "../src/engine/settings.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { alignsReels } from "../src/engine/verdict.ts";
import { initial, start, stop, borrow } from "../src/engine/game.ts";
import assert from "node:assert/strict";
const games = Number(process.argv[2] || 1_000_000);
const sample = process.argv[3] ? [Number(process.argv[3])] : settings;
const salt = Number(process.argv[4] || 1234567);
assert(Number.isSafeInteger(games) && games > 0, "ゲーム数は正の整数です");
assert(
  Number.isSafeInteger(salt) && salt >= 1 && salt <= 0x7fffffff,
  "シードは1〜2147483647です",
);
for (const setting of sample) {
  assert(isSetting(setting), "設定は0〜7です");
  const s = initial();
  s.setting = setting;
  let seed = salt ^ (setting << 28) || 1;
  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }
  let sets = 0,
    notes = 0,
    length = 0;
  let slope = 0,
    ceilings = 0,
    direct = 0,
    rematch = 0,
    reverse = 0,
    boosted = 0;
  let normal = 0,
    cost = 0,
    bonus = 0,
    gain = 0,
    first = 0,
    intros = 0,
    blue = 0,
    targets = 0,
    stages = 0,
    mainHits = 0,
    hold = 0;
  const cz = { regular: [0, 0], high: [0, 0], extra: [0, 0] };
  const judge = {
    normal: { bonus: 0, double: 0, blue: 0 },
    upper: { bonus: 0, double: 0, blue: 0 },
  };
  const sections = () => ({
    main: { games: 0, wins: 0 },
    encore: { games: 0, wins: 0, losses: 0 },
  });
  const rushSections = { normal: sections(), upper: sections() };
  for (let i = 0; i < games; i++) {
    if (offerShrine(s) && s.shrine) s.shrine.step = "blessed";
    openJudge(s);
    if (s.judge?.step === "ready") {
      const counts = s.upper ? judge.upper : judge.normal;
      assert(decideJudge(s, random));
      if (s.judge?.kind) counts[s.judge.kind]++;
    }
    borrow(s);
    const { coins, high } = s;
    if (s.mode === "rush" && s.hold) hold++;
    const revealing = !!s.judge;
    const challenging = !!s.hold || !!s.rematch;
    assert(start(s, "", random));
    assert(s.spin, "spin did not start");
    const { mode, phase, upper } = s;
    const { nav, verdict } = s.spin;
    if (mode === "legend") length++;
    if ((mode === "normal" || mode === "cz") && s.spin.common) slope++;
    if (s.boost > 0) boosted++;
    // A middle cherry reaches its award by the same path, without an omen.
    const omen = mode === "normal" && !!s.pledge?.omen && !!s.spin.event;
    if ((omen || mode === "cz") && s.since + 1 >= activeCeiling(s)) ceilings++;
    else if (omen) direct++;
    const returning = s.returning;
    for (const index of nav || [0, 1, 2]) stop(s, index);
    if (mode === "normal" || mode === "cz") {
      normal++;
      if (alignsReels(s.verdict)) reverse++;
      if (returning && s.upper) rematch++;
      cost += coins - s.coins;
    }
    if ((mode === "cz" || mode === "extra") && s.mode !== mode) {
      const pass = cz[mode === "extra" ? "extra" : high ? "high" : "regular"];
      pass[1]++;
      if (s.mode === "bonus" || s.mode === "rush" || s.mode === "legend")
        pass[0]++;
    }
    if (mode === "legend" && s.mode === "bonus" && s.legend) {
      sets++;
      notes += s.left;
    }
    if (mode === "bonus" || mode === "finale") {
      bonus++;
      gain += s.coins - coins;
    }
    if (mode === "rush" && !revealing && verdict?.kind !== "upper") {
      const won = s.judge?.step === "win";
      const section = rushSections[upper ? "upper" : "normal"];
      if (phase === "main" || phase === "st") {
        const counts = phase === "main" ? section.main : section.encore;
        if (!challenging) counts.games++;
        if (won) counts.wins++;
        if (phase === "st" && !won && (s.mode !== "rush" || s.phase !== phase))
          section.encore.losses++;
      }
      if (phase === "intro" && (won || s.mode !== "rush")) {
        intros++;
        if (won) first++;
      } else if (phase !== "intro") {
        if (!challenging) stages++;
        if (won) mainHits++;
      }
    }
    if (s.amountResult?.kind === "blue") {
      blue++;
      targets += s.left;
    }
  }
  assert.equal(s.coins, 500 + s.loan + s.totalOut - s.totalIn);
  assert.equal(s.games, games);
  const recorded = s.meters[setting];
  assert.equal(recorded.spent, s.totalIn);
  assert.equal(recorded.paid, s.totalOut);
  assert.equal(recorded.games, games);
  assert.equal(recorded.normal, normal);
  assert.equal(recorded.hits, s.hits);
  assert.equal(recorded.at, s.at);
  assert.equal(recorded.cz, s.cz);
  assert.equal(recorded.common, slope);
  assert.equal(recorded.bonusGames, bonus);
  assert.equal(recorded.bonusPaid - recorded.bonusSpent, gain);
  const fmt = (n: number) => (Number.isFinite(n) ? +n.toFixed(3) : null);
  const success = ([wins, entries]: number[]) => fmt((100 * wins) / entries);
  console.log(
    JSON.stringify({
      setting,
      games,
      seed: salt,
      normal,
      cz: fmt(normal / s.cz),
      at: fmt(normal / s.at),
      base: fmt((50 * normal) / cost),
      high: fmt(normal / cz.high[1]),
      common: fmt(normal / slope),
      direct: fmt(normal / direct),
      ceiling: fmt((100 * ceilings) / s.at),
      rematch: fmt((100 * rematch) / s.at),
      reverse: fmt(normal / reverse),
      boost: fmt((100 * boosted) / normal),
      czPass: success(cz.regular),
      highPass: success(cz.high),
      extraPass: success(cz.extra),
      first: fmt((100 * first) / intros),
      rush: fmt(stages / mainHits),
      judge,
      rushSections,
      hold,
      blue: fmt(targets / blue),
      gain: fmt(gain / bonus),
      rtp: fmt(100 * (1 + (s.totalOut - s.totalIn) / (games * 3))),
      top: s.top,
      endings: s.finales,
      legends: s.legends,
      legendAverage: fmt(notes / sets),
      length: fmt(length / sets),
    }),
  );
}
