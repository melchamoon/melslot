import assert from "node:assert/strict";
import { test } from "node:test";
import { idle } from "../src/gl-idle.ts";

/** A driver that reports each fence after so many looks. */
function driver(delays: number[]) {
  let left = 0;
  const seen = { fences: 0, deleted: 0, lost: false };
  const gl = {
    SIGNALED: 37145,
    SYNC_GPU_COMMANDS_COMPLETE: 37143,
    SYNC_STATUS: 37140,
    fenceSync: () => {
      left = delays[seen.fences++] ?? 1;
      return {} as WebGLSync;
    },
    flush() {},
    getSyncParameter: () => (--left <= 0 ? 37145 : 37144),
    deleteSync() {
      seen.deleted++;
    },
    isContextLost: () => seen.lost,
  } as const;
  return { gl, seen };
}
const now = () => Promise.resolve();

void test("描画が混んでいる間は待ち、すぐ返事が来る状態が続いたら終わる", async () => {
  const { gl, seen } = driver([40, 2, 1, 12, 2, 1, 3, 2]);
  await idle(gl, now);
  assert.deepEqual([seen.fences, seen.deleted], [8, 8]);
});

void test("空いていれば4回の確認で終わる", async () => {
  const { gl, seen } = driver([1]);
  await idle(gl, now);
  assert.equal(seen.fences, 4);
});

void test("返事が来ない端末でも約10秒で待つのをやめる", async () => {
  const { gl, seen } = driver([Infinity]);
  let turns = 0;
  await idle(gl, () => Promise.resolve(turns++));
  assert.deepEqual([turns, seen.deleted], [600, 1]);
});

void test("描画を失ったら待つのをやめる", async () => {
  const { gl, seen } = driver([Infinity]);
  let turns = 0;
  await idle(gl, () => {
    if (++turns === 5) seen.lost = true;
    return Promise.resolve();
  });
  assert.equal(turns, 5);
});
