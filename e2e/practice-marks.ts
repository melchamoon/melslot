import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";

export async function expectMarks(page: Page, count: 8 | 16) {
  const board = page.locator("#practiceBoard");
  const cells = board.getByRole("listitem");
  await expect(cells).toHaveCount(count);
  // Numbers remain in the accessible reading order, never on the lamps.
  const order = await cells.evaluateAll((items) =>
    items.map((cell) => cell.getAttribute("aria-label")?.split("番")[0]),
  );
  expect(order).toEqual(Array.from({ length: count }, (_, i) => String(i + 1)));
  await expect(cells).toHaveText(
    Array.from({ length: count }, (_, i) =>
      count === 8 && i === 7 ? "？" : "",
    ),
  );
  await expect(board.locator("[data-marker]")).toHaveCount(1);
  if (count === 8) {
    await expect(cells.last()).toHaveAttribute("data-marker", "question");
    await expect(cells.last()).toHaveAccessibleName(/8番.*？/);
    await expect(board.locator("img")).toHaveCount(0);
    return;
  }
  await expect(cells.nth(7)).not.toHaveAttribute("data-marker", /.+/);
  await expect(cells.nth(7)).not.toHaveAccessibleName(/？/);
  await expect(cells.last()).toHaveAttribute("data-marker", "session");
  await expect(cells.last()).toHaveAccessibleName(/16番.*セッション柄/);
  await expect(board.locator("img")).toHaveCount(1);
  const flower = cells.last().locator('img[alt="セッション柄"]');
  await expect(flower).toHaveAttribute("src", /reels\/bloom[.]svg$/);
  await expect(flower).toBeVisible();
  await flower.evaluate(async (image) => {
    if (image instanceof HTMLImageElement) await image.decode();
  });
}
