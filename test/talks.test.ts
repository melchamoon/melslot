import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { brotliDecompressSync } from "node:zlib";
import { shotFile } from "../src/cue-shot.ts";
import { dailyLocations, isDailyPlace } from "../src/daily-stage.ts";
import { expressionFor } from "../src/expression.ts";
import { isOutingArt, pictures } from "../src/outing.ts";
import { suits } from "../src/talk-picture.ts";
import type { Beat, Talk } from "../src/talk-script.ts";
import { practiceBeat, talkPools, talks } from "../src/talks.ts";

const spoken = ({ turns, endings, practice }: Talk): Beat[] => [
  ...new Set([
    ...turns.flat(),
    ...endings.map(({ beat }) => beat),
    ...practice,
  ]),
];
const voices = (talk: Talk) =>
  spoken(talk).flatMap((beat) => [beat, ...(beat.aside ? [beat.aside] : [])]);
const pure = (text: string) => text.replaceAll(/[…！？。、\s「」]/g, "");
const count = (prefix: string) =>
  [...talkPools]
    .filter(([pool]) => pool === prefix || pool.startsWith(prefix + "."))
    .reduce((sum, [, { length }]) => sum + length, 0);

await test("場面ごとの会話は採用目標の組数を満たし、IDは場所と名前だけでできている", () => {
  for (const place of Object.keys(dailyLocations)) {
    assert(count("daily." + place) >= 35, place);
    assert(count("invite." + place) >= 22, place);
  }
  assert(count("studio") >= 50);
  assert(count("practice") + count("song") >= 50);
  // One set of replies for each player's half of the practice.
  for (const part of ["lesson", "guitarLesson"])
    assert(count("practice." + part) >= 8, part);
  assert(count("opening") >= 20);
  for (const id of talks.keys()) assert.match(id, /^[a-zA-Z0-9.-]+$/);
  let rows = 0;
  for (const name of readdirSync("src/talks"))
    rows += readFileSync("src/talks/" + name, "utf8")
      .split("\n")
      .filter((row) => row.includes(" | ") && !row.startsWith(">")).length;
  // A repeated identifier would hide one of its conversations.
  assert.equal(rows, talks.size);
});

await test("同じ台詞の会話を二度数えず、短い相づち以外は別の会話と共有しない", () => {
  const owners = new Map<string, string>();
  const whole = new Set<string>();
  for (const talk of talks.values()) {
    const words = voices(talk).map(({ text }) => pure(text));
    const all = words.join("/");
    assert(!whole.has(all), talk.id);
    whole.add(all);
    for (const text of new Set(words)) {
      if (text.length <= 6) continue;
      assert.equal(owners.get(text), undefined, talk.id + ": " + text);
      owners.set(text, talk.id);
    }
  }
});

await test("重み・枝・段階は抽選と停止操作で扱える値だけ", () => {
  for (const [pool, list] of talkPools) {
    assert(list.length > 0, pool);
    for (const { id, weight, turns, endings } of list) {
      assert(Number.isFinite(weight) && weight > 0, id);
      const invite = pool === "key" || pool.startsWith("invite");
      assert.equal(turns.length, invite ? 3 : 1, id);
      for (const beats of turns) {
        assert.equal(beats.length, 4, id);
        assert(beats.some(({ speaker }) => speaker));
      }
      if (invite) assert.equal(endings.length, 0, id);
      assert.equal(new Set(endings.map((e) => e.id)).size, endings.length);
      for (const ending of endings) {
        assert.match(ending.id, /^[a-z-]+$/);
        assert(Number.isFinite(ending.weight) && ending.weight > 0, id);
        assert.notEqual(ending.beat.text, turns[0][3].text, id);
      }
    }
  }
  for (const [pool, list] of talkPools)
    if (pool.startsWith("invite."))
      for (const tone of ["calm", "near", "hot"])
        assert(list.filter((talk) => talk.tone === tone).length >= 3, pool);
});

await test("絵の印は日常の会話だけに付き、その場所の絵を指す。どの絵にも選べる会話が15組以上ある", () => {
  for (const { id, pool, pictures: marks } of talks.values()) {
    if (!marks) continue;
    const place = pool.replace(/^daily\./, "");
    assert(isDailyPlace(place) && pool.startsWith("daily."), id);
    assert(
      marks.every((art) => isOutingArt(art, place)),
      id,
    );
    assert.equal(new Set(marks).size, marks.length, id);
    // A talk that fits every picture carries no mark.
    assert(marks.length < pictures[place].length, id);
  }
  for (const place of Object.keys(pictures).filter(isDailyPlace))
    for (const [art] of pictures[place]) {
      const stay = {
        place,
        remaining: 40,
        pending: false,
        outing: { art, next: [], remaining: 12 },
      };
      const fit = talkPools
        .get("daily." + place)!
        .filter((talk) => suits(talk, stay));
      assert(fit.length >= 15, place + " " + art + ": " + fit.length);
    }
});

