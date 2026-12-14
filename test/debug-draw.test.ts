import { test } from "node:test";
import assert from "node:assert/strict";
import { startDebug, finishDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { categories } from "../src/debug/draw-fields.ts";
import { initial, stop } from "../src/engine/game.ts";
import { flags } from "../src/engine/rules.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { level } from "../src/engine/rush.ts";
import { finalCut, storyLevel, validStory } from "../src/engine/hold-story.ts";
import type { DebugPreferences } from "../src/debug/preferences.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

function queued(force: Flag, input: Record<string, string> = {}) {
  const { plan, data } = describe(force, input);
  return debugPreferences({
    debug: { force, details: plan ? data : undefined },
  });
}
function restored(s: GameState, debug: DebugPreferences) {
  const saved = readTransfer(
    writeTransfer({ s, debug, sound: false, levels: {} }),
  );
  assert(saved.debug);
  return { s: saved.s, debug: saved.debug };
}
function complete(s: GameState, debug: DebugPreferences) {
  for (const i of [0, 1, 2])
    if (s.spin && !s.spin.stopped.includes(i)) assert(stop(s, i));
  finishDebug(s, debug);
}
function setup(flag: Flag, config: Record<string, string> = {}) {
  const s = initial();
  const prefs = queued(flag, config);
  assert(startDebug(s, prefs, () => 0.97));
  assert(stop(s, 2));
  const save = restored(s, prefs);
  complete(save.s, save.debug);
  return restored(save.s, save.debug).s;
}

await test("全フラグが一つの種類に属し、候補の変更だけで予約や抽選を確定しない", () => {
  const keys = Object.values(categories).flatMap(([, list]) => list);
  assert.deepEqual(keys.sort(), Object.keys(flags).sort());
  assert.deepEqual(categories.cherry[1], ["cherry", "middleCherry"]);
  for (const flag of keys) {
    const prefs = queued(flag);
    const s = initial();
    const { debug } = restored(s, prefs);
    assert.deepEqual(debug, prefs);
    assert(startDebug(s, debug, () => 0.97));
    assert.equal(debug.force, "");
    assert.equal(debug.details, undefined);
    assert.equal(s.forced, 1);
    const pause = restored(s, debug);
    complete(pause.s, pause.debug);
    assert.equal(pause.debug.inFlight, undefined);
    assert.equal(restored(pause.s, pause.debug).s.games, 1);
  }
});

await test("高確・練習・後半・3G楽曲は途中G、目盛り色と抽選結果を復元", () => {
  assert.equal(setup("boost", { boost: "17" }).boost, 17);
  const s = setup("retry16", {
    game: "14",
    hint: "3",
    prize: "high",
    track: "guitar",
    mark0: "1",
    mark1: "2",
    mark4: "3",
  });
  assert.equal(s.cue?.left, 3);
  assert.equal(s.cue?.prize, "high");
  assert.equal(s.cue?.course?.continued, "retry");
  assert.equal(s.cue?.course?.fixedTrack, "guitar");
  assert.equal(s.cue?.course?.nextHint, 3);
  assert.deepEqual(s.cue?.course?.marks, [1, 2, 0, 0, 3]);
  const song = setup("songDrum", { game: "16", songGame: "2", prize: "" });
  assert.equal(song.cue?.track, "drum");
  assert.equal(song.cue?.left, 2);
  assert.equal(song.cue?.prize, "");
  assert.equal(song.cue?.course?.target, 16);
  assert.equal(song.lastClip, "");
});
await test("詳細CZのレバーで指定G、成立役、ロック、担当を確定。通常突入の選択も可能", () => {
  const s = initial();
  const config = queued("high", {
    game: "6",
    result: "now",
    role: "cherry",
    lock: "3",
    color: "red",
    actor: "N",
  });
  assert(startDebug(s, config, () => 0.97));
  assert.equal(s.mode, "cz");
  assert(s.high);
  assert.equal(s.left, 3);
  assert.equal(s.spin?.event, "pass");
  assert.equal(s.spin?.role, "cherry");
  assert.equal(s.spin?.lock, 3);
  assert.equal(s.spin?.session?.first, "red");
  assert.equal(s.spin?.session?.actor, "N");
  assert.deepEqual(restored(s, config).s.spin, s.spin);
  complete(s, config);
  assert.equal(s.mode, "bonus");
  assert.equal(s.bonusType, "opening");
  assert.equal(s.left, 100);
  const regular = debugPreferences({ debug: { force: "high" } });
  const t = initial();
  assert(startDebug(t, regular));
  assert.equal(t.mode, "normal");
  complete(t, regular);
  assert.equal(t.mode, "cz");
  assert.equal(t.left, 8);
  assert(t.high);
  const upper = initial();
  assert(startDebug(upper, queued("extra", { result: "revive" }), () => 0.97));
  assert.equal(upper.left, 1);
  assert.equal(upper.spin?.session?.reveal, "revive");
});
await test("CZは当該Gの第3停止で移行。非当選・最終Gで失敗・復活を個別に選べる", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    const upper = kind === "extra";
    const length = upper ? 10 : 8;
    const progress = setup(kind, { game: "1", result: "miss" });
    assert.equal(progress.mode, upper ? "extra" : "cz");
    assert.equal(progress.left, length - 1);
    for (const lock of ["0", "1", "2", "3"]) {
      const win = setup(kind, { game: "2", result: "now", lock });
      assert.equal(win.mode, upper ? "rush" : "bonus");
      if (upper) assert(win.upper);
      else {
        assert.equal(win.bonusType, "opening");
        assert.equal(win.left, 100);
      }
    }
    const lose = setup(kind, { result: "fail", game: "2" });
    assert.equal(lose.mode, "normal");
  }
  const revival = setup("extra", { result: "revive" });
  assert.equal(revival.mode, "rush");
  assert(revival.upper);
});
await test("旧版の後告知・告知済みの予約は即当選に移し、選択肢には残さない", () => {
  for (const result of ["late", "passed"]) {
    const details = {
      result,
      game: "3",
      role: "bell",
      ...(result === "late" ? { lock: "1", actor: "M", color: "white" } : {}),
    };
    const prefs = debugPreferences({ debug: { force: "cz", details } });
    assert.equal(prefs.details?.result, "now");
    const s = initial();
    assert(startDebug(s, prefs, () => 0.98));
    assert.equal(s.left, 6);
    complete(s, prefs);
    assert.equal(s.bonusType, "opening");
  }
});
await test("残高不足や回転途中は予約を消費せず、次回予約と適用中のST詳細を別に復元", () => {
  const s = initial();
  const prefs = queued("top", {
    track: "guitar",
    phase: "st",
    left: "7",
    points: "990",
    skill3: "2",
    doubleNext: "on",
  });
  s.coins = 1;
  assert.equal(startDebug(s, prefs), false);
  assert.equal(prefs.force, "top");
  s.coins = 500;
  assert(startDebug(s, prefs, () => 0.97));
  assert(stop(s, 1));
  prefs.force = "boost";
  prefs.details = queued("boost", { boost: "25" }).details;
  assert.equal(startDebug(s, prefs), false);
  const saved = restored(s, prefs);
  complete(saved.s, saved.debug);
  assert.equal(saved.s.mode, "rush");
  assert.equal(saved.s.verdict, null);
  assert.equal(saved.s.phase, "st");
  assert.equal(saved.s.track, "guitar");
  assert.equal(saved.s.points, 990);
  assert(saved.s.doubleNext);
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => level(saved.s, i)),
    [1, 2, 2, 2],
  );
  assert.equal(saved.s.left, 7);
  assert.equal(saved.debug.force, "boost");
  assert(startDebug(saved.s, saved.debug));
  complete(saved.s, saved.debug);
  assert.equal(saved.s.boost, 25);
  assert.equal(saved.s.forced, 2);
  assert.equal(saved.debug.force, "");
  assert.equal(saved.debug.inFlight, undefined);
});
await test("ストーリーとボーナス残数、PUSH通常継続、特化途中からの開始に対応", () => {
  const hold = setup("hold", {
    rank: "top",
    hold: "judge",
    part: "2",
    story: "answer",
    holdTotal: "4",
    holdLeft: "1",
  });
  assert.equal(hold.upper, true);
  assert.equal(hold.phase, "main");
  assert.deepEqual(hold.hold, {
    prize: "",
    pending: true,
    right: { floor: "double" },
    left: 1,
    part: 2,
    story: "answer",
    total: 4,
  });
  const bonus = setup("blue", {
    fixed: "fixed",
    left: "91",
    phase: "st",
    resume: "4",
    accel: "2",
    accelLeft: "3",
  });
  assert.equal(bonus.left, 91);
  assert.equal(bonus.attack, null);
  assert.equal(bonus.accel, 2);
  assert.equal(bonus.accelLeft, 3);
  assert.equal(bonus.resume, 4);
  assert.equal(setup("blue").attack?.kind, "blue");
  assert.equal(setup("countdown").attack?.kind, "countdown");
  const legend = setup("legend", { left: "4" });
  assert.equal(legend.left, 4);
  assert.equal(legend.mode, "legend");
});
await test("改変された設定・形式違いの値は復元せず、設定が別の種類に混ざらない", () => {
  const valid = queued("boost", { boost: "7" });
  for (const details of [
    { boost: 7 },
    { boost: "0" },
    { boost: "33" },
    { boost: "<img>" },
    [],
    {},
  ]) {
    const prefs = debugPreferences({ debug: { ...valid, details } });
    assert.equal(prefs.details, undefined);
  }
  assert.equal(
    debugPreferences({
      debug: { force: "middleCherry", details: valid.details },
    }).details,
    undefined,
  );
  assert.equal(
    debugPreferences({
      debug: { inFlight: { flag: "__proto__", details: {} } },
    }).inFlight,
    undefined,
  );
});

