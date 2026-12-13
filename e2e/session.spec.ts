import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { test, expect } from "./fixtures.ts";
async function choose(page: Page, id: string) {
  await page.click("#menu");
  await page.click("#story");
  await page.click("#musicroom");
  await page.click('[data-track="' + id + '"]');
  await page.click("#jamConfig");
}
// An absolutely positioned cabinet light once collapsed this dialog to its
// title. Check hit targets before Playwright can scroll an offscreen pad in.
async function checkStage(page: Page) {
  const panel = page.locator("#panel.onStage");
  const controls = panel.locator("#pads button, #pauseSet, #stopSet");
  await expect(controls).toHaveCount(5);
  const failures = await panel.evaluate(async (root) => {
    await document.fonts.ready;
    const card = root.getBoundingClientRect();
    const title = root.querySelector("h2")!.getBoundingClientRect();
    const field = root.querySelector("#field")!.getBoundingClientRect();
    const errors: string[] = [];
    if (field.top < title.bottom || field.height < 110)
      errors.push("field covers title or collapsed");
    for (const key of root.querySelectorAll(
      "#pads button, #pauseSet, #stopSet",
    )) {
      const rect = key.getBoundingClientRect();
      const label = key.id || key.textContent;
      if (
        rect.top < field.bottom ||
        rect.bottom > Math.min(card.bottom, innerHeight) ||
        rect.left < Math.max(0, card.left) ||
        rect.right > Math.min(card.right, innerWidth)
      ) {
        errors.push(label + " outside dialog at " + JSON.stringify(rect));
      }
      const hit = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );
      if (!key.contains(hit))
        errors.push(
          label + " blocked by " + (hit?.id || hit?.tagName || "viewport"),
        );
    }
    return errors;
  });
  expect(failures).toEqual([]);
}

const snapshot = (page: Page, project: string, label: string) =>
  page.screenshot({
    animations: "disabled",
    path: "test-results/" + project + "/" + label + ".png",
  });
test("練習を中断しても回転中の押し順と所持枚数を維持", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.click("#lowerPanel");
  await page.keyboard.press("3");
  const before = await page.evaluate(() => localStorage.getItem("melslot.v1"));
  await choose(page, "rush");
  await page.click('[data-instrument="guitar"]');
  await page.click('[data-course="1"]');
  await snapshot(page, testInfo.project.name, "setup");
  await page.click("#jamStart");
  await expect(page.locator("#pauseSet")).toBeEnabled();
  await checkStage(page);
  await page.waitForTimeout(1880);
  await snapshot(page, testInfo.project.name, "guitar");
  await page.keyboard.press("Space");
  await expect(page.locator("#pauseSet")).toHaveText("演奏再開");
  await expect(page.locator('[data-pad="2"]')).toBeDisabled();
  const at = await page.locator(".setProgress i").getAttribute("style");
  await page.waitForTimeout(300);
  expect(await page.locator(".setProgress i").getAttribute("style")).toBe(at);
  await page.click("#pauseSet");
  await page.keyboard.press("x");
  await page.click("#stopSet");
  await expect(page.locator("#jamStart")).toBeVisible();
  await page.click("#songSelect");
  await expect(page.locator('[data-track="rush"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("右リール停止")).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem("melslot.v1"))).toBe(
    before,
  );
  expect(errors).toEqual([]);
});
test("上位曲を1コーラス演奏し結果と保存を確認", async ({ page }, testInfo) => {
  test.setTimeout(45000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.click("#menu");
  await page.locator("#timing").fill("50");
  await page.click("#ok");
  await page.reload();
  await choose(page, "upper");
  await page.click("#jamStart");
  await expect(page.locator("#pauseSet")).toBeEnabled();
  await page.waitForTimeout(2130);
  await snapshot(page, testInfo.project.name, "drums");
  for (let n = 0; n < 4; n++) {
    for (const k of ["1", "2", "3"]) await page.keyboard.press(k);
    await page.waitForTimeout(139);
  }
  await expect(page.locator(".rankCard")).toBeVisible({ timeout: 26500 });
  await snapshot(page, testInfo.project.name, "score");
  const s = await page.evaluate(
    () => JSON.parse(localStorage.getItem("melslot.v1")!).s,
  );
  expect(s.coins).toBe(500);
  expect(s.games).toBe(0);
  expect(s.timing).toBe(50);
  expect(s.scores["upper-drum-0"].score).toBeGreaterThan(0);
  await page.click("#retrySong");
  await expect(page.locator("#pauseSet")).toBeEnabled();
  await page.keyboard.press("Escape");
  await page.reload();
  await choose(page, "upper");
  await expect(page.locator("#takeInfo")).toContainText("1 回演奏");
  await page.keyboard.press("Escape");
  await page.click("#lowerPanel");
  await expect(page.locator("#coins")).toHaveText("497");
  expect(errors).toEqual([]);
});
test("スマホで演奏をタップし、非表示の間は進行を保留", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await choose(page, "normal");
  await page.click("#jamStart");
  await expect(page.locator("#pauseSet")).toBeEnabled();
  await checkStage(page);
  const box = await page.locator("#pauseSet").boundingBox();
  if (!box) throw Error("missing pause control");
  expect(box.y + box.height).toBeLessThan(568);
  await page.waitForTimeout(135);
  if (testInfo.project.name === "webkit") await page.tap('[data-pad="2"]');
  else await page.click('[data-pad="2"]');
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#pauseSet")).toHaveText("演奏再開");
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#pauseSet")).toHaveText("演奏再開");
  await page.click("#pauseSet");
  await expect(page.locator("#pauseSet")).toHaveText("一時停止");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space");
  await expect(page.locator("#coins")).toHaveText("497");
});

test("アンコールの照明と単独演奏を分離。320pxで3パッドと一時停止・再開・終了を操作できる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const s = initial();
  s.mode = "rush";
  s.phase = "st";
  s.games = 80;
  s.at = 1;
  s.left = 8;
  s.track = "drum";
  await page.addInitScript((state) => {
    localStorage.setItem(
      "melslot.v1",
      JSON.stringify({ s: state, levels: {}, sound: true }),
    );
  }, s);
  await page.goto("/");
  const backdrop = page.locator("#backdrop > .st-scenes");
  await expect(backdrop).toHaveAttribute("data-state", "running");
  await expect(backdrop.locator("img[data-shot]").first()).toBeVisible();
  const remaining = page.locator("#count");
  await expect(remaining).toHaveText("残り 8 G");
  await choose(page, "rush");
  await page.click('[data-instrument="guitar"]');
  await page.click("#jamStart");
  const pause = page.locator("#pauseSet");
  await expect(pause).toBeEnabled();
  await checkStage(page);
  for (const key of await page.locator("#pads button").all()) await key.click();
  await pause.click();
  await expect(pause).toHaveText("演奏再開");
  await pause.click();
  await expect(pause).toHaveText("一時停止");
  await page.click("#stopSet");
  await expect(page.locator("#jamStart")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(backdrop).toHaveAttribute("data-state", "running");
  await expect(remaining).toHaveText("残り 8 G");
  await expect(page.locator("#coins")).toHaveText("500");
});
