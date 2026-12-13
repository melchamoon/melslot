import assert from "node:assert/strict";
import { test } from "node:test";
import type { Bank, Cue } from "../src/sample-bank.ts";
import { cabinetPlayer } from "../src/samples.ts";

type Hit = {
  cue: Cue;
  gain: number;
  args: number[];
  stopTimes: number[];
  end: () => void;
};

// No browser or hardware device: record only the audio clock and node calls.
function fixture(decode?: Promise<void>) {
  const state = { visible: true, time: 0 };
  const list: Hit[] = [];
  const bank: Bank<{ name: Cue; duration: number }> = new Map();
  for (const name of [
    "reelStop",
    "jackpot",
    "stEntry",
    "session",
    "rise",
  ] as const) {
    bank.set(name, {
      level: name === "rise" ? 0.12 : name === "reelStop" ? 0.18 : 0.1,
      buffer: { name, duration: name === "jackpot" ? 10 : 7 },
      offset: name === "session" ? 0.022 : 0,
    });
  }
  const player = cabinetPlayer<{ name: Cue; duration: number }, typeof state>(
    async (receive) => {
      await Promise.resolve();
      for (const [cue, sample] of bank) {
        if (cue === "jackpot" && decode) await decode;
        receive(cue, sample);
      }
    },
    (bus: typeof state, sample, offset, delay, end) => {
      if (!bus.visible) return undefined;
      const stopTimes: number[] = [];
      const args = offset ? [0, offset] : delay ? [delay] : [];
      list.push({
        cue: sample.buffer.name,
        gain: sample.level,
        args,
        stopTimes,
        end,
      });
      return (seconds) => stopTimes.push(seconds);
    },
    () => state.time,
  );
  return {
    ...player,
    state,
    list,
    hit: (cue: Cue | "seven") => player.playCue(cue, state),
  };
}

await test("3回の停止を即時に鳴らして余韻を重ね、4音目で最初の打音を短くフェード", async () => {
  const { hit, list, state } = fixture();
  await Promise.resolve();
  for (let i = 1; i <= 3; i++) {
    hit("reelStop");
    assert.equal(list.length, i);
    assert.deepEqual(list[i - 1].args, []);
    state.time += 50;
  }
  assert.ok(list.every((h) => h.stopTimes.length === 0));
  hit("reelStop");
  assert.equal(list[0].stopTimes[0], 0.025);
  list[0].end();
  list[1].end();
  hit("reelStop");
  assert.ok(list.slice(1).every((h) => h.stopTimes.length === 0));
});

await test("大当り中の3停止と入賞は専用音に干渉せず、本編開始時だけ余韻をフェード", async () => {
  const { hit, list, stopSample, fadeSamples, silenceSamples } = fixture();
  await Promise.resolve();
  hit("stEntry");
  fadeSamples(0.08);
  hit("jackpot");
  hit("reelStop");
  hit("reelStop");
  hit("reelStop");
  hit("session");
  assert.equal(list.length, 6);
  assert.equal(list[0].stopTimes[0], 0.08);
  assert.deepEqual(list[1].stopTimes, []);
  assert.deepEqual(list[5].args, [0, 0.022]);
  stopSample("jackpot", 0.09);
  assert.equal(list[1].stopTimes[0], 0.09);
  assert.ok(list.slice(2).every((h) => !h.stopTimes.length));
  silenceSamples();
  assert.ok(list.every((h) => h.stopTimes.at(-1) === 0));
});

await test("初回デコードが遅くても大当りの高音とSTの終端がずれず、古い停止を鳴らさない", async () => {
  const { hit, list, state } = fixture();
  hit("jackpot");
  hit("stEntry");
  hit("reelStop");
  state.time = 685;
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(
    list.map((h) => [h.cue, ...h.args]),
    [
      ["jackpot", 0, 0.685],
      ["stEntry", 0, 0.685],
    ],
  );
});

await test("初回デコード中の短い3停止は打音を分け、ミュートや非表示の後へ持ち越さない", async () => {
  const { hit, list, state, stopSample } = fixture();
  hit("reelStop");
  hit("reelStop");
  hit("reelStop");
  hit("jackpot");
  stopSample("jackpot");
  state.time = 48;
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(
    list.map((v) => v.args),
    [[], [0.033], [0.066]],
  );
  state.visible = false;
  hit("stEntry");
  assert.equal(list.length, 3);
  const cold = fixture();
  cold.hit("reelStop");
  cold.hit("stEntry");
  cold.hit("jackpot");
  cold.silenceSamples();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(cold.list, []);
});

await test("大当りのデコード中でも用意のできた停止音を先に鳴らせる", async () => {
  const { hit, list, state } = fixture(Promise.resolve());
  hit("jackpot");
  hit("reelStop");
  await Promise.resolve();
  hit("reelStop");
  assert.deepEqual(
    list.map((h) => h.cue),
    ["reelStop", "reelStop"],
  );
  state.time = 98;
  await Promise.resolve();
  assert.equal(list[2].cue, "jackpot");
  assert.deepEqual(list[2].args, [0, 0.098]);
});

await test("7揃いは停止音と同時に1度だけ昇格音を強め、前後の通常昇格は元の音量", async () => {
  const { list, hit, silenceSamples } = fixture();
  await Promise.resolve();
  hit("rise");
  hit("seven");
  assert.deepEqual(
    list.map((h) => [h.cue, h.gain, h.args]),
    [
      ["rise", 0.12, []],
      ["reelStop", 0.18, []],
      ["rise", 0.18, []],
    ],
  );
  assert.deepEqual(list[0].stopTimes, [0.025]);
  hit("rise");
  assert.equal(list[3].gain, 0.12);
  assert.deepEqual(list[2].stopTimes, [0.025]);
  assert.deepEqual(list[1].stopTimes, []);
  silenceSamples();
  assert.ok(list.every((h) => h.stopTimes.at(-1) === 0));
});
await test("7着地の初回読込は音量を保ち、非表示と消音で予約を破棄する", async () => {
  for (const mode of ["normal", "hidden", "muted", "expired"]) {
    const { list, hit, state, silenceSamples } = fixture();
    hit("seven");
    state.time = mode === "expired" ? 251 : 12;
    state.visible = mode !== "hidden";
    if (mode === "muted") silenceSamples();
    await Promise.resolve();
    state.visible = true;
    hit("rise");
    assert.deepEqual(
      list.map((h) => [h.cue, h.gain]),
      mode === "normal"
        ? [
            ["reelStop", 0.18],
            ["rise", 0.18],
            ["rise", 0.12],
          ]
        : [["rise", 0.12]],
    );
  }
});
