import { afterSkillIntro } from "./save.ts";
import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { listen, played } from "./music-loop.ts";
import { expect, test } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { fixTalks, talkRolls } from "./talks.ts";

const speech = ".lcd > .lyric";
const invite = "いっぱい遊んだし、練習しよう！";
const training = "それ、合わせてみよう！";
const park = "今から練習しよう！";
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
const lines = async (page: Page) =>
  (await playLog(page)).filter((take) =>
    ["dialogue", "hotDialogue", "invitation"].includes(take.key),
  ).length;
const lever = (page: Page) => page.keyboard.press("Space");

async function open(page: Page, options: Partial<GameState>) {
  await observeTakes(page);
  await addSaveInitScript(
    page,
    (state) => {
      Math.random = () => 0.98;
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s: state, sound: true, levels: {} }),
        );
    },
    {
      ...initial({ place: "arcade", remaining: 40, pending: false }),
      skills: afterSkillIntro(),
      games: 828,
      since: 823,
      at: 1,
      ...options,
    },
  );
  await page.goto("/");
  await readyTakes(page);
}

async function noInvitation(page: Page) {
  for (const words of [invite, training, park])
    await expect(page.locator(speech)).not.toHaveText(words);
  await expect(page.locator("#practiceBoard")).toBeHidden();
}

async function checkInvitation(page: Page, line: string, speaker: "M" | "N") {
  const lyric = page.locator(speech);
  await expect(lyric).toHaveText(line);
  await expect(lyric).toHaveAttribute("data-actor", speaker);
  await expect(lyric).toHaveCSS("color", "rgb(181, 30, 43)");
  await expect(lyric).toHaveCSS(
    "background-color",
    speaker === "M" ? "rgb(255, 253, 247)" : "rgb(242, 252, 255)",
  );
  await expect(lyric).toHaveCSS("box-shadow", /rgb\(241, 58, 72\)/);
  await expect(lyric.locator("[data-speaker] span")).toHaveCSS(
    "box-shadow",
    speaker === "M" ? /rgb\(255, 144, 124\)/ : /rgb\(101, 201, 255\)/,
  );
  await expect(lyric.locator("img")).toBeVisible();
  await expect(lyric.locator("img")).toHaveAttribute(
    "alt",
    speaker === "M" ? "めるちゃも" : "ナギ",
  );
  await expect(page.locator('main[data-zone="normal"]')).toHaveCount(1);
  await expect(page.locator("#practiceBoard")).toBeHidden();
  await expect(page.locator("#practiceResult")).toBeHidden();
  await expect(page.locator('.scene-cut[data-cut="practice"]')).toHaveCount(0);
}

async function firstPractice(page: Page) {
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("main")).toHaveAttribute("data-music", "chance");
  await expect(page.locator("#stage")).toHaveText("ドラム練習");
  await expect(page.locator("#count")).toHaveText("1 / 8 G");
  await expect(page.locator("#practiceBoard")).toBeVisible();
  await expect(page.locator(speech)).toBeEmpty();
}

test("通常の会話を聞いていた側が、第3停止で練習に誘う。BET・メニュー・復元では再発音せず次レバーで開始", async ({
  page,
}) => {
  await fixTalks(page, talkRolls("arcade.waiting"));
  // A natural practice draw 26 games before the ceiling, on a turn with
  // an ordinary exchange. The same setup one game earlier stays normal.
  await open(page, {});
  await page.keyboard.press("b");
  await lever(page);
  const pending = (await saved(page)).spin;
  expect(pending).toMatchObject({
    forced: false,
    role: "miss",
    cue: { left: 8, course: { target: 8, marks: [] } },
  });
  await expect(page.locator(speech)).toHaveText("順番待ち、ここでしよう。");
  await noInvitation(page);
  await page.keyboard.press("1");
  await noInvitation(page);
  await page.keyboard.press("3");
  await expect(page.locator(speech)).toHaveText("見てるのも楽しいよね。");
  await expect(page.locator(speech)).toHaveAttribute("data-actor", "M");
  await noInvitation(page);
  expect(await lines(page)).toBe(2);
  await page.reload();
  await readyTakes(page);
  await expect(page.locator(speech)).toHaveText("見てるのも楽しいよね。");
  await page.keyboard.press("3");
  await noInvitation(page);
  expect(await lines(page)).toBe(0);
  await page.keyboard.press("2");
  await checkInvitation(page, invite, "N");
  await expect(page.locator("#stage")).toHaveText("ゲームセンター");
  expect(await saved(page)).toMatchObject({
    cue: pending!.cue,
    spin: null,
    totalIn: 3,
    games: 829,
  });
  expect(await lines(page)).toBe(1);
  await page.keyboard.press("2");
  await page.click("#menu");
  await page.click("#ok");
  await page.keyboard.press("b");
  await checkInvitation(page, invite, "N");
  expect(await saved(page)).toMatchObject({
    bet: true,
    totalIn: 6,
    games: 829,
  });
  expect(await lines(page)).toBe(1);
  await page.reload();
  await readyTakes(page);
  await checkInvitation(page, invite, "N");
  await lever(page);
  await firstPractice(page);
  expect(await saved(page)).toMatchObject({
    totalIn: 6,
    games: 829,
    spin: { stopped: [] },
  });
  expect(await lines(page)).toBe(0);
});

