import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test, { type TestContext } from "node:test";
import { bonusFiles } from "../tools/bonus-files.ts";
import { deflateSync, inflateSync } from "node:zlib";
import {
  type BonusMusic,
  bonusTracks,
  isBonusMusic,
  bonusRate,
  clearBonusTrack,
  loadBonusTrack,
  readBonusRecording,
} from "../src/bonus-track.ts";

const variants = [
  {
    mode: "originalBonus",
    archive: "bonus.encore",
    title: "最高のスリルを抱きしめて",
    bpm: 155,
    duration: 180.819542,
    size: 4347439,
    hash: "779ceec63a21e8aec953b9da456008b94310cb76d2a05d0744468d9a9e20227a",
  },
  {
    mode: "singleBonus",
    archive: "bonus-single.encore",
    title: "明日を照らそう",
    bpm: 120,
    duration: 181.550958,
    size: 4364993,
    hash: "d196dfb8d8c96efa1afc5e159d247cae1416efc278465aad176c885c99bd6e2d",
  },
  {
    mode: "blueBonus",
    archive: "bonus-blue.encore",
    title: "空へ解き放て",
    bpm: 155,
    duration: 182.047292,
    size: 4376905,
    hash: "ad2a981054fac9d9f98f4ed3ded230ad9fa2a39db7f834076a2905f4b35f8beb",
  },
  {
    mode: "driveBonus",
    archive: "dual-drive.encore",
    title: "The BigFour",
    bpm: 165,
    duration: 107.598367,
    size: 2580680,
    hash: "bb5aa19eae4a03643e27dfa2ccdd945da23896be7e6b2afc7a7ab76d26503a47",
  },
  {
    mode: "prologueBonus",
    archive: "bonus-prologue.encore",
    title: "終焉の薔薇",
    bpm: 145,
    duration: 167.314286,
    size: 4015542,
    hash: "5d27f97ee2d02df850ba56cc21a406aad18f26caf82fe5d3f305ef569c895541",
  },
] as const;
const files = new Map<BonusMusic, Buffer<ArrayBuffer>>();
for (const { archive, mode } of variants)
  files.set(
    mode,
    await readFile(new URL("../assets/" + archive, import.meta.url)),
  );
const file = files.get("originalBonus")!;
const bytes = Uint8Array.from(file).buffer;

await test("5曲のMBG1はそれぞれ原音MP3の全バイトと曲名・テンポを保持する", async () => {
  assert.equal(bonusRate, 44100);
  assert.equal(bonusTracks.originalBonus.bpm, 155);
  assert.equal(bonusTracks.originalBonus.title, "最高のスリルを抱きしめて");
  assert.equal(bonusTracks.originalBonus.duration, 180.819542);
  assert.equal(Object.keys(bonusTracks).length, variants.length);
  for (const { mode, title, bpm, duration, size, hash, archive } of variants) {
    assert.ok(isBonusMusic(mode));
    assert.deepEqual(bonusTracks[mode], {
      title,
      bpm,
      duration,
      archive,
      gain: mode === "driveBonus" ? 0.39 : 0.69,
    });
    const album = files.get(mode)!;
    const raw = await readBonusRecording(Uint8Array.from(album).buffer, mode);
    assert.equal(raw.byteLength, size);
    assert.equal(
      createHash("sha256").update(new Uint8Array(raw)).digest("hex"),
      hash,
    );
    assert.equal(album.includes(Buffer.from(raw)), false);
  }
  for (const name of ["bonus", "blue", "toString", "__proto__"])
    assert.equal(isBonusMusic(name), false);
  // Even two 155 BPM tracks cannot be substituted for each other.
  await assert.rejects(readBonusRecording(bytes, "blueBonus"), /metadata/);
});

await test("切れたパックや、曲名・再生条件が合わないパックはデコードしない", async () => {
  await assert.rejects(readBonusRecording(bytes.slice(0, 1024)));
  const plain = inflateSync(file);
  for (const offset of [0, 4, 6, 8, 12, 16]) {
    const damaged = Buffer.from(plain);
    damaged[offset] ^= 1;
    const modified = deflateSync(damaged, { level: 0 });
    await assert.rejects(
      readBonusRecording(Uint8Array.from(modified).buffer),
      /bonus track/,
    );
  }
});

