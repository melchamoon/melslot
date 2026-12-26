import { addSaveInitScript } from "./save-script.ts";
import type { Page, Route } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { productionSetting } from "../src/engine/rules.ts";
import type { Setting } from "../src/engine/types.ts";
import { progress } from "../src/skills/progress.ts";
import { key } from "../src/storage.ts";
import { openDebug } from "./debug.ts";
import { productionURL } from "./ports.ts";
import { test, expect } from "./fixtures.ts";

test.use({ hasTouch: true, serviceWorkers: "block" });

const total = 8_123_456_789_000_000;
const portrait = /\/assets\/credit\.jpg$/;
const read = (page: Page) =>
  page.evaluate((name) => JSON.parse(window.testSave.getItem(name)!).s, key);
async function setup(page: Page, coins: number, setting?: Setting) {
  await page.setViewportSize({ width: 320, height: 568 });
  const state = {
    ...initial(),
    coins,
    loan: total,
    totalIn: 500 + total - coins,
    games: 50,
  };
  progress(state).borrowed = coins;
  if (setting !== undefined) state.setting = setting;
  await addSaveInitScript(
    page,
    ({ name, s }) => {
      if (!localStorage.getItem(name))
        window.testSave.setItem(name, JSON.stringify({ s, sound: false }));
    },
    { name: key, s: state },
  );
}

async function checkPortrait(page: Page) {
  const art = page.locator(".loan-office img");
  await expect(art).toBeVisible();
  await expect(art).toHaveAttribute("src", portrait);
  await expect(art).toHaveJSProperty("naturalWidth", 1152);
  await expect(art).toHaveJSProperty("naturalHeight", 648);
}

async function checkLayout(page: Page) {
  const panel = page.locator("#panel");
  await expect(panel.getByRole("heading")).toHaveText(
    "安心めるちゃもクレジット",
  );
  await expect(panel.locator("#loanTerms")).toContainText(
    "ゲーム内専用の無料メダルです。課金・換金はありません。",
  );
  await expect(panel.locator("dd").last()).toHaveText(
    "8,123,456,789,000,000 枚",
  );
  const fit = await panel.evaluate((dialog) => {
    const box = (selector: string) =>
      dialog.querySelector(selector)!.getBoundingClientRect();
    const fitsOneLine = (el: Element) => {
      const text = new Range();
      text.selectNodeContents(el);
      const line = parseFloat(getComputedStyle(el).lineHeight);
      return text.getBoundingClientRect().height < 1.6 * line;
    };
    const frame = box(".loan-office");
    const action = box("#borrow");
    return {
      heading: fitsOneLine(dialog.querySelector("h2")!),
      sentences: [...dialog.querySelectorAll("#loanTerms span")].filter(
        fitsOneLine,
      ).length,
      clearOfTitle: box("h2").bottom <= frame.top + 1,
      clearOfClose: box(".close-button").bottom <= frame.top + 1,
      clearOfAction: frame.bottom <= action.top || frame.right <= action.left,
      columns: dialog.scrollWidth - dialog.clientWidth <= 1,
      excessHeight: Math.max(0, dialog.scrollHeight - dialog.clientHeight),
      numberLines: dialog.querySelector(".many")!.getClientRects().length,
      touch: [...dialog.querySelectorAll("button")].every((el) => {
        const rect = el.getBoundingClientRect();
        return (
          rect.width >= 44 &&
          rect.height >= 44 &&
          rect.top >= 0 &&
          rect.left >= 0 &&
          rect.bottom <= innerHeight &&
          rect.right <= innerWidth
        );
      }),
    };
  });
  expect(
    fit.excessHeight,
    JSON.stringify(page.viewportSize()),
  ).toBeLessThanOrEqual(1);
  expect(fit).toMatchObject({
    heading: true,
    sentences: 2,
    clearOfTitle: true,
    clearOfClose: true,
    clearOfAction: true,
    columns: true,
    numberLines: 1,
    touch: true,
  });
}
test("本番の貸出は絵が遅れても配置と残高を保ち、決定した時だけ500枚増える", async ({
  page,
}) => {
  await setup(page, 2, productionSetting);
  let blocked: Route | undefined;
  await page.route(
    portrait,
    (route) => {
      blocked = route;
    },
    { times: 1 },
  );
  await page.goto(productionURL, { waitUntil: "domcontentloaded" });
  const action = page.locator("#borrow");
  await expect(action).toBeVisible();
  await expect(
    page.locator("#creditPreviewNote,#cancelCreditPreview,#previewCredit"),
  ).toHaveCount(0);
  await expect(page.locator("#panel dd").first()).toHaveText("2 枚");
  await expect.poll(() => Boolean(blocked)).toBe(true);
  const image = page.locator(".loan-office img");
  await expect(image).toBeHidden();
  // WebKit can wait for window.load before resolving fonts.ready. The
  // portrait deliberately blocks that event while we check the controls.
  await action.tap({ trial: true });
  await checkLayout(page);
  const before = await action.boundingBox();
  await blocked!.continue();
  await checkPortrait(page);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await checkLayout(page);
  expect(await action.boundingBox()).toEqual(before);
  await page.setViewportSize({ width: 280, height: 568 });
  await checkLayout(page);
  await page.keyboard.press("Tab");
  const close = page.locator("#panel .close-button");
  await close.focus();
  await expect(close).toBeFocused();
  const ring = await close.evaluate((button) => {
    const style = getComputedStyle(button);
    return {
      width: parseFloat(style.outlineWidth),
      offset: parseFloat(style.outlineOffset),
    };
  });
  expect(ring.width).toBeGreaterThanOrEqual(2);
  expect(ring.width + ring.offset).toBeLessThanOrEqual(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#panel")).toBeHidden();
  expect(await read(page)).toMatchObject({ coins: 2, loan: total });
  await page.locator("#lowerPanel").tap();
  await action.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#panel")).toBeHidden();
  expect(await read(page)).toMatchObject({
    games: 50,
    coins: 502,
    loan: total + 500,
  });
});

test("プレビューは絵と操作を両立し、画像欠損時の借入や閉じるでも実残高は変わらない", async ({
  page,
}) => {
  await setup(page, 212);
  await page.goto("/");
  const picture = page.locator(".loan-office img");
  await openDebug(page, "run");
  await page.click("#previewCredit");
  await checkPortrait(page);
  await expect(page.locator("#creditPreviewNote")).toContainText("プレビュー");
  await expect(page.locator("#panel dd").first()).toHaveText("0 枚");
  await checkLayout(page);
  await page.locator("#panel .close-button").tap();
  await expect(page.locator("#panel")).toBeHidden();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.route(portrait, (request) => request.abort());
  await page.reload();
  await openDebug(page, "run");
  const failed = page.waitForEvent("requestfailed", (r) =>
    portrait.test(r.url()),
  );
  await page.click("#previewCredit");
  await failed;
  await expect(picture).toBeHidden();
  await checkLayout(page);
  await page.setViewportSize({ width: 544, height: 315 });
  await checkLayout(page);
  await page.locator("#borrow").tap();
  await expect(page.locator("#panel")).toBeHidden();
  expect(await read(page)).toMatchObject({
    games: 50,
    coins: 212,
    loan: total,
  });
});
