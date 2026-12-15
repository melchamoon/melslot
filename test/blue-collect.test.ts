import assert from "node:assert/strict";
import test from "node:test";
import { blueCounter, skyIntroMs, travelMs } from "../src/blue-collect.ts";

function monitor() {
  const events: string[] = [];
  const counter = blueCounter(({ total, gain, phase }) =>
    events.push([phase, total, gain].join("/")),
  );
  return { events, counter, decision: () => events.push("sound") };
}

await test("SKY BONUSのTOTALには次のレバーで上乗せ枚数が到着する", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { events, counter } = monitor();
  counter.showSky(500, 200, true);
  t.mock.timers.tick(skyIntroMs - 1);
  assert.deepEqual(events, ["intro/300/200"]);
  t.mock.timers.tick(1);
  assert.deepEqual(events, ["intro/300/200", "reveal/300/200"]);
  assert.equal(counter.advanceSky(true), true);
  t.mock.timers.tick(travelMs - 1);
  assert.equal(counter.advanceSky(true), true);
  assert.deepEqual(events.slice(2), ["flight/300/200"]);
  t.mock.timers.tick(1);
  assert.equal(events.at(-1), "arrival/500/");
  counter.showSky(800, 300, true);
  assert.equal(counter.advanceSky(true), true);
  counter.show(800, undefined, false);
  t.mock.timers.tick(skyIntroMs);
  assert.deepEqual(events.slice(4), [
    "intro/500/300",
    "flight/500/300",
    "still/800/",
  ]);
});

await test("青7は加算の表示中は元の合計。到着と同時に合計を更新し最終音だけ1回", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { events, counter, decision } = monitor();
  let total = 300;
  for (const gain of [5, 10, 25, 50]) {
    counter.show(total + gain, gain, true, gain === 50 ? decision : undefined);
    t.mock.timers.tick(439);
    assert.deepEqual(events.splice(0), ["flight/" + total + "/" + gain]);
    total += gain;
    t.mock.timers.tick(1);
    assert.equal(events.shift(), "arrival/" + total + "/");
    if (gain === 50) assert.equal(events.shift(), "sound");
    assert.deepEqual(events, []);
  }
  counter.pay();
  t.mock.timers.tick(2000);
  assert.equal(total, 390);
  assert.deepEqual(events, []);
});

await test("青7を連打しても直前までの合計から表示。次ゲームに古い演出が残らない", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { events, counter } = monitor();
  for (const total of [5, 10, 15, 20, 25]) {
    counter.show(total, 5, true);
    t.mock.timers.tick(80);
  }
  t.mock.timers.tick(359);
  assert.deepEqual(events, [
    "flight/0/5",
    "flight/5/5",
    "flight/10/5",
    "flight/15/5",
    "flight/20/5",
  ]);
  t.mock.timers.tick(1);
  assert.equal(events.at(-1), "arrival/25/");
  assert.equal(events.length, 6);
});

await test("最終停止の吸収より先に払い出しレバーを受けても確定音はその時点で一度だけ", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { events, counter, decision } = monitor();
  counter.show(390, 50, true, decision);
  t.mock.timers.tick(25);
  counter.pay();
  assert.deepEqual(events, ["flight/340/50", "still/390/", "sound"]);
  counter.pay();
  counter.show(undefined, undefined, false);
  t.mock.timers.tick(1000);
  assert.deepEqual(events.slice(3), ["still//"]);
});

await test("動き軽減時は静止で即時確定。復元・加算前・ゼロには演出や発音なし", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { events, counter, decision } = monitor();
  counter.show(390, 50, false, decision);
  counter.show(390, undefined, false);
  counter.show(0, 0, true, decision);
  counter.show(undefined, undefined, true, decision);
  t.mock.timers.tick(1000);
  assert.deepEqual(events, [
    "still/390/50",
    "sound",
    "still/390/",
    "still/0/0",
    "still//",
  ]);
});

await test("メニュー・非表示・別タブ復帰・途中消音で確定音を後から鳴らさない", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { events, counter, decision } = monitor();
  counter.show(400, 50, true, decision);
  counter.settle();
  counter.settle();
  assert.deepEqual(events.splice(0), ["flight/350/50", "still/400/"]);
  counter.show(400, 50, true, decision);
  counter.show(410, undefined, false);
  t.mock.timers.tick(600);
  assert.deepEqual(events.splice(0), ["flight/350/50", "still/410/"]);
  counter.show(450, 40, true, decision);
  counter.mute();
  t.mock.timers.tick(600);
  assert.deepEqual(events, ["flight/410/40", "arrival/450/"]);
});
