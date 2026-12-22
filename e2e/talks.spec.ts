import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { talks } from "../src/talks.ts";
import { openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { fixTalks, talkRolls } from "./talks.ts";

const lyric = ".lcd > .lyric";
const shot = ".lcd > #cueShot";
const aside = ".lcd > #aside";
const lever = (page: Page) => page.keyboard.press("Space");
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);

async function open(page: Page, patch: Partial<GameState> = {}) {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.evaluate(
    (s) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false, levels: {} }),
      ),
    {
      ...initial({ place: "diner", remaining: 40, pending: false }),
      games: 9,
      since: 9,
      ...patch,
    },
  );
  await page.reload();
}
async function line(page: Page, actor: string, text: string, art?: string) {
  await expect(page.locator(lyric)).toHaveText(text);
  await expect(page.locator(lyric)).toHaveAttribute("data-actor", actor);
  if (art) await expect(page.locator(shot)).toHaveAttribute("data-art", art);
  else await expect(page.locator(shot)).toHaveCount(0);
}
const quiet = (page: Page) =>
  page.locator(".lcd").evaluate((lcd) => {
    const { length } = lcd.querySelectorAll(
      "#cueShot[data-arrive], #aside[data-arrive]",
    );
    const moving = [
      ...lcd.querySelectorAll("#cueShot, #aside, .lyric"),
    ].flatMap((el) => el.getAnimations({ subtree: true }));
    return length + moving.length;
  });

test("ポテト泥棒は本番のレバーで選ばれ、停止ごとに台詞と2枚の絵が進む。どの段階の再読込も同じ画面", async ({
  page,
}) => {
  await fixTalks(page, talkRolls("diner.potato"));
  await open(page);
  await lever(page);
  const steps = [
    ["M", "ナギ、ちょっとあっち見て！", "potato-reach"],
    ["N", "……。", "potato-reach"],
    ["M", "……。", "potato-caught"],
    ["N", "普通に一個ちょうだいって言えば？", "potato-caught"],
  ] as const;
  for (const [n, step] of steps.entries()) {
    if (n) await page.keyboard.press(String(n));
    await line(page, step[0], step[1], step[2]);
    const { talk, ...rest } = { ...(await saved(page)).spin };
    if (n < 3) expect(talk).toEqual({ id: "diner.potato" });
    else expect(rest).toEqual({});
    const { talks: history } = await saved(page);
    expect(history).toEqual({ recent: ["diner.potato"], last: 9 });
    await page.reload();
    await line(page, step[0], step[1], step[2]);
    expect(await quiet(page)).toBe(0);
    expect((await saved(page)).talks).toEqual(history);
  }
  await expect(page.locator(aside)).toBeEmpty();
  await page.keyboard.press("b");
  await line(page, "N", steps[3][1], "potato-caught");
  await lever(page);
  await line(page, "", "");
});

test("別オチのひと言は追加操作なしで出て、再読込では動かず、次のレバーですぐに片付く", async ({
  page,
}) => {
  await fixTalks(page, talkRolls("diner.potato", 0.9));
  await open(page);
  await lever(page);
  expect((await saved(page)).spin?.talk).toEqual({
    id: "diner.potato",
    ending: "all",
  });
  for (const key of "123") await page.keyboard.press(key);
  await line(page, "N", "……もう全部食べていいよ。", "potato-caught");
  await expect(page.locator(aside)).toHaveText("やったー！");
  await page.reload();
  await expect(page.locator(aside)).toHaveText("やったー！");
  expect(await quiet(page)).toBe(0);
  await page.keyboard.press("b");
  await lever(page);
  await line(page, "", "");
  await expect(page.locator(aside)).toBeEmpty();
});

test("逆ポテト泥棒と、ライブで拾い直すポテトは、同じ操作で出て再読込でも同じ", async ({
  page,
}) => {
  const turn = talks.get("diner.potato-turn")!;
  await fixTalks(page, talkRolls(turn.id));
  await open(page);
  await lever(page);
  for (const [n, beat] of turn.turns[0].entries()) {
    if (n) await page.keyboard.press(String(n));
    await line(page, beat.speaker, beat.text, beat.art);
    await page.reload();
    await line(page, beat.speaker, beat.text, beat.art);
  }
  // The live calls are rehearsed on a copy of the cabinet.
  const before = await saved(page);
  const call = talks.get("live.fries")!;
  await openDebug(page, "draw");
  await page.locator("#drawTalks > summary").click();
  await page.fill("#talkSearch", call.id);
  await expect(page.locator("#talkChoice option")).toHaveCount(1);
  await page.click("#stepTalk");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const [n, beat] of call.turns[0].entries()) {
    if (n) await page.keyboard.press(String(n));
    await expect(page.locator(".spinning")).toHaveCount(3 - n);
    await expect(page.locator(lyric)).toHaveText(beat.text);
  }
  expect(await saved(page)).toEqual(before);
});

