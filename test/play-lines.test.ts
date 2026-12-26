import test from "node:test";
import assert from "node:assert/strict";
import type { Flag, GameState } from "../src/engine/types.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import {
  closingReply,
  keepReply,
  playLine,
  rareNavigation,
} from "../src/play-lines.ts";
import { storyBeat } from "../src/talk-pool.ts";
import { talkBeat, talks } from "../src/talks.ts";
import { screenPlace } from "../src/story.ts";
import { practiceCue } from "../src/debug/practice.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import {
  finishDriveJudge,
  enterBonus,
  fixTalkDraw,
  malformed,
  playGame,
  snapshot,
} from "./support.ts";

function restored(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}

function third(s: GameState, key: number) {
  const before = beforeSettlement(s);
  const reply = closingReply(s);
  assert(stop(s, key));
  holdScene(s, before);
  keepReply(s, reply);
  return playLine(displayedScene(s));
}

function draw(state: Partial<GameState>, role: Flag, roll = 0.975) {
  const s = { ...initial(), ...state };
  assert(start(s, role, () => roll));
  return s;
}
const roles = [
  "replay",
  "bell",
  "cherry",
  "melon",
  "chance",
  "strong",
] as const;
await test("通常のベル・リプレイは静かにし、レア役は特訓場への誘い", (t) => {
  t.after(fixTalkDraw(0.999).restore);
  for (const state of [{}, { stamps: 3 }]) {
    for (const role of roles) {
      const s = draw(state, role);
      assert.equal(storyBeat(s), undefined);
      const promised = role !== "replay" && role !== "bell";
      assert.equal(!!s.spin?.boostTalk, promised);
      assert.equal(!!playLine(s).speaker, promised);
    }
  }
  assert.equal(storyBeat(draw({ boost: 10 }, "replay")), undefined);
  assert.equal(storyBeat(draw({ boost: 10 }, "melon")), "training");
});
await test("誘いの4つの会話は当落を先に知らせず、2Gと見送りを停止後も保持する", () => {
  const pairs = new Set<string>();
  for (let games = 0; games < 4; games++) {
    const pick = fixTalkDraw((games + 0.5) / 12);
    const outcomes: string[][] = [];
    for (const roll of [0.98, 0.24]) {
      const s = draw(
        {
          games,
          since: 50,
          daily: { place: "duo", remaining: 40, pending: false },
        },
        "miss",
        roll,
      );
      const lines = [];
      let speaker = "";
      for (let n = 0; n < 3; n++) {
        if (n) assert(start(s, "miss", () => 0.98));
        if (n === 2 && roll < 0.5) {
          assert.equal(screenPlace(s), "training-room");
          assert.equal(playLine(s).text, "");
          break;
        }
        const spoken = playLine(s);
        assert(spoken.speaker);
        assert.notEqual(spoken.speaker, speaker);
        assert.doesNotMatch(
          spoken.text,
          /高確|セッション目|チェリー|スイカ|リプレイ|ベル|当選/,
        );
        speaker = spoken.speaker;
        lines.push(spoken.text);
        for (const i of [1, 0, 2]) {
          assert(stop(s, i));
          const now = playLine(structuredClone(s));
          assert.equal(now.speaker, speaker);
          if (now.text !== lines.at(-1)) lines.push(now.text);
          assert.equal(screenPlace(s), "duo");
        }
      }
      outcomes.push(lines);
    }
    assert.equal(outcomes[0].length, outcomes[1].length + 1);
    assert.deepEqual(outcomes[0].slice(0, -1), outcomes[1]);
    pairs.add(outcomes[1].join("/"));
    pick.restore();
  }
  assert.equal(pairs.size, 4);
});
await test("通常時の区切りをまたいで返事を待つ間は同じ場所で会話する", () => {
  const s = draw(
    { since: 9, daily: { place: "night", remaining: 0, pending: true } },
    "cherry",
  );
  for (let n = 0; n < 3; n++) {
    if (n) assert(start(s, "miss", () => 0.98));
    assert.equal(screenPlace(s), "night");
    for (const i of [0, 1, 2]) assert(stop(s, i));
    assert.equal(screenPlace(s), "night");
  }
  assert(start(s, "miss", () => 0.98));
  assert.notEqual(screenPlace(s), "night");
});
await test("通常・超・和楽器セッションでは役によらず会話を選ばず、レア役はナビで知らせる", (t) => {
  t.after(fixTalkDraw(0).restore);
  for (const kind of ["cz", "high", "extra"] as const)
    for (const role of [...roles, "middleCherry", "common", "miss"] as const)
      // The part of each player, then the two together.
      for (const game of [1, 3, 8]) {
        const s = initial();
        prepareCZ(s, { kind, game, result: "miss" });
        assert(start(s, role, () => 0.98));
        assert(s.run);
        assert.equal(s.spin?.talk, undefined);
        assert.equal(storyBeat(s), undefined);
        const rare = !["replay", "bell", "common", "miss"].includes(role);
        assert.equal(rareNavigation(s), rare && !s.parody);
        for (const i of [0, 1]) {
          assert.equal(playLine(s).text, "");
          assert(stop(s, i));
        }
        assert.equal(third(s, 2).text, "");
        assert.equal(s.reply, undefined);
      }
});
await test("STのリプレイはLv.0でも会話し、物語中は役別の会話を重ねない", () => {
  const rush = { mode: "rush", phase: "main", left: 50 } as const;
  assert.equal(storyBeat(draw(rush, "replay")), "rush");
  assert.equal(storyBeat(draw(rush, "bell")), undefined);
  assert.equal(
    storyBeat(draw({ ...rush, stLamps: [1, 0, 0, 0] }, "replay")),
    "rush",
  );
  const hold = {
    left: 2,
    total: 2,
    story: "count",
    prize: "",
    part: 1,
  } as const;
  for (const phase of ["intro", "main", "st"] as const) {
    const call = draw({ ...rush, phase, hold }, "replay");
    assert.equal(storyBeat(call), undefined);
    assert.equal(playLine(call).text, "");
    const last = draw({ ...rush, phase, hold: { ...hold, left: 1 } }, "melon");
    assert.equal(storyBeat(last), undefined);
    assert.equal(playLine(last).text, "");
    assert(rareNavigation(last));
  }
});
await test("ボーナスとDUAL DRIVEの押し順は会話を出さない", () => {
  for (const flag of ["at", "bonus", "legend"] as const) {
    const s = initial();
    if (flag === "bonus") enterBonus(s, flag);
    else {
      assert(start(s, flag, () => 0.98));
      for (const i of [0, 1, 2]) assert(stop(s, i));
      if (flag === "at" || flag === "legend") {
        assert(start(s, "miss", () => 0.98));
        for (const i of [0, 1, 2]) assert(stop(s, i));
      }
    }
    if (flag === "legend") finishDriveJudge(s);
    assert(start(s, "bell", () => 0.95));
    assert(s.spin);
    // DUAL DRIVE has no stop order, like the ordinary game.
    assert.equal(!s.spin.nav, flag === "legend");
    for (const i of s.spin.nav ?? [0, 1, 2]) {
      assert.equal(storyBeat(s), undefined);
      assert.equal(playLine(s).text, "");
      assert.equal(playLine(s).speaker, "");
      stop(s, i);
    }
  }
});
await test("DUAL DRIVEとDUAL BONUSはリプレイやレア役の上乗せでも会話しない", () => {
  for (const mode of ["legend", "bonus"] as const) {
    for (const role of roles) {
      const s = draw(
        {
          mode,
          bonusType: "legend",
          upper: true,
          left: mode === "legend" ? 6 : 100,
          legend: { total: 100, gains: 1, value: 0 },
        },
        role,
      );
      assert.equal(
        rareNavigation(s),
        ["cherry", "melon", "chance", "strong"].includes(role),
      );
      const [first, second, last] = s.spin!.nav ?? [0, 1, 2];
      for (const key of [first, second]) {
        assert.equal(storyBeat(s), undefined);
        assert.equal(playLine(s).text, "");
        assert(stop(s, key));
      }
      assert.equal(playLine(s).text, "");
      assert.equal(third(s, last).text, "");
      assert.equal(s.reply, undefined);
    }
  }
});
// What the third stop shows: the talk's own last words, or the same reply.
function closingWords(s: GameState) {
  const line = playLine(s);
  const { spin } = s;
  return spin?.talk
    ? { ...line, ...talkBeat(spin.talk, 3), strong: line.strong }
    : line;
}

