import assert from "node:assert/strict";
import { test } from "node:test";
import { staleCabinet } from "../tools/cabinet-view.ts";

await test("筐体の画像は現在のモデルから描いたもの", () => {
  // Run python3 tools/cabinet/render.py after changing the model.
  assert.deepEqual(staleCabinet(), []);
});
