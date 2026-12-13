import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { concertOrder, maps, type ConcertShot } from "../src/concert-map.ts";
import {
  followSpots,
  gameOnStage,
  instrument,
  lastBeat,
  reflection,
  type LastBeat,
} from "../src/st-last.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";

const phases = ["intro", "main", "st"] as const;
function read(state: GameState) {
  const view = displayedScene(state);
  return lastBeat(
    view.phase,
    gameOnStage(view),
    view.spin?.stopped.length ?? 3,
  );
}

await test("3区間とも残り3回のレバーから。停止・手動BETだけでは次の段階へ進まない", () => {
  for (const phase of phases) {
    const s: GameState = {
      ...initial(),
      mode: "rush",
      phase,
      left: 4,
      games: 82,
      track: "guitar",
    };
    assert(!read(s));
    for (const stage of [undefined, "hush", "gather", "last"]) {
      assert(start(s, "miss", () => 0.98));
      assert.equal(read(s)?.stage, stage);
      assert(stop(s, 2));
      assert.equal(read(s)?.stage, stage);
      assert(stop(s, 0));
      const before = beforeSettlement(s);
      assert(stop(s, 1));
      holdScene(s, before);
      const settled = read(s);
      assert.equal(settled?.stage, stage);
      if (stage) assert.equal(settled?.beat, "rest");
      assert(maxBet(s));
      assert.deepEqual(read(s), settled);
    }
    assert(start(s, "miss", () => 0.98));
    // The cabinet retires the previous projected screen on a successful lever.
    delete s.scene;
    assert(!read(s));
  }
});

await test("停止順・成立役・ストーリーの当否で光の位置やテンポを変えない", () => {
  for (const phase of phases)
    for (const left of [4, 3, 2, 1]) {
      for (const role of [
        "miss",
        "bell",
        "replay",
        "melon",
        "cherry",
        "strong",
      ] as const)
        for (const roll of [0.01, 0.98]) {
          const s: GameState = {
            ...initial(),
            mode: "rush",
            phase,
            track: "drum",
            games: 92,
            left,
          };
          assert(start(s, role, () => roll));
          const order = roll < 0.5 ? [2, 1, 0] : [1, 0, 2];
          for (const [n, key] of order.entries()) {
            assert.deepEqual(read(s), lastBeat(phase, left, n));
            const before = beforeSettlement(s);
            assert(stop(s, key));
            if (n === 2) holdScene(s, before);
          }
          assert.deepEqual(read(s), lastBeat(phase, left, 3));
        }
    }
});

await test("初回とアンコールの最後だけ弦・シンバルを往復。復元した同じ停止は光らない", () => {
  assert.equal(lastBeat("", 2, 0), undefined);
  for (const phase of phases)
    for (const left of [3, 2, 1]) {
      const cues = [0, 1, 2, 3].map((n) => lastBeat(phase, left, n)!);
      const expected =
        phase !== "main" && left === 1
          ? ["up", "down", undefined]
          : [undefined, undefined, undefined];
      assert.deepEqual(
        cues.slice(1).map((cue, i) => reflection(cues[i], cue)),
        expected,
      );
      for (const cue of cues) {
        assert(!reflection(undefined, cue));
        assert(!reflection(cue, cue));
      }
      assert(!reflection(lastBeat(phase, 2, 0), cues[1]));
    }
});

function edge(shot: ConcertShot, cue: LastBeat) {
  return followSpots(shot, cue).map(
    ({ originX, height, tilt }) => originX + height * Math.tan(tilt),
  );
}
await test("全8枚のスポットは各灯体から楽器に収束し、目と口を避ける。前半のみ足元から上へ", () => {
  const seen = new Set([
    ...concertOrder("drum", false),
    ...concertOrder("guitar", false),
    ...concertOrder("drum", true),
  ]);
  assert.equal(seen.size, Object.keys(maps).length);
  for (const name of seen) {
    const { x, y, trace } = instrument(name);
    assert.match(trace, /^M/);
    for (const [fx, fy, rx, ry] of maps[name].faces)
      assert(((x - fx) / rx) ** 2 + ((y - fy) / ry) ** 2 > 1, name);
    const pass = followSpots(name, lastBeat("main", 1, 2)!);
    assert(pass.every(({ originY }) => originY === 648));
    const end = lastBeat("st", 1, 2)!;
    for (const [i, spot] of followSpots(name, end).entries()) {
      const [lx, ly] = maps[name].lamps[i];
      assert.equal(spot.originY, ly);
      assert.equal(spot.originX, lx);
      assert.equal(spot.height + ly, y);
      assert(Math.abs(edge(name, end)[i] - x) < 0.001, name);
    }
    let gap = 1152;
    for (const remaining of [3, 2, 1]) {
      for (const stopped of [0, 1, 2]) {
        const [a, b] = edge(name, lastBeat("intro", remaining, stopped)!);
        assert(b - a < gap, name);
        gap = b - a;
      }
    }
  }
});