await test("練習へ進む時の第3停止は、第2停止を聞いた側が返す。よく続く会話には専用のひと言がある", () => {
  const shared = new Set<string>();
  for (const [pool, list] of talkPools) {
    const invite = pool === "key" || pool.startsWith("invite");
    const room = pool.startsWith("studio");
    const own = invite ? 2 : pool === "studio.rare" ? 1 : 0;
    for (const { id, turns, endings, practice } of list) {
      assert.equal(practice.length, own, id);
      for (const [turn, beats] of turns.entries()) {
        const [, , second, third] = beats;
        const call = practiceBeat(id, turn)!;
        const { speaker } = second.aside ?? second;
        assert.equal(call.speaker, speaker === "M" ? "N" : "M", id);
        assert.match(call.text, room ? /せーの|合わせ/ : /練習/, id);
        assert.notEqual(call.text, third.text, id);
        // The words show no picture that this game would not have shown. The
        // training room always ends on the raised sticks.
        if (room) assert.equal(call.art, "count", id);
        else assert([second.art, third.art].includes(call.art), id);
        if (turn >= own) shared.add(call.text);
        else
          assert.deepEqual(call, {
            ...practice[turn],
            ...(room ? { art: "count" } : {}),
          });
      }
      for (const ending of endings)
        assert.doesNotMatch(ending.id, /^(miss|practice2?)$/, id);
    }
  }
  // One for each place, one for the training room and one for any other talk.
  assert.equal(shared.size, Object.keys(dailyLocations).length + 2);
  const scripted = new Set(
    [...talks.values()].flatMap(voices).map(({ text }) => pure(text)),
  );
  for (const text of shared) {
    assert(text.length <= 17, text);
    assert(!scripted.has(pure(text)), text);
  }
});

await test("台詞は吹き出しに収まる長さで、遊技の用語や使わない設定を語らない", () => {
  for (const talk of talks.values()) {
    for (const { text, speaker } of voices(talk)) {
      assert(!!text === !!speaker, talk.id);
      assert(text.length <= 17, talk.id + ": " + text);
      assert.doesNotMatch(
        text,
        /高確|当選|確定|期待度|レア役|チェリー|スイカ|セッション目|リプレイ|ハズレ|選曲|フォルダ|譜面|スコア|フルコン|採点|審査|オーディション|薔薇|第二音楽室の鍵/,
        talk.id,
      );
      if (!talk.id.startsWith("opening."))
        assert.doesNotMatch(text, /カラオケ|マイク/, talk.id);
    }
    for (const { aside } of spoken(talk))
      if (aside) assert(aside.text.length <= 9, talk.id + ": " + aside.text);
  }
});

await test("二人とも12種類の表情を会話で使う", () => {
  const faces = { M: new Set<string>(), N: new Set<string>() };
  for (const talk of talks.values())
    for (const { speaker, mood, text } of voices(talk))
      for (const who of ["M", "N"] as const)
        if (speaker.includes(who)) faces[who].add(mood ?? expressionFor(text));
  assert.equal(faces.M.size, 12);
  assert.equal(faces.N.size, 12);
});

await test("会話が指す絵はすべて同梱し、使わない会話の絵を残さない", () => {
  const used = new Set<string>();
  for (const talk of talks.values())
    for (const { art } of spoken(talk)) if (art) used.add(shotFile(art));
  for (const file of used) assert(existsSync("public/" + file), file);
  for (const name of readdirSync("public/assets"))
    if (name.startsWith("talk-")) assert(used.has("assets/" + name), name);
});

// The character table of a bundled WOFF2 file, which is one brotli stream.
function characters(path: string) {
  const file = readFileSync(path);
  let at = 48;
  const length = () => {
    let value = 0;
    for (;;) {
      const byte = file[at++];
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
  };
  let start = 0;
  let found = -1;
  for (let n = file.readUInt16BE(12); n; n--) {
    const flags = file[at++];
    const tag = flags & 63;
    if (tag === 63) at += 4;
    const original = length();
    // Only the outlines (10, 11) are stored transformed as version 0.
    const plain = flags >> 6 === (tag === 10 || tag === 11 ? 3 : 0);
    const stored = plain ? original : length();
    if (tag === 0) found = start;
    start += stored;
  }
  assert(found >= 0, path);
  const table = brotliDecompressSync(
    file.subarray(at, at + file.readUInt32BE(20)),
  ).subarray(found);
  const known = new Set<number>();
  for (let i = 0; i < table.readUInt16BE(2); i++) {
    const sub = table.subarray(table.readUInt32BE(8 + 8 * i));
    if (sub.readUInt16BE(0) === 12)
      for (let g = 0; g < sub.readUInt32BE(12); g++)
        for (
          let c = sub.readUInt32BE(16 + 12 * g);
          c <= sub.readUInt32BE(20 + 12 * g);
          c++
        )
          known.add(c);
    if (sub.readUInt16BE(0) !== 4) continue;
    const size = sub.readUInt16BE(6);
    for (let s = 0; s < size; s += 2)
      for (
        let c = sub.readUInt16BE(16 + size + s);
        c <= sub.readUInt16BE(14 + s) && c < 0xffff;
        c++
      )
        known.add(c);
  }
  return known;
}

await test("会話のすべての文字が、液晶と通常表示の同梱書体に入っている", () => {
  const lines = [...talks.values()].flatMap((talk) => [
    ...voices(talk),
    ...talk.turns.map((_, turn) => practiceBeat(talk.id, turn)!),
  ]);
  const text = new Set(lines.flatMap((line) => Array.from(line.text)));
  // The other scripts are short enough to check with their whole source.
  for (const name of ["night-park", "st-voices", "play-lines"])
    for (const c of readFileSync("src/" + name + ".ts", "utf8"))
      if (c.trim()) text.add(c);
  for (const font of ["rocknroll", "noto-sans-jp"]) {
    const known = characters("public/fonts/" + font + ".woff2");
    const missing = [...text].filter((c) => !known.has(c.codePointAt(0)!));
    assert.equal(missing.join(""), "", font);
  }
});
