import assert from "node:assert/strict";
import test from "node:test";
import { initial } from "../src/engine/game.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

await test("セッション目の役名は履歴だけに残して、液晶には戻さない", () => {
  for (const label of ["弱セッション目", "強セッション目"]) {
    const s = initial();
    s.message = label;
    s.history = [{ g: 0, diff: 0, label }];
    const saved = readTransfer(
      writeTransfer({ s, levels: { fx: 1, music: 1 }, sound: false }),
    );
    assert.equal(saved.s.message, "");
    assert.equal(saved.s.history[0].label, label);
  }
});
