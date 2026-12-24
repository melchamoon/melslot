import assert from "node:assert/strict";
import test from "node:test";
import { shotFor } from "../src/cue-shot.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { playLine } from "../src/play-lines.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { talkPools } from "../src/talks.ts";
import { fixTalkDraw, snapshot } from "./support.ts";

const read = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;

function cut(s: GameState) {
  const screen = displayedScene(s);
  const shot = shotFor(playLine(screen), screen.spin?.stopped.length ?? 3);
  return shot ? shot.art + "/" + shot.beat : "";
}

function beats(s: GameState) {
  const trace: string[] = [];
  function observe() {
    const before = JSON.stringify(s);
    const actual = cut(s);
    assert.equal(JSON.stringify(s), before);
    assert.equal(cut(read(s)), actual);
    if (trace.at(-1) !== actual) trace.push(actual);
  }
  observe();
  assert(stop(s, 2));
  observe();
  assert(stop(s, 0));
  observe();
  const held = beforeSettlement(s);
  assert(stop(s, 1));
  holdScene(s, held);
  observe();
  assert(maxBet(s));
  observe();
  return trace;
}

await test("規定Gの全12話で、絵は台本の段階だけに同期。見送りも当選も同じ", () => {
  const invites = talkPools.get("invite")!;
  const pictured = new Set<string>();
  for (const [n, talk] of invites.entries()) {
    const pick = fixTalkDraw((n + 0.5) / invites.length);
    for (const roll of [0.48, 0.98]) {
      // On a holiday these talks come without their pictures.
      const daily = { place: "night", remaining: 40, pending: false } as const;
      const s = { ...initial(daily), since: 50, games: 120 };
      for (const turn of [0, 1]) {
        assert(start(s, "miss", () => roll));
        assert.equal(s.spin?.boostTalk ?? s.boostTalk, talk.id);
        const arts = talk.turns[turn].map(({ art }) =>
          art ? art + "/show" : "",
        );
        for (const art of arts) if (art) pictured.add(art);
        assert.deepEqual(
          beats(s),
          arts.filter((art, i) => art !== arts[i - 1]),
        );
        assert.equal(s.boost > 0, roll < 0.5);
      }
      assert(start(s, "miss", () => 0.98));
      assert.equal(cut(s), "");
    }
    pick.restore();
  }
  assert.deepEqual(
    [...pictured].sort(),
    ["glance", "hands", "listen", "stick"].map((art) => art + "/show"),
  );
});

await test("公園の全8掛け声、4通りの行き先で特殊会話だけ1停止の合図と2停止の応答に寄る", () => {
  for (const destination of ["normal", "practice", "cz", "high"] as const) {
    for (const tone of ["normal", "red", "special"] as const) {
      for (let line = 0; line < 8; line++) {
        const s = initial();
        assert(
          start(s, "park", () => (line + 0.5) / 8, {
            gate: 101,
            left: 1,
            destination,
            tone,
          }),
        );
        assert.deepEqual(
          beats(s),
          tone === "special"
            ? [
                "",
                "park/count",
                "park/reply",
                ...(destination === "normal" ? [] : [""]),
              ]
            : [""],
        );
      }
    }
  }
});

await test("ベル・リプレイと絵のない台詞、開始前の画面には差し込まない", (t) => {
  t.after(fixTalkDraw(0).restore);
  for (const role of ["bell", "replay"] as const) {
    const s = { ...initial(), since: 17, games: 120 };
    assert(start(s, role, () => 0.98));
    assert.equal(cut(s), "");
    for (const side of [1, 0, 2]) {
      assert(stop(s, side));
      assert.equal(cut(s), "");
    }
  }
  assert.equal(shotFor({ speaker: "M" }, 1), undefined);
  assert.equal(shotFor({ speaker: "M", art: "stick" }, -1), undefined);
  assert.equal(shotFor({ speaker: "M", park: "normal" }, 1), undefined);
  assert.deepEqual(shotFor({ speaker: "N", art: "count" }, 3), {
    art: "count",
    beat: "show",
  });
});