test("早打ちでは最後の台詞だけを残し、遅れて届いた絵を次のゲームに出さない", async ({
  page,
}) => {
  let deliver!: () => void;
  const pending = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  await page.route("**/assets/talk-potato-*.jpg", async (route) => {
    await pending;
    await route.continue();
  });
  await fixTalks(page, talkRolls("diner.potato"));
  try {
    await open(page);
    await page.evaluate(() => {
      for (const code of ["Space", "Digit3", "Digit2", "Digit1"]) {
        const key = code === "Space" ? " " : code.slice(5);
        for (const type of ["keydown", "keyup"])
          document.dispatchEvent(
            new KeyboardEvent(type, { key, code, bubbles: true }),
          );
      }
    });
    await expect(page.locator(".spinning")).toHaveCount(0);
    await line(page, "N", "普通に一個ちょうだいって言えば？");
    await page.keyboard.press("b");
    await lever(page);
    await line(page, "", "");
  } finally {
    deliver();
  }
  await page.evaluate(async () => {
    for (const name of ["reach", "caught"]) {
      const late = new Image();
      late.src = new URL(
        "assets/talk-potato-" + name + ".jpg",
        document.baseURI,
      ).href;
      await late.decode();
    }
  });
  await line(page, "", "");
});

test("デバッグの会話再生は台の保存内容を変えず、停止ごとの確認・通常速度・予約が同じ台詞になる", async ({
  page,
}) => {
  await open(page, { games: 40, since: 40 });
  await page.clock.install();
  await openDebug(page, "draw");
  const before = await saved(page);
  await page.locator("#drawTalks > summary").click();
  await page.fill("#talkSearch", "ナギ、ちょっとあっち見て");
  await expect(page.locator("#talkChoice option")).toHaveCount(1);
  await expect(page.locator("#talkLines li")).toHaveCount(4);
  await page.selectOption("#talkEnding", "all");
  await expect(page.locator("#talkLines")).toContainText("やったー！");
  await page.click("#stepTalk");
  await page.clock.runFor(1200);
  await line(page, "M", "ナギ、ちょっとあっち見て！", "potato-reach");
  for (const key of "123") await page.keyboard.press(key);
  await line(page, "N", "……もう全部食べていいよ。", "potato-caught");
  expect(await saved(page)).toEqual(before);
  if (!(await page.locator("#debugPanel").isVisible())) await openDebug(page);
  await page.click("#endTalk");
  await line(page, "", "");
  await expect(page.locator("#count")).toHaveText("40 G");
  await openDebug(page);
  await page.click("#playTalk");
  for (const text of [
    "ナギ、ちょっとあっち見て！",
    "……。",
    "……。",
    "……もう全部食べていいよ。",
  ]) {
    await page.clock.runFor(1100);
    await expect(page.locator(lyric)).toHaveText(text);
  }
  expect(await saved(page)).toEqual(before);
  await openDebug(page);
  await page.click("#endTalk");
  await openDebug(page);
  await page.click("#reserveTalk");
  await lever(page);
  await line(page, "M", "ナギ、ちょっとあっち見て！", "potato-reach");
  for (const key of "123") await page.keyboard.press(key);
  await line(page, "N", "……もう全部食べていいよ。", "potato-caught");
  // A reserved talk stays out of the player's own history.
  expect((await saved(page)).talks?.recent ?? []).not.toContain("diner.potato");
});

test("全台詞と短いひと言が320・390pxの液晶と吹き出しに収まり、3行にならない", async ({
  page,
}, info) => {
  await fixTalks(page, talkRolls("diner.potato", 0.9));
  await open(page);
  await lever(page);
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator(aside)).toHaveText("やったー！");
  const beats = [...talks.values()].flatMap(({ turns, endings }) => [
    ...turns.flat(),
    ...endings.map(({ beat }) => beat),
  ]);
  const lines = [...new Set(beats.map(({ text }) => text))];
  const asides = [...new Set(beats.flatMap(({ aside: a }) => a?.text ?? []))];
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate(() => document.fonts.ready);
    const wrong = await page.evaluate(
      ([talkLines, quick]) => {
        const lcd = document.querySelector<HTMLElement>(".lcd")!;
        const frame = lcd.getBoundingClientRect();
        const bad: string[] = [];
        for (const [selector, texts] of [
          [".lcd > .lyric", talkLines],
          [".lcd > #aside", quick],
        ] as const) {
          const box = lcd.querySelector<HTMLElement>(selector)!;
          const words = box.lastChild;
          if (!(words instanceof Text)) return ["no text: " + selector];
          const range = document.createRange();
          for (const text of texts) {
            words.data = text;
            const outer = box.getBoundingClientRect();
            range.selectNodeContents(words);
            const inner = range.getBoundingClientRect();
            const rows = new Set(
              [...range.getClientRects()].map(({ top }) => Math.round(top)),
            );
            if (
              outer.left < frame.left ||
              outer.right > frame.right ||
              outer.bottom > frame.bottom ||
              inner.left < outer.left ||
              inner.right > outer.right + 0.5 ||
              rows.size > (box.id ? 1 : 2)
            )
              bad.push(rows.size + " " + text);
          }
        }
        return bad;
      },
      [lines, asides] as const,
    );
    expect(wrong, String(width)).toEqual([]);
    await page
      .locator(".lcd")
      .screenshot({ path: info.outputPath("longest-" + width + ".png") });
  }
});
