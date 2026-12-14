import assert from "node:assert/strict";
import test from "node:test";
import { sessionRoom } from "../src/session-shot.ts";

await test("セッションの背景は通常・超・和楽器で分かれ、他の場面には載せない", () => {
  for (const mode of ["normal", "rush", "bonus", "legend"] as const)
    assert.equal(sessionRoom({ mode, high: true }), null);
  for (const [mode, high, room] of [
    ["cz", false, "studio"],
    ["cz", true, "high"],
    ["extra", false, "paper"],
    ["extra", true, "paper"],
  ] as const)
    assert.equal(sessionRoom({ mode, high }), room);
});
