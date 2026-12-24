import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { Omen } from "../src/engine/pledge.ts";
import type { GameState } from "../src/engine/types.ts";
import { finishReveal } from "./award-controls.ts";
import { forceNext, pressScene } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { savedGame, seedSave } from "./save.ts";
import { observeTakes, playLog, readyTakes, strikeLog } from "./takes.ts";

const shot = "#cueShot";
const lyric = ".lcd > .lyric";
const vow = '#suspense[data-motif="vow"]';

async function open(page: Page, state: Partial<GameState> = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  await observeTakes(page);
  await seedSave(
    page,
    { s: { ...initial(), since: 50, games: 50, ...state }, sound: true },
    0.98,
  );
  await page.goto("/");
  await readyTakes(page);
}
// The game that decided the omen has just settled.
const waiting = (omen: Omen): Partial<GameState> => ({
  pledge: { left: 3, award: "at", omen },
});
async function lever(page: Page) {
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function press(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}
const heard = async (page: Page) =>
  (await playLog(page)).map(({ key }) => key as string);
const drums = async (page: Page) =>
  (await strikeLog(page)).map(({ cue }) => cue);

test("天井の手前では普段の画面のまま前兆が決まり、次のレバーから枠なしで3ゲーム進んで言い切る", async ({
  page,
}, info) => {
  await open(page, { since: 846 });
  await lever(page);
  await press(page);
  const { pledge } = await savedGame(page);
  // The first lever has yet to come, so the ordinary talk goes on, with or
  // without a picture of its own.
  expect(pledge).toMatchObject({ left: 3, award: "at" });
  await expect(page.locator("#pledge")).toBeHidden();
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator("main")).not.toHaveAttribute("data-omen");
  const said = new Set<string>();
  for (const left of [2, 1]) {
    await lever(page);
    await expect(page.locator("main")).toHaveAttribute("data-omen", "turn");
    await expect(page.locator(lyric)).not.toHaveText("");
    said.add((await page.locator(lyric).textContent())!);
    await press(page);
    expect((await savedGame(page)).pledge).toMatchObject({ left });
  }
  await lever(page);
  await press(page, "12");
  const before = (await heard(page)).length;
  await press(page, "3");
  await expect(page.locator(vow)).toBeVisible();
  await expect(page.locator(vow)).toHaveText(/！\s*$/);
  await expect(page.locator("#pledge")).toBeHidden();
  const ending = (await heard(page)).slice(before);
  expect(ending).toContain("victory");
  expect(ending).not.toContain("question");
  expect(await heard(page)).not.toContain("rainbowCut");
  expect(said.size).toBe(2);
  await page.locator(".lcd").screenshot({ path: info.outputPath("vow.png") });
  await page.keyboard.press("Space");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  expect(await savedGame(page)).toMatchObject({ mode: "bonus", since: 0 });
});

test("電話の案は絵を3枚つなぎ、復元しても演出を鳴らし直さず、寄った絵のまま逆回転へ入る", async ({
  page,
}) => {
  await open(page, waiting("phone"));
  for (const [art, lead, reply] of [
    ["omen-phone", "あれ、電話だ！", "出てみて。"],
    ["omen-call", "えっ、ステージが空いた！？", "走ろう。"],
    ["cut-duo", "間に合ったー……！", "……今、呼ばれた。"],
  ]) {
    await lever(page);
    await expect(page.locator(shot)).toHaveAttribute("data-kind", art);
    await expect(page.locator(lyric)).toHaveText(lead);
    await press(page, "12");
    await expect(page.locator(lyric)).toHaveText(reply);
    await page.reload();
    await expect(page.locator(shot)).toHaveAttribute("data-kind", art);
    await expect(page.locator(shot)).not.toHaveAttribute("data-arrive");
    await expect(page.locator(lyric)).toHaveText(reply);
    await expect(page.locator(".pledge-light")).toHaveCount(0);
    await readyTakes(page);
    await press(page, "3");
  }
  await expect(page.locator(vow)).toHaveText("出番だ、行こう！");
  await expect(page.locator(lyric)).toHaveText("");
  const zoom = () =>
    page
      .locator(shot + " > img")
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  await expect.poll(zoom).toBeCloseTo(1.12, 2);
  await page.keyboard.press("Space");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  await expect(page.locator(shot)).toHaveAttribute("data-kind", "cut-duo");
  expect(await zoom()).toBeCloseTo(1.12, 2);
  await finishReveal(page);
  await expect(page.locator(shot)).toHaveCount(0);
  await expect(page.locator("main")).not.toHaveAttribute("data-omen");
});

