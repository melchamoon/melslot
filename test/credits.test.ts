import assert from "node:assert/strict";
import test from "node:test";
import { bonusCredit, credits } from "../src/credits.ts";

await test("メニューと単体HTMLでボーナス4曲を同じ用途・曲名で案内する", () => {
  const expected = [
    "赤7シングル　明日を照らそう",
    "青7　空へ解き放て",
    "赤7ダブル・DUAL BONUS　最高のスリルを抱きしめて",
    "プロローグBONUS　終焉の薔薇",
  ];
  assert.deepEqual(bonusCredit.split("\n"), expected);
  const section = credits().match(
    /<strong>ボーナス中の楽曲<\/strong>(.*?)<\/div>/,
  )?.[1];
  assert(section);
  assert.deepEqual(
    Array.from(section.matchAll(/<span>([^<]+)<\/span>/g), (song) => song[1]),
    expected,
  );
  assert.doesNotMatch(section, /href=|Senses Circuit|The BigFour/);
  const credited = credits().match(
    /<strong>BGM：hitoshi by Senses Circuit<\/strong>(.*?)<\/div>/,
  )?.[1];
  assert(credited);
  assert.match(
    credited,
    /href="https:\/\/www\.senses-circuit\.com\/sounds\/bgm\/the-big-four\/"[^>]*><span>DUAL DRIVE　The BigFour<\/span>/,
  );
  assert.equal(credits().split("The BigFour").length, 2);
});