await test("読込失敗は停止ごとに繰り返さず、オンライン復帰とボーナス終了で解放する", async (t) => {
  const events = new EventTarget();
  const request = t.mock.method(globalThis, "fetch", () =>
    Promise.resolve(new Response(null, { status: 503 })),
  );
  Object.assign(globalThis, {
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  });
  t.after(() => {
    clearBonusTrack();
    Reflect.deleteProperty(globalThis, "addEventListener");
    Reflect.deleteProperty(globalThis, "removeEventListener");
  });
  const first = loadBonusTrack();
  assert.equal(first, loadBonusTrack());
  await assert.rejects(first, /unavailable/);
  assert.equal(first, loadBonusTrack());
  assert.equal(request.mock.callCount(), 1);
  events.dispatchEvent(new Event("online"));
  const second = loadBonusTrack();
  assert.notEqual(second, first);
  await assert.rejects(second, /unavailable/);
  clearBonusTrack();
  const third = loadBonusTrack();
  assert.notEqual(second, third);
  await assert.rejects(third, /unavailable/);
  assert.equal(request.mock.callCount(), 3);
});

await test("公開キャッシュと単体版はパス順・ファイル名に依存せず5曲を復元し、欠落・上書き・未知のパックを拒む", () => {
  const { originalBonus, singleBonus, blueBonus, driveBonus, prologueBonus } =
    bonusTracks;
  const paths = [
    "assets/bonus-blue-short.encore",
    "assets/other.encore",
    "assets/bonus-id.encore",
    "assets/duet-id.encore",
    "assets/opening-id.encore",
  ];
  const source = new Map(
    variants.map(
      ({ mode, archive }) => ["assets/" + archive, files.get(mode)!] as const,
    ),
  );
  for (const [i, { mode }] of variants.entries())
    source.set("dist/" + paths[i], files.get(mode)!);
  const read = (path: string) => source.get(path.replaceAll("\\", "/"))!;
  const packed = bonusFiles(["index.html", ...paths.toReversed()], read);
  assert.equal(packed.get(paths[0]), originalBonus.archive);
  assert.equal(packed.get(paths[1]), singleBonus.archive);
  assert.equal(packed.get(paths[2]), blueBonus.archive);
  assert.equal(packed.get(paths[3]), driveBonus.archive);
  assert.equal(packed.get(paths[4]), prologueBonus.archive);
  assert.throws(
    () =>
      bonusFiles(
        paths.filter((_, i) => i !== 3),
        read,
      ),
    /dual-drive\.encore/,
  );
  assert.throws(() => bonusFiles(paths.slice(1), read), /bonus\.encore/);
  source.set("dist/" + paths[1], files.get("originalBonus")!);
  assert.throws(() => bonusFiles(paths, read), /重複/);
  source.set("dist/" + paths[1], Buffer.from("damaged"));
  assert.throws(() => bonusFiles(paths, read), /不明/);
});

function fixture(
  t: TestContext,
  decode: (mode: BonusMusic) => Promise<number | void> = () =>
    Promise.resolve(),
) {
  const calls: string[] = [];
  const decoded: BonusMusic[] = [];
  const events = new EventTarget();
  // Return only decoder metadata. No AudioContext, sound device or source MP3 is needed.
  class Decoder {
    async decodeAudioData(data: ArrayBuffer) {
      const track = variants.find(({ size }) => size === data.byteLength);
      assert.ok(track);
      decoded.push(track.mode);
      const duration = (await decode(track.mode)) ?? track.duration;
      return { numberOfChannels: 2, duration };
    }
  }
  Object.assign(globalThis, {
    OfflineAudioContext: Decoder,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  });
  t.after(() => {
    clearBonusTrack();
    for (const name of [
      "OfflineAudioContext",
      "addEventListener",
      "removeEventListener",
      "melslotFiles",
    ])
      Reflect.deleteProperty(globalThis, name);
  });
  t.mock.method(globalThis, "fetch", (url: string, options: RequestInit) => {
    assert.ok(options.signal && !options.signal.aborted);
    calls.push(url);
    const match = variants.find(({ archive }) => url.endsWith("/" + archive));
    assert.ok(match, url);
    return Promise.resolve(new Response(files.get(match.mode)));
  });
  return { calls, decoded, events };
}

