import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { deflateSync, inflateSync } from "node:zlib";
import {
  bonusBpm,
  bonusDuration,
  bonusRate,
  bonusTitle,
  clearBonusTrack,
  loadBonusTrack,
  readBonusRecording,
} from "../src/bonus-track.ts";

const file = await readFile(new URL("../assets/bonus.encore", import.meta.url));
const bytes = Uint8Array.from(file).buffer;

await test("ボーナス用の曲を再エンコードせずに復元し、原音の照合値と一致する", async () => {
  const raw = await readBonusRecording(bytes);
  assert.equal(raw.byteLength, 4347439);
  assert.equal(
    createHash("sha256").update(new Uint8Array(raw)).digest("hex"),
    "779ceec63a21e8aec953b9da456008b94310cb76d2a05d0744468d9a9e20227a",
  );
  assert.equal(file.includes(Buffer.from(raw)), false);
  assert.equal(bonusTitle, "最高のスリルを抱きしめて");
  assert.equal(bonusRate, 44100);
  assert.equal(bonusBpm, 155);
  assert.equal(bonusDuration, 180.819542);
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
