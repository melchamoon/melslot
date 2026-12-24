import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sevenApproach,
  stageCues,
  type Bank,
  type Cue,
} from "../src/sample-bank.ts";
import { cabinetPlayer } from "../src/samples.ts";
import { sampleInputs } from "../tools/sound-inputs.ts";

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
    "reveal",
    "rise",
    ...stageCues,
    "sirenHigh",
  ] as const) {
    bank.set(name, {
      level: sampleInputs[name][1] / 100,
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
    (bus: typeof state, sample, offset, delay, end, _, began) => {
      if (!bus.visible) return undefined;
      began?.(state.time / 1000 + delay);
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

await test("セリフの倍率はその1回の再生だけに掛かり、元の音量を書き換えない", async () => {
  const { playCue, state, list } = fixture();
  await Promise.resolve();
  await Promise.resolve();
  const level = sampleInputs.rise[1] / 100;
  playCue("rise", state, undefined, undefined, 2.5);
  playCue("rise", state);
  assert.deepEqual(
    list.map(({ gain }) => gain),
    [level * 2.5, level],
  );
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

await test("7着地は停止音と大当り音。逆回転の役物音は青限定で、通常昇格とは独立", async () => {
  assert.deepEqual(sevenApproach, {
    bonus: "reveal",
    double: "reveal",
    blue: "mechanism",
  });
  const { list, hit, silenceSamples } = fixture();
  await Promise.resolve();
  hit("rise");
  hit(sevenApproach.blue);
  hit("seven");
  assert.deepEqual(
    list.map((h) => [h.cue, h.gain, h.args, h.stopTimes]),
    [
      ["rise", 0.18, [], []],
      ["mechanism", 0.15, [], [0.025]],
      ["reelStop", 0.18, [], []],
      ["jackpotHit", 0.19, [], []],
    ],
  );
  hit("rise");
  assert.equal(list[4].gain, 0.18);
  assert.deepEqual(list[0].stopTimes, [0.025]);
  assert.deepEqual(list[3].stopTimes, []);
  silenceSamples();
  assert.ok(list.every((h) => h.stopTimes.at(-1) === 0));
});

await test("未ロードの長尺SEを受け替えたら古い音を後追いで鳴らさない", async () => {
  for (const newer of ["hotCut", "seven", "menu"] as const) {
    const { hit, list, stopSample } = fixture();
    hit("buildUp");
    hit("normalCut");
    hit("mechanism");
    if (newer === "menu") for (const id of stageCues) stopSample(id);
    else hit(newer);
    await Promise.resolve();
    assert.deepEqual(
      list.map((h) => h.cue),
      newer === "menu"
        ? []
        : newer === "seven"
          ? ["reelStop", "jackpotHit"]
          : ["hotCut"],
    );
  }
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
            ["jackpotHit", 0.19],
            ["rise", 0.18],
          ]
        : [["rise", 0.18]],
    );
  }
});

await test("DUALのサイレンに上乗せ音と停止音を重ね、退出でサイレンだけを消す", async () => {
  const { hit, list, state, stopSample, playPreview } = fixture();
  await Promise.resolve();
  hit("sirenHigh");
  hit("reelStop");
  hit("buildUp");
  hit("hotCut");
  const cancel = playPreview("sirenHigh", state);
  cancel();
  assert.deepEqual(
    list.map((h) => [h.cue, h.gain, h.args, h.stopTimes]),
    [
      ["sirenHigh", 0.14, [], []],
      ["reelStop", 0.18, [], []],
      ["buildUp", 0.13, [], [0.025]],
      ["hotCut", 0.18, [], []],
      ["sirenHigh", 0.14, [], [0.025]],
    ],
  );
  stopSample("sirenHigh");
  assert.deepEqual(list[0].stopTimes, [0.025]);
  assert.deepEqual(list[3].stopTimes, []);
});

await test("読込待ちのDUAL開始音はレバーに同期し、退出・消音・時間超過後には鳴らさない", async () => {
  for (const mode of ["late", "leave", "mute", "expired"]) {
    const { hit, list, state, stopSample, silenceSamples } = fixture();
    hit("sirenHigh");
    state.time = mode === "expired" ? 7000 : 370;
    if (mode === "leave") stopSample("sirenHigh");
    if (mode === "mute") silenceSamples();
    await Promise.resolve();
    assert.deepEqual(
      list.map((h) => h.args),
      mode === "late" ? [[0, 0.37]] : [],
    );
  }
});

await test("曲を合わせる効果音は鳴り始めた時刻を伝え、読込待ちで遅れた音は伝えない", async () => {
  const { list, playCue, state } = fixture();
  const began: number[] = [];
  const note = (at: number) => began.push(at);
  playCue("rise", state, 0, note);
  state.time = 100;
  await Promise.resolve();
  assert.deepEqual(
    list.map(({ cue }) => cue),
    ["rise"],
  );
  assert.deepEqual(began, []);
  playCue("rise", state, 0.12, note);
  assert.deepEqual(began, [0.22]);
});

await test("導光板プレビューの停止は本物のjackpotと後続プレビューを切らない", async () => {
  const { hit, list, playPreview, state, stopSample } = fixture();
  await Promise.resolve();
  hit("jackpot");
  const previous = playPreview("jackpot", state);
  assert(previous);
  previous();
  const next = playPreview("jackpot", state);
  assert(next);
  previous();
  assert.deepEqual(
    list.map(({ cue, gain, stopTimes }) => [cue, gain, stopTimes]),
    [
      ["jackpot", 0.21, []],
      ["jackpot", 0.21, [0.025]],
      ["jackpot", 0.21, []],
    ],
  );
  stopSample("jackpot", 0.09);
  assert.deepEqual(list[0].stopTimes, [0.09]);
  assert.deepEqual(list[2].stopTimes, []);
  next();
  assert.deepEqual(list[2].stopTimes, [0.025]);
});

await test("プレビューの非表示や早期終了では予約を破棄し、本物の大当りだけは拍を維持する", async () => {
  for (const hidden of [false, true]) {
    const { hit, list, state, playPreview, silenceSamples } = fixture();
    const close = playPreview("jackpot", state);
    assert(close);
    hit("jackpot");
    state.time = 180;
    if (hidden) silenceSamples();
    else close();
    await Promise.resolve();
    assert.deepEqual(
      list.map(({ cue, args }) => [cue, args]),
      hidden ? [] : [["jackpot", [0, 0.18]]],
    );
  }
});

await test("ST・セッション・大当りの試聴は単独の再生ハンドルを持ち、直前の動画の停止で次の音を切らない", async () => {
  for (const cue of ["stEntry", "reveal", "rise", "jackpot"] as const) {
    const f = fixture();
    const cancelled = f.playPreview(cue, f.state);
    cancelled();
    const close = f.playPreview(cue, f.state);
    f.hit(cue);
    await Promise.resolve();
    const stopNext = f.playPreview(cue, f.state);
    close();
    close();
    assert.deepEqual(
      f.list.map((x) => [x.cue, x.stopTimes]),
      [
        [cue, [0.025]],
        [cue, []],
        [cue, []],
      ],
    );
    f.stopSample(cue);
    assert.deepEqual(f.list[1].stopTimes, [0.025]);
    assert.deepEqual(f.list[2].stopTimes, []);
    stopNext();
    assert.deepEqual(f.list[2].stopTimes, [0.025]);
    f.silenceSamples();
    assert.ok(f.list.every((v) => v.stopTimes.at(-1) === 0));
  }
});
