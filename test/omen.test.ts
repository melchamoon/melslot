import assert from "node:assert/strict";
import test from "node:test";
import { maxStageGames } from "../src/engine/boost.ts";
import { activeCeiling, ceilings } from "../src/engine/ceiling.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import {
  drawOmen,
  omens,
  pledgeTurn,
  shownOmen,
  type Omen,
} from "../src/engine/pledge.ts";
import type { Flag, GameState, Random } from "../src/engine/types.ts";
import { omenLinks, omenVow } from "../src/omen-lines.ts";
import { comingArt, playLine } from "../src/play-lines.ts";
import { questionCut } from "../src/question-cut.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { nextSceneCut, sceneStage } from "../src/scene-stage.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { sceneMusic } from "../src/zone-music.ts";
import { dice, malformed, snapshot } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const drawn = () => 0.98;
const every = omens.flat();

function lever(s: GameState, flag: Flag | "" = "miss", rng: Random = drawn) {
  assert(start(s, flag, rng));
  delete s.scene;
  delete s.reply;
}
// The cabinet keeps the outgoing screen at the third stop.
function press(s: GameState, reel: number) {
  const before = s.spin?.stopped.length === 2 ? beforeSettlement(s) : undefined;
  assert(stop(s, reel));
  if (before) holdScene(s, before);
}
function game(s: GameState, flag: Flag | "" = "miss", rng: Random = drawn) {
  lever(s, flag, rng);
  for (const reel of s.spin!.nav ?? [0, 1, 2]) press(s, reel);
}
const on = (state: Partial<GameState>): GameState => ({
  ...initial(),
  ...state,
});
// The game that decided it has settled, and the first lever is next.
function waiting(omen: Omen, s = initial()) {
  s.pledge = { left: 3, award: "at", omen };
  return s;
}
const screen = (s: GameState) => {
  const view = displayedScene(s);
  return [sceneStage(view), playLine(view), omenLinks(s), questionCut(s.scene)];
};

await test("6案を同じ確率で選び、しりとりの言葉も3組から同じ確率で選ぶ", () => {
  const count = new Map<Omen, number>();
  const draws = 1800;
  for (let i = 0; i < draws; i++) {
    const omen = drawOmen(() => (i + 0.5) / draws);
    count.set(omen, (count.get(omen) ?? 0) + 1);
  }
  assert.equal(omens.length, 6);
  for (const words of omens)
    for (const omen of words)
      assert.equal(count.get(omen), draws / omens.length / words.length);
});

await test("直撃はレア役のゲームでだけ決まり、そのゲームは普段と同じに見える", () => {
  const found = new Set<Omen>();
  const rng = dice(20);
  for (let n = 0; found.size < 3; n++) {
    assert(n < 20000);
    const s = on({ setting: 6, since: 60 });
    lever(s, n % 9 ? "chance" : "common", rng);
    if (!s.spin!.omen) continue;
    assert.notEqual(n % 9, 0);
    found.add(s.spin!.omen);
    assert.equal(s.spin!.pledge, "at");
    // Take the omen away and the same game must look the same.
    const plain = structuredClone(s);
    delete plain.spin!.omen;
    delete plain.spin!.pledge;
    for (const reel of [0, 1, 2]) {
      assert.equal(shownOmen(displayedScene(s)), undefined);
      assert.deepEqual(screen(s), screen(plain));
      press(s, reel);
      press(plain, reel);
      const held = reload(s);
      assert.deepEqual(held.pledge, s.pledge);
      assert.deepEqual(held.spin, s.spin);
      assert.deepEqual(screen(held), screen(plain));
    }
    assert.deepEqual(screen(s), screen(plain));
    assert.equal(s.pledge?.left, 3);
    assert.equal(pledgeTurn(s), 0);
  }
});

await test("天井は当たるゲーム数を変えず、その2ゲーム前のレバーから前兆に入る", () => {
  for (const state of [
    ...ceilings.map((ceiling) => ({ setting: 1 as const, ceiling })),
    { setting: 7 as const },
  ]) {
    const s = on(state);
    const limit = activeCeiling(s);
    s.since = limit - 5;
    for (const begun of [false, true]) {
      game(s);
      assert.equal(!!s.pledge?.omen, begun);
    }
    for (const turn of [1, 2, 3]) {
      assert.equal(s.verdict, null);
      lever(s);
      assert.equal(s.since + 1, limit - 3 + turn);
      assert.equal(pledgeTurn(s), turn);
      for (const reel of [0, 1, 2]) press(s, reel);
    }
    assert.equal(s.verdict?.kind, "opening");
    assert.equal(s.at, 1);
  }
  const closed = on({ setting: 0 });
  closed.since = activeCeiling(closed) - 4;
  for (let n = 0; n < 4; n++) game(closed);
  assert.equal(closed.verdict?.kind, "legend");
});

await test("セッションから戻ったときに天井の直前を過ぎていたら、次のゲームで決めて3ゲーム後に当てる", () => {
  for (const since of [847, 849, 853]) {
    const s = on({ since });
    game(s);
    assert(s.pledge?.omen);
    for (let n = 0; n < 3; n++) {
      assert.equal(s.at, 0);
      game(s);
    }
    assert.equal(s.at, 1);
  }
});

