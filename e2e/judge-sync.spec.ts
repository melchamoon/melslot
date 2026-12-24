import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { openJudge } from "../src/engine/live-judge.ts";
import { expect, test } from "./fixtures.ts";

// Build a real JUDGE state with no reserved type in either tab. Fewer stops
// leave the confirmed card's reels turning.
function checkpoint(stops = 3) {
  const s = initial();
  for (const [flag, count] of [
    ["judge", 3],
    ["miss", stops],
  ] as const) {
    expect(start(s, flag, () => 0.98)).toBe(true);
    for (let i = 0; i < count; i++) expect(stop(s, i)).toBe(true);
  }
  expect(openJudge(s)).toBe(stops === 3);
  return { s, sound: false, levels: {} };
}

const record = (page: Page) =>
  page.evaluate(() => window.testSave.getItem("melslot.v3"));

test("更新通知より先に古い判定レバーを操作しても、別タブの7揃いと手動BETを保つ", async ({
  page,
  context,
}) => {
  const ready = checkpoint();
  await addSaveInitScript(
    page,
    (saved) => {
      window.testSave.setItem("melslot.v3", JSON.stringify(saved));
      // Hold back the notification, not the underlying shared save.
      window.addEventListener(
        "storage",
        (e) => e.stopImmediatePropagation(),
        true,
      );
      Math.random = () => 0.01; // A second draw would incorrectly produce blue.
    },
    ready,
  );
  await page.goto("/");
  const panel = page.locator("#lowerPanel");
  await expect(panel).toHaveAttribute("data-action", "judge");

  const other = await context.newPage();
  await other.addInitScript(() => (Math.random = () => 0.98));
  await other.goto("/");
  await other.bringToFront();
  await other.click("#lowerPanel");
  await expect(other.locator("#judgeView")).toHaveAttribute(
    "data-kind",
    "bonus",
  );
  await expect(other.locator(".frame[data-reveal]")).toHaveCount(0, {
    timeout: 10000,
  });
  await other.keyboard.press("b");
  await expect(other.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  const saved = await record(other);
  expect(JSON.parse(saved!).s).toMatchObject({
    coins: ready.s.coins - 3,
    totalIn: ready.s.totalIn + 3,
    games: ready.s.games,
    bet: true,
  });

  await page.bringToFront();
  await expect.poll(() => record(page)).toBe(saved);
  await expect(panel).toHaveAttribute("data-action", "judge");
  await panel.click();
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-kind",
    "bonus",
  );
  await expect(panel).toHaveAttribute("data-action", "start");
  expect(await record(page)).toBe(saved);
  await panel.click();
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(JSON.parse((await record(page))!).s.totalIn).toBe(ready.s.totalIn + 3);
});

test("保存に失敗した1タブの未保存の第3停止は取り消さずに判定する", async ({
  page,
}) => {
  await addSaveInitScript(
    page,
    (saved) => {
      window.testSave.setItem("melslot.v3", JSON.stringify(saved));
      Math.random = () => 0.98;
    },
    checkpoint(2),
  );
  await page.goto("/");
  await expect(page.locator(".spinning")).toHaveCount(1);
  const saved = await record(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Storage full", "QuotaExceededError");
    };
  });
  await page.keyboard.press("3");
  const panel = page.locator("#lowerPanel");
  await expect(panel).toHaveAttribute("data-action", "open");
  await expect(page.locator("#warning")).toContainText("保存できません");
  await panel.click();
  await expect(panel).toHaveAttribute("data-action", "judge");
  await panel.click();
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-kind",
    "bonus",
  );
  await expect(panel).toHaveAttribute("data-action", "start");
  expect(await record(page)).toBe(saved);
});