await test("掛け合いは停止に合わせて進み、第3停止の返事を保ち、抽選を変えない", (t) => {
  t.after(fixTalkDraw(0).restore);
  const s = draw({ boost: 10, boostView: "stage", games: 3 }, "cherry");
  const old = structuredClone(s);
  const a = playLine(s);
  assert(a.speaker);
  assert.deepEqual(old, s);
  stop(s, 2);
  stop(s, 1);
  assert.deepEqual(playLine(structuredClone(s)), playLine(s));
  const last = closingWords(s);
  assert.notEqual(a.text, last.text);
  const withoutSpeech = structuredClone(s);
  assert(stop(withoutSpeech, 0));
  assert.deepEqual(third(s, 0), last);
  assert.deepEqual(playLine(restored(s)), last);
  const absent = structuredClone(s);
  delete absent.reply;
  assert.deepEqual(absent, withoutSpeech);
});

await test("通常の会話は全停止・BET・再読込まで。次の静かなレバーには残さない", (t) => {
  t.after(fixTalkDraw(0).restore);
  const s = draw(
    {
      games: 4,
      since: 4,
      daily: { place: "night", remaining: 40, pending: false },
    },
    "miss",
  );
  assert(playLine(s).speaker);
  for (const i of [2, 0]) assert(stop(s, i));
  const last = closingWords(s);
  assert.deepEqual(third(s, 1), last);
  assert(maxBet(s));
  const saved = restored(s);
  assert.deepEqual(playLine(saved), last);
  assert(start(saved, "common", () => 0.98));
  assert.equal(playLine(saved).text, "");
  for (const i of [0, 1]) assert(stop(saved, i));
  assert.equal(third(saved, 2).text, "");
  assert.equal(restored(saved).reply, undefined);
});

