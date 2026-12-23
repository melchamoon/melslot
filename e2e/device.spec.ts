import { openDebug, toggleAuto } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

declare global {
  interface Window {
    locks: string[];
    grant: () => void;
  }
}
test("オートが停止してから画面の点灯が許可されても、すぐに解放する", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.locks = [];
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request(type: string) {
          window.locks.push(type);
          return new Promise((resolve) => {
            window.grant = () => {
              const lock = Object.assign(new EventTarget(), {
                released: false,
                release() {
                  window.locks.push("release");
                  lock.released = true;
                  lock.dispatchEvent(new Event("release"));
                  return Promise.resolve();
                },
              });
              resolve(lock);
            };
          });
        },
      },
    });
  });
  await page.goto("/");
  await openDebug(page, "run");
  await expect(page.locator("#keepAwake")).not.toBeChecked();
  await page.check("#keepAwake");
  const events = () => page.evaluate(() => window.locks);
  expect(await events()).toEqual([]);
  await toggleAuto(page);
  await toggleAuto(page);
  await page.evaluate(() => window.grant());
  await expect.poll(events).toEqual(["screen", "release"]);
  await toggleAuto(page);
  await page.evaluate(() => window.grant());
  await page.click("#menu");
  await expect.poll(events).toEqual(["screen", "release", "screen", "release"]);
  await expect(page.locator("#keepAwake")).toBeChecked();
  await page.reload();
  await openDebug(page, "run");
  await expect(page.locator("#keepAwake")).not.toBeChecked();
});
test("全画面の開始と解除。非対応のブラウザでは項目を表示しない", async ({
  page,
}) => {
  await page.goto("/");
  await page.click("#menu");
  const toggle = page.locator("#fullscreen");
  if (!(await page.evaluate(() => document.fullscreenEnabled))) {
    await expect(toggle).toHaveCount(0);
    return;
  }
  await expect(toggle).toHaveText("全画面で遊ぶ");
  await toggle.click();
  await expect(page.locator("#panel")).not.toBeVisible();
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(true);
  // Right after entering fullscreen, Firefox can drop a pointer click on
  // #menu at the top of the screen and leave fullscreen while its notice is
  // shown. Open the menu from the keyboard, which the notice does not take.
  await page.locator("#menu").press("Enter");
  await expect(page.locator("#panel")).toBeVisible();
  await expect(toggle).toHaveText("全画面表示を終了");
  await toggle.click();
  await expect(page.locator("#panel")).not.toBeVisible();
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
});
test("演出の画質は自動調整から始まり、選んだモードを再読み込み後も保つ", async ({
  page,
}) => {
  await page.goto("/");
  await page.click("#menu");
  const modes = page.getByRole("radiogroup", { name: "演出の画質" });
  const mode = (name: string) => modes.getByRole("radio", { name });
  await expect(modes.getByRole("radio")).toHaveCount(3);
  await expect(mode("自動調整")).toBeChecked();
  for (const name of ["高画質モード", "軽量モード"]) {
    await mode(name).check();
    await page.reload();
    await page.click("#menu");
    await expect(mode(name)).toBeChecked();
  }
});
test("省電力などで点灯を維持できない場合はゲームを続行し設定に表示", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "wakeLock", {
      value: { request: () => Promise.reject(new Error("low battery")) },
    });
    Object.defineProperty(document, "fullscreenEnabled", { value: false });
  });
  await page.goto("/");
  await page.click("#menu");
  await expect(page.locator("#fullscreen")).toHaveCount(0);
  await page.click("#ok");
  await openDebug(page, "run");
  await page.check("#keepAwake");
  await toggleAuto(page);
  await expect(page.locator("#games")).toHaveText("1");
  await openDebug(page, "run");
  await expect(page.locator("#deviceInfo")).toContainText("維持できません");
  expect(errors).toEqual([]);
});