await test("後半へ直接入る両経路で前半7色と白い区切りを保持し、後半・課題曲の目盛りと混在しない", () => {
  const colors = ["3", "1", "0", "2", "1", "2", "3"];
  const fields = Object.fromEntries(
    colors.map((value, i) => ["markFirst" + i, value]),
  );
  for (const route of ["skip", "retry"]) {
    for (const game of [9, 12, 16]) {
      const details = {
        ...fields,
        route,
        game: String(game),
        mark0: "1",
        mark6: "2",
      };
      const practice = setup("practice16", details).cue?.course;
      assert.deepEqual(practice?.previous, [3, 1, 0, 2, 1, 2, 3, 0]);
      assert.equal(practice?.continued, route);
      assert.deepEqual(
        practice?.marks,
        [1, 0, 0, 0, 0, 0, 2].slice(0, game - 9),
      );
    }
    const song = setup("songGuitar", {
      ...fields,
      route,
      game: "16",
      songGame: "2",
      mark0: "2",
      mark6: "1",
    }).cue;
    assert.equal(song?.left, 2);
    assert.deepEqual(song?.course?.previous, [3, 1, 0, 2, 1, 2, 3, 0]);
    assert.deepEqual(song?.course?.marks, [2, 0, 0, 0, 0, 0, 1, 0]);
    assert.equal(song?.course?.continued, route);
  }
  const early = setup("practice8", { ...fields, game: "6", mark0: "3" });
  assert.equal(early.cue?.course?.previous, undefined);
  assert.deepEqual(early.cue?.course?.marks, [3, 0, 0, 0, 0]);
});