await test("各曲の個別URLと単体版のBlobを使い分け、同じ曲のみを再利用する", async (t) => {
  const { calls, decoded } = fixture(t);
  for (const offline of [false, true]) {
    if (offline)
      globalThis.melslotFiles = Object.fromEntries(
        variants.map(({ archive }) => [archive, "blob:test/" + archive]),
      );
    for (const { mode, duration, archive } of variants) {
      const ready = loadBonusTrack(mode);
      assert.equal(ready, loadBonusTrack(mode));
      assert.equal((await ready).duration, duration);
      assert.equal(ready, loadBonusTrack(mode));
      assert.equal(
        calls.at(-1),
        offline
          ? "blob:test/" + archive
          : new URL("../assets/" + archive, import.meta.url).href,
      );
    }
  }
  assert.deepEqual(
    decoded,
    [...variants, ...variants].map(({ mode }) => mode),
  );
  assert.equal(calls.length, decoded.length);
});

await test("DUAL DRIVEは実デコード長を使い、短い音源を許容するために閾値を広げない", async (t) => {
  // The bitrate estimate is 107.442583 s. The source has 4119 MPEG-1
  // Layer III frames; Chromium, WebKit and Firefox all decode 1152 samples per frame.
  const decoded = (4119 * 1152) / bonusRate;
  let seconds = decoded;
  fixture(t, () => Promise.resolve(seconds));
  assert.equal((await loadBonusTrack("driveBonus")).duration, decoded);
  for (const invalid of [107.442583, decoded + 0.151, NaN]) {
    clearBonusTrack();
    seconds = invalid;
    await assert.rejects(
      loadBonusTrack("driveBonus"),
      /incomplete bonus track/,
    );
  }
});

function gate() {
  let finish!: () => void;
  const wait = new Promise<void>((resolve) => {
    finish = resolve;
  });
  return { wait, finish };
}

await test("デコード中に次々と切り替えても重ねず、古い失敗とオンライン復帰で新曲を破棄しない", async (t) => {
  const entered = gate();
  const release = gate();
  const { decoded, calls, events } = fixture(t, async (mode) => {
    if (mode !== "singleBonus") return;
    entered.finish();
    await release.wait;
    throw Error("late decoder failure");
  });
  const first = loadBonusTrack("singleBonus");
  await entered.wait;
  const skipped = loadBonusTrack("originalBonus");
  const newest = loadBonusTrack("blueBonus");
  const stale = Promise.all(
    [first, skipped].map((track) =>
      assert.rejects(track, { name: "AbortError" }),
    ),
  );
  await Promise.resolve();
  assert.equal(calls.length, 1);
  assert.deepEqual(decoded, ["singleBonus"]);
  release.finish();
  await stale;
  assert.equal((await newest).duration, bonusTracks.blueBonus.duration);
  events.dispatchEvent(new Event("online"));
  assert.equal(newest, loadBonusTrack("blueBonus"));
  assert.deepEqual(decoded, ["singleBonus", "blueBonus"]);
  assert.equal(calls.length, 2);
});

await test("曲を切り替えると進行中の取得を中止し、終了すると同曲でも新たに取得する", async (t) => {
  const started = gate();
  let signal: AbortSignal | undefined;
  const request = t.mock.method(
    globalThis,
    "fetch",
    (_url: string, options: RequestInit) => {
      signal = options.signal!;
      started.finish();
      return new Promise<Response>((_resolve, reject) => {
        options.signal!.addEventListener(
          "abort",
          () => reject(new Error("stale request")),
          { once: true },
        );
      });
    },
  );
  t.after(clearBonusTrack);
  const song = loadBonusTrack("singleBonus");
  await started.wait;
  const next = loadBonusTrack("blueBonus");
  assert.equal(signal?.aborted, true);
  await assert.rejects(song, { name: "AbortError" });
  assert.equal(request.mock.callCount(), 2);
  clearBonusTrack();
  await assert.rejects(next, { name: "AbortError" });
  const again = loadBonusTrack("blueBonus");
  assert.notEqual(again, next);
  await Promise.resolve();
  assert.equal(request.mock.callCount(), 3);
  clearBonusTrack();
  await assert.rejects(again, { name: "AbortError" });
});