await test("練習中の一言・特訓場・STで最後の表情と強調を精算後も保つ", (t) => {
  t.after(fixTalkDraw(0).restore);
  const training = {
    track: "drum",
    left: 7,
    prize: "",
    course: { target: 8, route: "short", marks: [0] },
  } satisfies NonNullable<GameState["cue"]>;
  const cases = [
    draw({ cue: training }, "miss"),
    draw({ cue: training }, "melon"),
    draw({ boost: 10, boostView: "stage", games: 3, since: 90 }, "cherry"),
    draw({ mode: "rush", phase: "main", left: 36 }, "melon"),
    draw({ mode: "rush", phase: "st", left: 9 }, "melon"),
    draw({ games: 8, since: 9 }, "miss"),
  ];
  for (const s of cases) {
    for (const i of [1, 2]) assert(stop(s, i));
    const reply = closingWords(s);
    assert(reply.speaker);
    const resumed = restored(s);
    assert.deepEqual(third(resumed, 0), reply);
    assert.deepEqual(playLine(displayedScene(restored(resumed))), reply);
  }
});

await test("練習の返事は強い役だけ赤く、精算後も赤のまま。V確定の結果の上には重ねない", () => {
  const cue = {
    track: "drum",
    left: 7,
    prize: "",
    course: { target: 8, route: "short", marks: [0] },
  } satisfies NonNullable<GameState["cue"]>;
  for (const role of ["cherry", "strong"] as const) {
    const s = draw({ cue }, role);
    assert.equal(playLine(s).strong, role === "strong");
    assert(stop(s, 2));
    assert(stop(s, 0));
    const reply = closingWords(s);
    assert.equal(reply.strong, role === "strong");
    assert.deepEqual(third(s, 1), reply);
    assert.deepEqual(playLine(restored(s)), reply);
    assert(s.reply);
  }
  const s = draw({ mode: "rush", phase: "st", left: 7 }, "strong");
  assert(stop(s, 0));
  assert(stop(s, 1));
  assert(closingWords(s).text);
  assert.equal(third(s, 2).text, "");
  assert.equal(s.reply, undefined);
});

await test("練習中のレア役は、画面にいる奏者と楽器に合う台本から選ぶ", () => {
  for (const [game, pool] of [
    [3, "practice.lesson"],
    [12, "practice.guitarLesson"],
  ] as const)
    for (const role of ["cherry", "melon", "chance", "strong"] as const) {
      const cue = practiceCue({ game, songGame: 0, route: "skip" });
      const s = draw({ cue }, role);
      assert.equal(talks.get(s.spin!.talk!.id)?.pool, pool);
      assert.deepEqual(playLine(restored(s)), playLine(s));
    }
});

