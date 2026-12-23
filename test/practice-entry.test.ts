import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { practiceDisplay } from "../src/engine/practice.ts";
import { payoutCue } from "../src/engine/sound-cues.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { closingReply, keepReply, playLine } from "../src/play-lines.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { screenPlace } from "../src/story.ts";
import { practiceBeat, talks } from "../src/talks.ts";
import { fixTalkDraw, snapshot } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const project = (s: GameState) => playLine(displayedScene(s));
const invite = { speaker: "M", text: "よし、練習いこう！" };
const training = { speaker: "M", text: "せーの、合わせてみよ！", art: "count" };

function lever(s: GameState, role: Flag, roll = 0.98) {
  assert(start(s, role, () => roll));
  delete s.scene;
  delete s.reply;
}
function finish(s: GameState) {
  const before = beforeSettlement(s);
  const reply = closingReply(s);
  assert(stop(s, 1));
  holdScene(s, before);
  keepReply(s, reply);
}

await test("練習への誘いは規定G・特訓場・返事待ち・スタンプ完成の第3停止だけ。直前の会話に答え、精算や次のレバーを変えない", (t) => {
  // The first talks of a script never mention practice by themselves.
  t.after(fixTalkDraw(0).restore);
  const room = { boost: 14, boostView: "stage" } as const;
  const asked = { boostTalk: "daily.key.palm", boostView: "first" } as const;
  for (const [setup, role, r, pool, turn, pay, cue] of [
    [{ since: 749 }, "miss", 0.6, "daily.night", 0, 0, ""],
    [{ since: 827 }, "common", 0.98, "", 0, 15, "bell"],
    [room, "cherry", 0.2, "studio.rare", 0, 2, "cherry"],
    [room, "strong", 0.98, "studio.rare", 0, 1, "strongSession"],
    [{ ...room, since: 827 }, "common", 0.98, "", 0, 15, "bell"],
    [{}, "strong", 0.98, "key", 0, 1, "strongSession"],
    [{ ...asked, boost: 14 }, "strong", 0.5, "key", 1, 1, "strongSession"],
    [
      { ...asked, boostView: "second", since: 749 },
      "miss",
      0.6,
      "key",
      2,
      0,
      "",
    ],
    [{ stamps: 11 }, "replay", 0.98, "", 0, 0, "replay"],
  ] as const) {
    const s = {
      ...initial({ place: "night", remaining: 40, pending: false }),
      since: 22,
      games: 22,
      ceiling: 850 as const,
      ...setup,
    };
    lever(s, role, r);
    const location = screenPlace(s);
    const spin = s.spin!;
    const id = spin.talk?.id ?? spin.boostTalk ?? s.boostTalk ?? "";
    assert.equal(talks.get(id)?.pool ?? "", pool);
    for (const key of [2, 0]) {
      assert.doesNotMatch(project(s).text, /練習/);
      assert(stop(s, key));
    }
    const reply = project(s);
    assert.doesNotMatch(reply.text, /練習/);
    const pending = reload(s);
    assert.deepEqual(project(pending), reply);
    finish(pending);
    finish(s);
    const expected = {
      ...(practiceBeat(id, turn) ??
        (location === "training-room" ? training : invite)),
      strong: true,
    };
    assert.notEqual(expected.speaker, reply.speaker);
    const settled = structuredClone(s);
    assert.deepEqual(project(s), expected);
    assert.deepEqual(project(pending), expected);
    assert.deepEqual(s, settled);
    assert.equal(Object.hasOwn(s, "practiceNext"), false);
    assert.equal(payoutCue(s, spin), cue);
    assert.equal(s.games, 23);
    assert.equal(s.coins, 497 + pay);
    assert.equal(s.pay, pay);
    assert.equal(s.replay, role === "replay");
    if (!s.replay) assert(maxBet(s));
    const saved = reload(s);
    assert.equal(screenPlace(displayedScene(saved)), location);
    assert.equal(practiceDisplay(displayedScene(saved)), null);
    assert.deepEqual(project(saved), expected);
    lever(saved, "miss");
    assert.equal(project(saved).text, "");
    const practice = practiceDisplay(displayedScene(saved));
    assert.equal(practice?.left, 8);
    assert.deepEqual(practice?.course?.marks, []);
    assert.equal(saved.coins, 497 + pay - (s.replay ? 0 : 3));
  }
});

await test("練習へ進まない時・楽曲直行では誘わず、成否や後半の経路にかかわらず前半開始前の1回だけ", () => {
  for (const role of [
    "miss",
    "bell",
    "songDuo",
    "practice8",
    "practice16",
    "retry16",
    "fail8",
    "fail16",
  ] as const) {
    const s = initial();
    const entry =
      role.startsWith("practice") ||
      role.startsWith("fail") ||
      role === "retry16";
    let turns = 0;
    do {
      lever(s, turns === 0 ? role : "miss");
      assert(stop(s, 2));
      assert(stop(s, 0));
      finish(s);
      const view = displayedScene(s);
      const invited = entry && turns === 0;
      assert.equal(!!view.practiceNext, invited);
      assert.equal(project(s).text === invite.text, invited);
      assert.deepEqual(project(reload(s)), project(s));
      turns++;
      assert(turns <= 23);
    } while (s.cue);
    if (role === "retry16") assert.equal(turns, 23);
  }
});