test("秘密の特訓場の強セッション目は入賞音と誘いを両立し、同じタスクで次レバーを叩いても即練習へ", async ({
  page,
}) => {
  await fixTalks(page, talkRolls("studio.rare.fill"));
  await open(page, { games: 42, since: 42, boost: 22, boostView: "stage" });
  await forceNext(page, "strong");
  await lever(page);
  await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
  await noInvitation(page);
  for (const key of "12") {
    await page.keyboard.press(key);
    await noInvitation(page);
  }
  const old = await page.locator(speech).getAttribute("data-actor");
  expect(old).toMatch(/^[MN]$/);
  const start = (await playLog(page)).length;
  const frame = await page.evaluate(() => {
    const panel = document.querySelector<HTMLButtonElement>("#lowerPanel")!;
    panel.click();
    const bubble = document.querySelector<HTMLElement>(".lcd > .lyric")!;
    const result = {
      text: bubble.textContent,
      face: bubble.querySelector("img")?.alt,
      stage: document.querySelector("#stage")!.textContent,
      stopped: document.querySelectorAll(".spinning").length,
      held: document.querySelector<HTMLElement>("#practiceBoard")!.hidden,
    };
    panel.click();
    return result;
  });
  expect(frame).toEqual({
    text: training,
    face: old === "M" ? "ナギ" : "めるちゃも",
    stage: "秘密の特訓場",
    stopped: 0,
    held: true,
  });
  await firstPractice(page);
  const sequence = (await playLog(page)).slice(start).map(({ key }) => key);
  expect(
    sequence.filter((key) =>
      [
        "session",
        "strongSession",
        "dialogue",
        "hotDialogue",
        "invitation",
      ].includes(key),
    ),
  ).toEqual(["strongSession"]);
  expect(await saved(page)).toMatchObject({
    totalIn: 6,
    games: 43,
    totalOut: 1,
  });
});

test("公園の二人の掛け声から一人の練習の誘いへ。第3停止で誘いの音だけを鳴らしてBGMを止め、次レバーで消す", async ({
  page,
}) => {
  await listen(page);
  await open(page, { games: 26, since: 26 });
  await forceDetails(page, "park", {
    gate: "101",
    left: "1",
    destination: "cz",
    tone: "special",
  });
  await lever(page);
  await noInvitation(page);
  for (const key of "13") {
    await page.keyboard.press(key);
    await expect(page.locator(speech + " img")).toHaveCount(2);
    await noInvitation(page);
  }
  const cut = page.locator(".lcd > #cueShot");
  await expect(cut).toHaveAttribute("data-beat", "reply");
  const before = await lines(page);
  await expect.poll(async () => (await played(page)).length).toBeGreaterThan(0);
  const loops = (await played(page)).length;
  const tails = await page.evaluate(() => window.tails.length);
  const start = (await playLog(page)).length;
  await page.keyboard.press("2");
  await checkInvitation(page, park, "M");
  await expect(page.locator("#stage")).toHaveText("夜の公園");
  await expect(cut).toHaveCount(0);
  expect(await lines(page)).toBe(before + 1);
  const sequence = (await playLog(page)).slice(start).map(({ key }) => key);
  expect(
    sequence.filter((key) =>
      ["dialogue", "hotDialogue", "invitation", "session"].includes(key),
    ),
  ).toEqual(["invitation"]);
  await expect
    .poll(() => page.evaluate(() => window.tails.length))
    .toBe(tails + 1);
  expect((await played(page)).length).toBe(loops);
  await lever(page);
  await firstPractice(page);
  expect(await lines(page)).toBe(before + 1);
  await expect.poll(async () => (await played(page)).length).toBe(loops + 1);
});

test("楽曲直行には練習の誘いも会話音も出さない", async ({ page }) => {
  await open(page, { games: 12, since: 12 });
  await forceNext(page, "songDrum");
  await lever(page);
  for (const key of "132") await page.keyboard.press(key);
  expect((await saved(page)).cue).toEqual({
    track: "drum",
    left: 3,
    prize: "cz",
  });
  await noInvitation(page);
  expect(await lines(page)).toBe(0);
});