await test("別ゲームや台本にないセリフは復元せず、保存済みの精算値は維持する", (t) => {
  const talking = fixTalkDraw(0);
  const talk = draw(
    {
      games: 4,
      since: 4,
      daily: { place: "night", remaining: 40, pending: false },
    },
    "miss",
  );
  talking.restore();
  // Most replies in a live keep their fixed words.
  t.after(fixTalkDraw(0.999).restore);
  const fixed = draw({ mode: "rush", phase: "main", left: 36 }, "replay");
  for (const s of [talk, fixed]) {
    assert(stop(s, 0));
    assert(stop(s, 1));
    third(s, 2);
    assert(s.reply);
    for (const patch of [
      "id" in s.reply
        ? { id: "night.unknown" }
        : { text: "<strong>追加のメッセージ</strong>" },
      { ending: "unknown", id: "night.closing" },
      { game: s.games - 1 },
      { strong: "true" },
    ]) {
      const saved: GameState = readTransfer(
        malformed({
          ...snapshot(s),
          s: { ...s, reply: { ...s.reply, ...patch } },
        }),
      ).s;
      assert.equal(saved.coins, s.coins);
      assert.equal(saved.games, s.games);
      assert.equal(saved.reply, undefined);
      assert.equal(playLine(saved).text, "");
    }
  }
});

const sections = ["intro", "main", "st"] as const;
const stage = {
  mode: "rush",
  left: 6,
  games: 18,
  at: 1,
  track: "drum",
} as const;

await test("各STのリプレイは発展や当選の有無で台詞を変えない。アンコールは必ず発展し、Lv.2だけ赤く出る", (t) => {
  t.after(fixTalkDraw(0.999).restore);
  for (const phase of sections) {
    const state = { ...stage, phase };
    const miss = draw(state, "replay", 0.99);
    const story = draw(state, "replay", 0.34);
    const won = draw(state, "replay", 0.04);
    assert.equal(!!miss.spin!.rush?.hold, phase === "st");
    assert(!miss.spin!.rush?.hold?.right);
    assert(story.spin?.rush?.hold && !story.spin.rush.hold.right);
    assert(won.spin?.rush?.hold?.right && !won.spin.rush.hold.guaranteed);
    const first = playLine(miss);
    assert(first.text && !first.strong);
    for (const s of [miss, story, won]) {
      assert.deepEqual(playLine(s), first);
      assert(stop(s, 2));
      assert.deepEqual(playLine(s), first);
      assert(stop(s, 0));
    }
    const reply = playLine(miss);
    assert(reply.text && !reply.strong && reply.speaker !== first.speaker);
    for (const s of [miss, story, won]) {
      assert.deepEqual(playLine(s), reply);
      assert.deepEqual(playLine(restored(s)), reply);
      assert.deepEqual(third(s, 1), reply);
      assert.deepEqual(playLine(restored(s)), reply);
    }
    const lv2 = draw({ ...state, stLamps: [2, 0, 0, 0] }, "replay");
    assert(playLine(lv2).strong);
  }
});

await test("ライブ中に日常の呼応が出ても、発展や当選の有無で会話を変えず、Lv.2の赤を優先する", (t) => {
  t.after(fixTalkDraw(0.001).restore);
  for (const phase of sections) {
    const state = { ...stage, phase };
    const [miss, ...others] = [0.99, 0.34, 0.04].map((roll) =>
      draw(state, "replay", roll),
    );
    assert(miss.spin!.talk?.id.startsWith("live."));
    assert(!playLine(miss).strong);
    for (const s of others) assert.deepEqual(playLine(s), playLine(miss));
    const lv2 = draw({ ...state, stLamps: [2, 0, 0, 0] }, "replay");
    assert.equal(lv2.spin!.talk, undefined);
    assert(playLine(lv2).strong);
  }
});

