import assert from "node:assert/strict";
import test from "node:test";
import { awardForClip } from "../src/audio.ts";
import { accents, chimeNotes } from "../src/chime-notes.ts";

await test("ボーナスのプレビューだけが旧告知音を使い、セッションや通常の演奏には重ねない", () => {
  for (const clip of [
    "bonus",
    "double",
    "episode",
    "blue",
    "premium",
    "countdown",
  ]) {
    assert.equal(awardForClip(clip), "bonus", clip);
  }
  for (const clip of [
    "",
    "session",
    "live",
    "legend",
    "downbeat",
    "encore",
    "duo",
    "drum",
    "guitar",
    "replay",
  ]) {
    assert.equal(awardForClip(clip), null, clip);
  }
});

await test("先バレ・一発告知・セッションは汎用の2音にも置き換えない", () => {
  for (const cue of ["headsUp", "victory", "session", "unknown"]) {
    assert.equal(awardForClip(cue), null);
    assert.deepEqual(chimeNotes(cue), []);
    assert.equal(accents.has(cue), false);
  }
  assert.deepEqual(chimeNotes("bet"), [1318, 1568, 1760]);
  for (const id of [
    "bell",
    "cherry",
    "melon",
    "skillUp",
    "fullCombo",
    "excellent",
    "blueGain",
  ])
    assert.deepEqual(chimeNotes(id), []);
  assert.deepEqual(chimeNotes("on"), [660, 880]);
  assert.ok(accents.has("encore"));
});
