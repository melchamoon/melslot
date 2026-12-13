import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
test("初回からOPを字幕付きで最後まで再生でき、メダルは使わない", async ({
  page,
}, info) => {
  test.setTimeout(42000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.click("#menu");
  await page.click("#story");
  await page
    .locator("#opening img")
    .evaluate((img: HTMLImageElement) => img.decode());
  await shot(page, info, "book");
  // The gallery replaces its content on open. Consecutive lines from the
  // same speaker can update Text.data without inserting another text node.
  const captions = await page.locator("#content").evaluateHandle((root) => {
    const lines: string[] = [];
    const observer = new MutationObserver(() => {
      const text = root.querySelector("#caption")?.textContent;
      if (text && text !== lines.at(-1)) lines.push(text);
    });
    observer.observe(root, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return { lines, observer };
  });
  await page.click("#opening");
  const film = page.locator("#screening");
  await expect(film).toBeVisible();
  await expect(page.locator("#caption")).toContainText("あの曲");
  await shot(page, info, "op");
  await expect(page.locator("#caption")).toContainText("ギター、任せて！", {
    timeout: 8600,
  });
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>("#screening")!.currentTime >
      14.87,
  );
  await shot(page, info, "title");
  await expect(film).toBeHidden();
  const recorded = await captions.evaluate(({ lines, observer }) => {
    observer.disconnect();
    return lines;
  });
  await captions.dispose();
  expect(recorded).toEqual(
    expect.arrayContaining([
      "今日は、あの曲から逃げない！",
      "ギター、任せて！",
      "一緒に、合わせよう！",
    ]),
  );
  await expect(page.locator("#again")).toBeEnabled();
  await page.click("#again");
  await expect(film).toBeVisible();
  await page.click("#back");
  await expect(page.locator("#opening")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(page.locator("#games")).toHaveText("0");
  expect(errors).toEqual([]);
});
test("無操作のデモは無音。最初のパネル操作で中断し、そのタップで回せる", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    window.setTimeout = new Proxy(window.setTimeout, {
      apply(timeout, scope, args) {
        if (args[1] === 15000) args[1] = 300;
        return Reflect.apply(timeout, scope, args);
      },
    });
  });
  await page.goto("/");
  const film = page.locator("video.attract");
  await expect(film).toBeVisible();
  expect(await film.evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);
  await shot(page, info, "attract");
  await page.click("#lowerPanel");
  await expect(film).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#coins")).toHaveText("497");
  await page.reload();
  await page.waitForTimeout(650);
  await expect(film).toHaveCount(0);
});