await test("STのV確定は中段チェリー、強セッション目、担当楽器とLv.2の対応役に限り赤", () => {
  for (const phase of sections) {
    for (const role of [
      "replay",
      "cherry",
      "melon",
      "chance",
      "middleCherry",
      "strong",
    ] as const) {
      for (const [track, upper] of [
        ["drum", false],
        ["guitar", false],
        ["guitar", true],
      ] as const) {
        for (const lv of [0, 1, 2]) {
          const s = draw(
            { ...stage, phase, track, upper, stLamps: [lv, lv, lv, lv] },
            role,
            0.01,
          );
          const red =
            role === "strong" ||
            role === "middleCherry" ||
            lv === 2 ||
            (role === "cherry" && (upper || track === "drum")) ||
            (role === "melon" && (upper || track === "guitar"));
          assert(s.spin!.rush?.hold?.right);
          const first = playLine(s);
          if (s.parody) {
            assert.equal(first.text, "");
            continue;
          }
          assert(first.speaker && first.text);
          assert.equal(first.strong, red);
          assert.deepEqual(playLine(restored(s)), first);
          assert(stop(s, 1) && stop(s, 2));
          const second = playLine(s);
          assert(
            second.speaker && second.text && second.speaker !== first.speaker,
          );
          assert.equal(second.strong, red);
          assert.equal(third(s, 0).text, red ? "" : second.text);
          assert.equal(playLine(restored(s)).text, red ? "" : second.text);
        }
      }
    }
    for (const role of ["bell", "miss"] as const)
      assert.equal(playLine(draw({ ...stage, phase }, role)).text, "");
  }
});

await test("通常とVの各掛け合いは楽器と区間ごとに移り、役名や当落を語らず、返事の話者を保つ", (t) => {
  t.after(fixTalkDraw(0.999).restore);
  const unique = new Set<string>();
  for (const phase of sections) {
    for (const [role, count] of [
      ["replay", 6],
      ["strong", 4],
    ] as const) {
      const leads = new Set<string>();
      for (let games = 0; games < count; games++) {
        const s = draw({ ...stage, phase, games }, role);
        const first = playLine(s);
        leads.add(first.speaker);
        assert(stop(s, 0) && stop(s, 1));
        const second = playLine(s);
        assert.notEqual(first.speaker, second.speaker);
        for (const text of [first.text, second.text]) {
          assert.doesNotMatch(
            text,
            /リプレイ|ベル|スイカ|チェリー|セッション目|期待度|当選|確定|ハズレ|[0-9０-９]/,
          );
          assert(text.length > 0 && text.length <= 14);
          unique.add(text);
        }
        if (role === "replay") assert.deepEqual(third(s, 2), second);
      }
      assert.deepEqual([...leads].sort(), ["M", "N"]);
    }
  }
  assert.equal(unique.size, 60);
});

await test("びっくりナビは当該役の掛け合いを出せないゲームだけに出す", () => {
  for (const role of [
    "cherry",
    "melon",
    "chance",
    "strong",
    "middleCherry",
  ] as const) {
    const finale = draw({ mode: "finale", left: 5 }, role);
    assert(rareNavigation(finale));
    assert(stop(finale, 2));
    assert(rareNavigation(finale));
    assert(stop(finale, 0));
    assert(rareNavigation(finale));
  }
  for (const role of ["bell", "replay", "miss"] as const) {
    assert(!rareNavigation(draw({ mode: "finale", left: 5 }, role)));
  }
  assert(!rareNavigation(draw({}, "cherry")));
  assert(rareNavigation(draw({ mode: "cz", left: 5 }, "cherry")));
  assert(!rareNavigation(draw({ mode: "cz", left: 5 }, "replay")));
});

await test("楽曲中と誘いの2G目のレア小役は、出ている言葉を赤くしてナビを出さない", (t) => {
  t.after(fixTalkDraw(0).restore);
  const rare = ["cherry", "melon", "chance", "strong"] as const;
  for (const left of [3, 2, 1]) {
    const cue = { track: "drum", left, prize: "" } as const;
    const plain = playLine(draw({ cue }, "miss"));
    assert(plain.text && !plain.strong);
    for (const role of rare) {
      const s = draw({ cue }, role);
      for (const key of [1, 0]) {
        assert(!rareNavigation(s));
        assert(playLine(s).strong);
        assert.deepEqual(playLine(structuredClone(s)), playLine(s));
        assert(stop(s, key));
      }
      assert(playLine(s).strong);
      assert.equal(playLine(draw({ cue }, role)).text, plain.text);
    }
    assert(!rareNavigation(draw({ cue }, "middleCherry")));
  }
  const second = (role: Flag) => {
    const s = draw({ since: 10 }, "cherry");
    assert(!rareNavigation(s) && !playLine(s).strong);
    for (const key of [0, 1, 2]) assert(stop(s, key));
    assert(!playLine(s).strong);
    assert(start(s, role, () => 0.98));
    return s;
  };
  const plain = playLine(second("miss"));
  assert(plain.text && !plain.strong);
  for (const role of rare) {
    const s = second(role);
    assert.deepEqual(playLine(s), { ...plain, strong: true });
    for (const key of [2, 0]) {
      assert(!rareNavigation(s));
      assert(playLine(restored(s)).strong);
      assert(stop(s, key));
    }
    // The settled words stay red through a BET and a reload.
    const { text, strong } = third(s, 1);
    assert(text && strong);
    assert(maxBet(s));
    const saved = displayedScene(restored(s));
    assert.deepEqual(
      [playLine(saved).text, playLine(saved).strong],
      [text, true],
    );
    assert(start(s, "miss", () => 0.98));
    assert(!playLine(s).strong);
    for (const key of [0, 1, 2]) assert(stop(s, key));
    assert.equal(s.boostRare, undefined);
  }
  assert(!rareNavigation(second("middleCherry")));
});

