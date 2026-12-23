import assert from "node:assert/strict";
import test from "node:test";
import { accents, chimeNotes } from "../src/chime-notes.ts";

await test("先バレ・一発告知・セッションは汎用の2音にも置き換えない", () => {
  for (const cue of ["headsUp", "victory", "session", "bet", "unknown"]) {
    assert.deepEqual(chimeNotes(cue), []);
    assert.equal(accents.has(cue), false);
  }
  for (const id of [
    "bell",
    "cherry",
    "melon",
    "skillUp",
    "fullCombo",
    "excellent",
  ])
    assert.deepEqual(chimeNotes(id), []);
  assert.deepEqual(chimeNotes("on"), [660, 880]);
  assert.ok(accents.has("encore"));
});
