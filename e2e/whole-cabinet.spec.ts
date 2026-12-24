import { openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { productionURL } from "./ports.ts";

test("デバッグメニューから筐体全体を表示し、そのまま遊んで上部メニューへ戻せる", async ({
  page,
}, info) => {
  await page.goto("/");
  await openDebug(page, "run");
  await page.click("#showWhole");
  const main = page.locator("main");
  const crest = page.locator(".housing .crest");
  await expect(main).toHaveAttribute("data-whole", "");
  await expect(crest).toBeVisible();
  await expect(page.locator("header")).toBeHidden();
  // The crown and the lamps beside it are pictures of their own.
  for (const [selector, name] of [
    [".housing", "housing"],
    [".housing .crest", "housing-crest"],
  ])
    await expect(page.locator(selector)).toHaveCSS(
      selector === ".housing" ? "background-image" : "mask-image",
      new RegExp("/posters/" + name + "\\.webp"),
    );
  const box = (await main.boundingBox())!;
  const crown = (await crest.boundingBox())!;
  expect(crown.y).toBeCloseTo(box.y, 0);
  expect(crown.x + crown.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
  await main.screenshot({ path: info.outputPath("whole.png") });

  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.click("#wholeBack");
  await expect(main).not.toHaveAttribute("data-whole");
  await expect(crest).toHaveCount(0);
  await expect(page.locator("header")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("本番には筐体全体の画像と操作を含めない", async ({ page }) => {
  await page.goto(productionURL);
  await expect(page.locator("#showWhole, .crest")).toHaveCount(0);
  const poster = await page.request.get(productionURL + "posters/housing.webp");
  expect(poster.headers()["content-type"]).not.toContain("image/");
});