await test("どの案も3ゲーム続いて言い切り、停止ごとに復元しても同じ画面に戻る", () => {
  for (const omen of every) {
    let s = waiting(omen);
    const spoken: string[] = [];
    for (const turn of [1, 2, 3]) {
      lever(s);
      for (const reel of [1, 2, 0]) {
        assert.equal(pledgeTurn(s), turn);
        assert.equal(shownOmen(s), omen);
        assert.equal(s.verdict, null);
        const { text, art } = playLine(displayedScene(s));
        if (spoken.at(-1) !== text) spoken.push(text);
        if (art) assert(comingArt(s).includes(art));
        press(s, reel);
        const before = screen(s);
        s = reload(s);
        assert.deepEqual(screen(s), before);
      }
    }
    // A line from the lever and an answer at the second stop, every game.
    assert.equal(spoken.length, 6);
    assert.equal(s.pledge, undefined);
    assert.equal(s.at, 1);
    assert.deepEqual(questionCut(s.scene), {
      motif: "vow",
      line: omenVow(omen),
    });
    // Certain from the start, so the last words never ask.
    assert.doesNotMatch(omenVow(omen), /[？?…]/);
    lever(s);
    assert.equal(shownOmen(s), undefined);
  }
});

await test("しりとりは前の言葉の最後の音から始まり、最後は「ら」で終わる", () => {
  for (const omen of omens[4]) {
    const s = waiting(omen);
    const shown: string[][] = [];
    for (let turn = 1; turn <= 3; turn++) {
      lever(s);
      for (const reel of [0, 1, 2]) {
        shown.push([...omenLinks(s)]);
        press(s, reel);
      }
    }
    assert.deepEqual(
      shown.map((words) => words.length),
      [1, 1, 2, 3, 3, 4, 4, 4, 4],
    );
    const words = shown.at(-1)!;
    for (const [i, word] of words.entries())
      if (i) assert.equal(word[0], words[i - 1].at(-1));
    assert.equal(words.at(-1)!.at(-1), "ら");
    assert.deepEqual(omenLinks(s), []);
  }
  assert.deepEqual(omenLinks(initial()), []);
});

await test("どのステージからでも、場所と曲を変えずに前兆へ入る", () => {
  const park = initial();
  game(park, "park");
  const practice = initial();
  const song = initial();
  // Both open on the lever after the one that decides them.
  for (const flag of ["practice8", "miss"] as const) game(practice, flag);
  for (const flag of ["songDuo", "miss"] as const) game(song, flag);
  const room = on({ boost: maxStageGames, boostView: "stage" });
  const places = new Set<string>();
  for (const stage of [initial(), park, practice, song, room])
    for (const omen of every) {
      const s = waiting(omen, reload(stage));
      const view = displayedScene(s);
      const old = sceneStage(view);
      const { track } = sceneMusic(view);
      places.add(
        String(
          old.practice ??
            (/^(night-park|training-room)$/.test(old.location)
              ? old.location
              : "daily"),
        ),
      );
      const held = !!s.scene;
      lever(s);
      assert.equal(nextSceneCut(s, old, held, false), undefined);
      for (const reel of [0, 1, 2]) {
        const now = sceneStage(displayedScene(s));
        assert.equal(now.location, old.location);
        assert.equal(now.practice, old.practice);
        assert.equal(sceneMusic(displayedScene(s)).track, track);
        press(s, reel);
      }
      // Only the screen remains. The practice and the visit are over.
      assert(!s.cue && !s.park && !s.boost && !s.stamps);
      assert.deepEqual(reload(s).pledge, s.pledge);
    }
  assert.deepEqual(
    [...places],
    ["daily", "night-park", "8", "song", "training-room"],
  );
});

await test("前兆中は小役の払い出しだけを行い、ほかの抽選も当選の先送りもしない", () => {
  const s = waiting("beat");
  for (const role of ["strong", "middleCherry", "common"] as const) {
    lever(s, role, () => 0.001);
    const { spin } = s;
    assert(!spin?.pledge && !spin?.omen && !spin?.cue && !spin?.park);
    assert(!spin?.talk);
    for (const reel of [2, 1, 0]) press(s, reel);
    if (role === "common") assert.equal(s.pay, 15);
  }
  assert.equal(s.verdict?.kind, "opening");
});

await test("デバッグの当選は前兆の最後のゲームから入り、前兆の予約は1ゲーム目から始まる", () => {
  for (const award of ["at", "legend"] as const) {
    const s = initial();
    game(s, award);
    assert(s.scene?.omen);
    assert.equal(s.verdict?.kind, award === "at" ? "opening" : "legend");
  }
  const s = initial();
  lever(s, "omen");
  assert.equal(pledgeTurn(s), 1);
  assert(shownOmen(s));
});

await test("不正な前兆の保存値は拒否する", () => {
  const s = waiting("phone");
  game(s);
  const cue = { track: "duo", left: 3, prize: "" } as const;
  for (const patch of [
    { pledge: { ...s.pledge, omen: "rain" } },
    { pledge: { ...s.pledge, left: 0 } },
    { pledge: { ...s.pledge, parkTurn: 1 } },
    { pledge: { ...s.pledge, parkTurn: maxStageGames + 1 } },
    { pledge: { left: 3, award: "at", omen: "phone", parkTurn: 3 } },
    { pledge: { left: 2, award: "at", parkTurn: 3 } },
    { cue },
    { mode: "rush" },
  ])
    assert.throws(() => readTransfer(malformed({ s: { ...s, ...patch } })));
  lever(s);
  for (const patch of [{ omen: "phone" }, { pledge: "at", omen: "phone" }])
    assert.throws(() =>
      readTransfer(malformed({ s: { ...s, spin: { ...s.spin, ...patch } } })),
    );
});