await test("旧予約の前半は白で移行し、改変された色や欠けた前半は受理しない", () => {
  const prefs = queued("retry16", { game: "15", hint: "2", mark5: "3" });
  const original = prefs.details!;
  const legacy = Object.fromEntries(
    Object.entries(original).filter(([key]) => !key.startsWith("markFirst")),
  );
  const migrated = restored(initial(), { ...prefs, details: legacy });
  assert.deepEqual(migrated.debug.details, original);
  assert(startDebug(migrated.s, migrated.debug));
  complete(migrated.s, migrated.debug);
  const course = migrated.s.cue?.course;
  assert.deepEqual(course?.previous, [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(course?.marks[5], 3);
  assert.equal(course?.nextHint, 2);
  for (const value of ["9", "", undefined]) {
    const debug = { ...prefs, details: { ...original, markFirst4: value } };
    assert.equal(debugPreferences({ debug }).details, undefined);
  }
});

for (const [phase, left] of [
  ["intro", 20],
  ["main", 50],
  ["st", 10],
] as const) {
  await test(phase + "のSTは全演目、2〜5G、成功・失敗の予約を途中復元", () => {
    for (const story of ["count", "answer", "unison"]) {
      for (const total of [2, 3, 4, 5]) {
        for (const hold of ["", "judge"]) {
          const prefs = queued("hold", {
            phase,
            story,
            hold,
            holdTotal: String(total),
            holdLeft: String(total - 1),
          });
          const a = restored(initial(), prefs);
          assert(startDebug(a.s, a.debug, () => 0.9));
          const b = restored(a.s, a.debug);
          complete(b.s, b.debug);
          const c = restored(b.s, b.debug).s;
          assert.equal(c.phase, phase);
          assert.equal(c.left, left);
          assert.deepEqual(c.hold, {
            part: -1,
            story,
            total,
            left: total - 1,
            prize: "",
            pending: true,
            ...(hold === "judge" ? { right: { floor: "bonus" } } : {}),
          });
        }
      }
    }
  });
  await test(
    phase + "のSTは自動振り分けとV確定、予約中・適用中の旧2Gの指定を引き継ぐ",
    () => {
      const auto = setup("hold", { phase, hold: "judge", holdV: "on" });
      assert(auto.hold);
      assert.equal(auto.hold.story, "unison");
      assert.equal(auto.hold.guaranteed, true);
      assert.equal(auto.hold.left, auto.hold.total);
      assert.equal(auto.hold.total, 6);
      const weak = setup("hold", {
        phase,
        hold: "",
        story: "count",
        holdV: "on",
      });
      assert.equal(weak.hold?.story, "count");
      assert.equal(weak.hold?.guaranteed, undefined);
      for (const flag of ["hold", "at", "top"] as const) {
        if (phase === "intro" && flag === "top") continue;
        const prefs = queued(flag, {
          phase,
          hold: "judge",
          holdTotal: "2",
          holdLeft: "1",
        });
        assert(prefs.details);
        delete prefs.details.story;
        delete prefs.details.holdV;
        delete prefs.details.holdTotal;
        const old = restored(initial(), prefs);
        assert.equal(old.debug.details?.holdTotal, "2");
        assert.equal(old.debug.details?.holdLeft, "1");
        assert.equal(old.debug.details?.story, "auto");
        assert(startDebug(old.s, old.debug, () => 0.9));
        assert(old.debug.inFlight);
        old.debug.inFlight.details = prefs.details;
        const resumed = restored(old.s, old.debug);
        complete(resumed.s, resumed.debug);
        assert.equal(resumed.s.phase, phase);
        assert.equal(resumed.s.hold?.total, 2);
        assert.equal(resumed.s.hold?.left, 1);
        assert(resumed.s.hold?.right);
      }
    },
  );
}

await test("STの最終色から総G数を選び、各区間の最終レバーまで当落と色を変えない", () => {
  for (const phase of ["intro", "main", "st"]) {
    for (const peak of [1, 2, 3, 4, 5]) {
      for (const hold of ["judge", ""]) {
        if (!hold && peak === 5) continue;
        const s = setup("hold", {
          phase,
          hold,
          story: "answer",
          holdPeak: String(peak),
        });
        const total = peak + 1;
        assert.equal(s.hold?.peak, peak);
        assert.equal(s.hold?.total, total);
        assert.equal(s.hold?.story, "answer");
        assert.equal(s.hold?.guaranteed, undefined);
        assert(s.hold && validStory(s.hold));
        const debug = debugPreferences();
        for (let beat = 1; beat <= total; beat++) {
          assert(startDebug(s, debug, () => 0.98));
          assert.equal(storyLevel(s), beat === total ? peak : beat);
          complete(s, debug);
        }
        assert.equal(s.verdict?.won, !!hold);
      }
    }
  }
});

await test("虹は成功だけ、Vは強の虹だけ。色を過ぎる長さの予約は補正する", () => {
  for (const peak of [1, 2, 3, 4, 5]) {
    const { plan, fields } = describe("hold", {
      hold: "judge",
      holdPeak: String(peak),
      holdTotal: "5",
      holdLeft: "5",
    });
    assert(plan?.zone === "at" && plan.hold);
    const total = peak + 1;
    assert.equal(plan.hold.total, total);
    assert.equal(plan.hold.left, total);
    assert.deepEqual(
      fields.find((f) => f.id === "holdTotal")?.options?.map(([n]) => n),
      [total],
    );
  }
  const fail = describe("hold", { hold: "", holdPeak: "5", holdV: "on" });
  assert.equal(fail.data.holdPeak, "auto");
  assert.equal(fail.data.holdV, undefined);
  const win = setup("hold", {
    holdV: "on",
    holdPeak: "1",
    holdTotal: "3",
    holdLeft: "1",
  });
  assert.equal(win.hold?.guaranteed, true);
  assert.equal(win.hold?.peak, 5);
  assert.equal(win.hold?.story, "unison");
  assert.equal(win.hold?.left, 6);
  assert.equal(win.hold?.total, 6);
});

await test("旧予約の5Gは赤のまま。保存した失敗設定に虹や無効値が混ざれば適用しない", () => {
  for (const flag of ["hold", "at", "top"] as const) {
    const prefs = queued(flag, {
      phase: "main",
      hold: "",
      holdTotal: "5",
      holdLeft: "1",
    });
    assert(prefs.details);
    delete prefs.details.holdPeak;
    delete prefs.details.holdCut;
    const first = restored(initial(), prefs);
    assert.equal(first.debug.details?.holdPeak, "auto");
    assert.equal(first.debug.details?.holdCut, "auto");
    assert(startDebug(first.s, first.debug, () => 0.98));
    assert(first.debug.inFlight);
    delete first.debug.inFlight.details.holdPeak;
    delete first.debug.inFlight.details.holdCut;
    const resumed = restored(first.s, first.debug);
    complete(resumed.s, resumed.debug);
    assert.equal(resumed.s.hold?.left, 1);
    assert(startDebug(resumed.s, resumed.debug, () => 0.98));
    assert.equal(storyLevel(resumed.s), 4);
    for (const invalid of ["5", "0", "3", "999", ""]) {
      const details: Record<string, string> = {
        ...prefs.details,
        holdPeak: invalid,
      };
      const debug: DebugPreferences = {
        ...prefs,
        details,
        inFlight: { flag, details },
      };
      assert.equal(debugPreferences({ debug }).details, undefined);
      assert.equal(debugPreferences({ debug }).inFlight, undefined);
    }
  }
});

await test("最終Gは直前の色を維持し、虹の途中指定でも赤を経由する", () => {
  for (const flag of ["at", "top", "hold"] as const) {
    for (const hold of ["judge", ""]) {
      for (const holdPeak of ["auto", "4", "5"]) {
        if (!hold && holdPeak === "5") continue;
        const rainbow = holdPeak === "5";
        const s = setup(flag, {
          phase: "main",
          story: "count",
          hold,
          holdPeak,
          holdTotal: rainbow ? "6" : "5",
          holdLeft: rainbow ? "3" : "1",
        });
        const debug = debugPreferences();
        if (rainbow) {
          for (const stage of [4, 5]) {
            assert(startDebug(s, debug, () => 0.98));
            assert.equal(storyLevel(s), stage);
            complete(s, debug);
          }
        }
        assert.equal(storyLevel(s), rainbow ? 5 : 4);
        assert(startDebug(s, debug, () => 0.98));
        assert.equal(storyLevel(s), holdPeak === "5" ? 5 : 4);
        assert(stop(s, 1));
        const resumed = restored(s, debug);
        assert.equal(storyLevel(resumed.s), holdPeak === "5" ? 5 : 4);
        complete(resumed.s, resumed.debug);
        assert.equal(resumed.s.verdict?.won, !!hold);
      }
    }
  }
});

await test("最終カットインは当落やVに依存せず指定でき、途中復帰で変わらない", () => {
  for (const cut of ["none", "normal", "red"] as const) {
    for (const hold of ["", "judge"]) {
      for (const holdV of hold ? ["off", "on"] : ["off"]) {
        const s = setup("hold", {
          hold,
          holdV,
          holdPeak: "3",
          holdCut: cut,
          holdTotal: holdV === "on" ? "6" : "4",
          holdLeft: holdV === "on" ? "3" : "1",
        });
        assert.equal(s.hold?.cut, cut);
        const prefs = debugPreferences();
        while (s.hold && s.hold.left > 1) {
          assert(startDebug(s, prefs, () => 0.98));
          assert.equal(finalCut(s), "none");
          complete(s, prefs);
        }
        assert(startDebug(s, prefs, () => 0.98));
        assert.equal(finalCut(s), cut);
        assert.equal(storyLevel(s), holdV === "on" ? 5 : 3);
        assert(stop(s, 2));
        const resumed = restored(s, prefs);
        assert.equal(finalCut(resumed.s), cut);
        complete(resumed.s, resumed.debug);
        assert.equal(resumed.s.verdict?.won, !!hold);
      }
    }
  }
  const prefs = queued("hold");
  assert(prefs.details);
  prefs.details.holdCut = "invalid";
  assert.equal(debugPreferences({ debug: prefs }).details, undefined);
});

await test("ST途中からの予約は飛ばした突入の動画と告知を残さず、プロローグからは当選画面を出す", () => {
  for (const phase of ["intro", "main", "st"]) {
    const s = setup("at", { phase, hold: "none" });
    assert.equal(s.mode, "rush");
    assert.equal(s.verdict, null);
    assert.equal(s.lastClip, "");
    assert.equal(s.message, "");
  }
  const opening = setup("at", { phase: "opening" });
  assert.equal(opening.bonusType, "opening");
  assert(opening.verdict?.won);
  assert.equal(opening.verdict.clip, "live");
  assert.equal(opening.lastClip, "live");
});