test("リズムの案はレバーと停止のたびに波紋を広げ、太鼓を1つずつ重ねる", async ({
  page,
}) => {
  await open(page, waiting("beat"));
  // Rings are gone within a second. Count every one that was added.
  await page.evaluate(() => {
    const lcd = document.querySelector<HTMLElement>(".lcd")!;
    lcd.dataset.rings = "0";
    new MutationObserver((records) => {
      const added = records
        .flatMap(({ addedNodes }) => [...addedNodes])
        .filter(
          (node) =>
            node instanceof Element && node.classList.contains("omen-ripple"),
        );
      lcd.dataset.rings = String(Number(lcd.dataset.rings) + added.length);
    }).observe(lcd, { childList: true });
  });
  const rings = page.locator(".lcd");
  let before = 0;
  const since = async () => {
    const all = await drums(page);
    const fresh = all.slice(before);
    before = all.length;
    return fresh;
  };
  await lever(page);
  await expect(rings).toHaveAttribute("data-rings", "1");
  expect(await since()).toEqual(["kick", "kick"]);
  for (const [i, set] of [
    ["kick"],
    ["kick", "clap"],
    ["kick", "clap"],
  ].entries()) {
    await press(page, String(i + 1));
    await expect(rings).toHaveAttribute("data-rings", String(i + 2));
    expect(await since()).toEqual(set);
  }
  await lever(page);
  expect(await since()).toEqual(["kick", "clap", "kick"]);
  await press(page);
  await since();
  await lever(page);
  expect(await since()).toEqual(["kick", "clap", "tomLow", "kick"]);
  await press(page, "12");
  expect(await since()).toEqual([
    ...["kick", "clap", "tomLow"],
    ...["kick", "clap", "tomLow", "tomMid"],
  ]);
  await press(page, "3");
  await expect(page.locator(vow)).toHaveText("鳴らしに行こう！");
  // The cheer stands alone over the vow.
  expect(await since()).toEqual([]);
  await page.reload();
  await expect(page.locator(vow)).toHaveText("鳴らしに行こう！");
  await expect(page.locator(".omen-ripple")).toHaveCount(0);
});

// Some pictures raise the bubble to keep the hands in view.
for (const [art, bubble] of [
  ["jackets", "いつもの高さ"],
  ["turntable", "上げた"],
] as const)
  test(`しりとりの案は言葉を1つずつ足し、${bubble}吹き出しに重ねず、「ら」で受けてライブへつなぐ`, async ({
    page,
  }, info) => {
    await open(page, {
      ...waiting("chain-drum"),
      daily: {
        place: "records",
        remaining: 40,
        pending: false,
        outing: { art, next: [], remaining: 12 },
      },
    });
    await expect(page.locator("main")).toHaveAttribute("data-outing-next", art);
    const words = page.locator("#omenChain > b");
    await expect(words).toHaveCount(0);
    await lever(page);
    await expect(words).toHaveText(["どらむ"]);
    await press(page, "12");
    await expect(words).toHaveText(["どらむ", "むてき"]);
    await press(page, "3");
    await lever(page);
    await expect(words).toHaveText(["どらむ", "むてき", "きゃくせき"]);
    await press(page);
    await expect(words).toHaveCount(4);
    await page.reload();
    await expect(words).toHaveText([
      "どらむ",
      "むてき",
      "きゃくせき",
      "きらきら",
    ]);
    for (const word of await words.all())
      await expect(word).not.toHaveAttribute("data-enter");
    // The words stay clear of the bubble and inside the screen.
    await lever(page);
    await expect(page.locator(lyric)).toHaveText("ら……、ら……！");
    await expect
      .poll(() =>
        page.evaluate(() => {
          const box = (id: string) =>
            document.querySelector(id)!.getBoundingClientRect();
          const chain = box("#omenChain");
          const lcd = box(".lcd");
          return (
            chain.bottom <= box(".lcd > .lyric").top &&
            chain.left >= lcd.left &&
            chain.right <= lcd.right
          );
        }),
      )
      .toBe(true);
    await page
      .locator(".lcd")
      .screenshot({ path: info.outputPath("chain.png") });
    await press(page);
    await expect(page.locator(vow)).toHaveText("「ら」は、ライブ！");
    await expect(words).toHaveCount(0);
  });

test("公園と練習からは、場所の名前と背景を保ったまま前兆へ入る", async ({
  page,
}) => {
  await open(page);
  for (const [flag, zone] of [
    ["park", "normal"],
    ["practice8", "chance"],
  ] as const) {
    await forceNext(page, flag);
    await lever(page);
    await press(page);
    await lever(page);
    await press(page);
    const main = page.locator("main");
    await expect(main).toHaveAttribute("data-zone", zone);
    const place = (await main.getAttribute("data-location"))!;
    const name = (await page.locator("#stage").textContent())!;
    await pressScene(page, "omen-shortcut");
    await lever(page);
    await expect(page.locator(lyric)).toHaveText("ナギ、近道見つけた！");
    await expect(main).toHaveAttribute("data-location", place);
    await expect(main).toHaveAttribute("data-zone", zone);
    await expect(page.locator("#stage")).toHaveText(name);
    await expect(page.locator(".scene-cut")).toHaveCount(0);
    await expect(page.locator("#practiceBoard")).toBeHidden();
    await press(page);
  }
});
