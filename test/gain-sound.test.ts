import assert from "node:assert/strict";
import test from "node:test";
import { cabinetPlayer } from "../src/samples.ts";

await test("上乗せの音は両方の読込を待ち、遅れても同じ第3停止の0.5秒後に結果を鳴らす", async () => {
  for (const cancel of [false, true]) {
    let now = 0;
    const played: [string, number, number][] = [];
    const player = cabinetPlayer<{ duration: number; name: string }, null>(
      async (receive) => {
        receive("overlayResultLargeB", {
          level: 0.13,
          buffer: { duration: 5, name: "result" },
        });
        await Promise.resolve();
        receive("overlayIntroCHalf", {
          level: 0.13,
          buffer: { duration: 2, name: "intro" },
        });
      },
      (_, { buffer }, offset, delay) => {
        played.push([buffer.name, offset, delay]);
        return () => {};
      },
      () => now,
    );
    player.playGainSound("overlayResultLargeB", null);
    assert.deepEqual(played, []);
    if (cancel) player.silenceSamples();
    now = 125;
    await Promise.resolve();
    assert.deepEqual(
      played,
      cancel
        ? []
        : [
            ["intro", 0.125, 0],
            ["result", 0, 0.375],
          ],
    );
  }
});
