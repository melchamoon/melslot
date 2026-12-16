import assert from "node:assert/strict";
import test from "node:test";
import { blueCounter, skyIntroMs, travelMs } from "../src/blue-collect.ts";

function monitor() {
  const events: string[] = [];
  const counter = blueCounter(({ total, gain, phase }) =>
    events.push([phase, total, gain].join("/")),
  );
  return { events, counter };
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
  counter.show(800);
  t.mock.timers.tick(skyIntroMs);
  assert.deepEqual(events.slice(4), [
    "intro/500/300",
    "flight/500/300",
    "still/800/",
  ]);
});

await test("SKY BONUSは静止設定とメニューで上乗せを確定し、追加の演出を再生しない", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { events, counter } = monitor();
  counter.showSky(350, 50, false);
  assert.equal(counter.advanceSky(false), true);
  counter.showSky(400, 50, true);
  counter.advanceSky(true);
  counter.settle();
  t.mock.timers.tick(skyIntroMs + travelMs);
  assert.deepEqual(events, [
    "reveal/300/50",
    "still/350/",
    "intro/350/50",
    "flight/350/50",
    "still/400/",
  ]);
});