await test("ポイントが満タンのボーナスでは、レア小役にだけ専用の掛け合いを返す", () => {
  const texts = new Set<string>();
  for (const kind of ["bonus", "double", "blue"] as const) {
    for (let games = 0; games < 6; games++) {
      const full = (role: Flag) =>
        draw(
          {
            mode: "bonus",
            bonusType: kind,
            points: 1000,
            left: 90,
            accel: 1,
            games,
          },
          role,
        );
      for (const role of ["cherry", "melon", "chance", "strong"] as const) {
        const s = full(role);
        assert.equal(storyBeat(s), "bonusFull");
        assert(!rareNavigation(s));
        const first = playLine(s);
        assert(stop(s, 0) && stop(s, 1));
        const reply = playLine(s);
        assert.notEqual(first.speaker, reply.speaker);
        for (const { text, strong } of [first, reply]) {
          assert(text.length > 0 && text.length <= 14 && !strong);
          assert.doesNotMatch(text, /MAX|満タン|ポイント|当選|確定|[0-9]/);
          texts.add(text);
        }
        assert.deepEqual(third(s, 2), reply);
        assert.deepEqual(playLine(restored(s)), reply);
      }
      for (const role of ["replay", "miss"] as const)
        assert.equal(playLine(full(role)).text, "");
      assert(rareNavigation(full("middleCherry")));
    }
  }
  assert.equal(texts.size, 12);
});

await test("消化の1G目のレア小役は、見出しに隠れる掛け合いの代わりにナビを出す", (t) => {
  t.after(fixTalkDraw(0).restore);
  const rare = ["cherry", "melon", "chance", "strong", "middleCherry"] as const;
  for (const kind of ["opening", "bonus", "double", "blue"] as const) {
    const ready = initial();
    if (kind === "opening") {
      playGame(ready, "at", 0.98);
      playGame(ready, "miss", 0.98);
    } else enterBonus(ready, kind);
    // Blue draws its amount before it pays.
    if (kind === "blue") {
      playGame(ready, "miss", 0.99);
      while (ready.amount) playGame(ready, "miss", 0.99);
    }
    assert.equal(ready.bonusType, kind);
    for (const role of rare) {
      const s = structuredClone(ready);
      assert(start(s, role, () => 0.98));
      assert(s.spin?.opens);
      assert.equal(s.spin.talk, undefined);
      for (const key of [0, 1]) {
        assert.equal(rareNavigation(s), !s.parody);
        assert.equal(rareNavigation(restored(s)), !s.parody);
        assert.equal(playLine(s).text, "");
        assert(stop(s, key));
      }
      assert(stop(s, 2));
      // A running parody still owns the screen after the first game.
      assert(start(s, "melon", () => 0.98));
      assert.equal(s.spin.opens, undefined);
      assert(!rareNavigation(s));
      assert.equal(!!playLine(s).text, !s.parody);
    }
  }
});

await test("ボーナス確定の画面と上乗せにレア役が成立した場合もナビを出す", () => {
  const judge = initial();
  assert(start(judge, "judge", () => 0.98));
  for (const i of [0, 1, 2]) assert(stop(judge, i));
  assert(start(judge, "melon", () => 0.98));
  assert(judge.bonusNotice);
  assert(rareNavigation(judge));
  const blue = initial();
  enterBonus(blue, "blue");
  assert(start(blue, "strong", () => 0.98));
  assert(blue.amount);
  assert(rareNavigation(blue));
});
