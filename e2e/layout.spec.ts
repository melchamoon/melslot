import type { Page } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { test, expect } from "./fixtures.ts";
import { productionURL } from "./ports.ts";

test("本番の同梱書体でゲームと告知の全文字を描画できる", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "chrome", "CDP で実際の書体を確認する");
  const files = [
    "index.html",
    "tools/introduction/poster.ts",
    ...readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((path) => /\.(ts|css|json)$/.test(path))
      .map((path) => "src/" + path),
  ];
  // Match the characters collected by tools/subset-fonts.py, including the
  // Japanese space. A new glyph must be bundled before it reaches the UI.
  const characters = [
    ...new Set(
      files.flatMap((path) =>
        Array.from(readFileSync(path, "utf8")).filter((char) =>
          /[\p{L}\p{M}\p{N}\p{P}\p{S} \u3000]/u.test(char),
        ),
      ),
    ),
  ]
    .sort()
    .join("");
  await page.goto(productionURL);
  const families = ["Melslot Sans", "Melslot Serif"];
  await page.evaluate(
    ({ text, faces }) => {
      for (const [i, family] of faces.entries()) {
        const node = document.createElement("p");
        node.id = "font-coverage-" + i;
        node.style.fontFamily = family;
        node.style.position = "absolute";
        node.style.opacity = "0.01";
        node.textContent = text;
        document.body.append(node);
        // The browser names no typeface for text it has not laid out yet, and
        // a loaded runner may not draw a frame before the question below.
        node.getBoundingClientRect();
      }
    },
    { text: characters, faces: families },
  );
  const client = await page.context().newCDPSession(page);
  try {
    await client.send("DOM.enable");
    await client.send("CSS.enable");
    const { root } = await client.send("DOM.getDocument");
    for (const [i, family] of ["Noto Sans JP", "Noto Serif JP"].entries()) {
      const { nodeId } = await client.send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: "#font-coverage-" + i,
      });
      const { fonts } = await client.send("CSS.getPlatformFontsForNode", {
        nodeId,
      });
      expect(fonts, family).toEqual([
        expect.objectContaining({
          familyName: expect.stringContaining(family),
          isCustomFont: true,
        }),
      ]);
    }
  } finally {
    await client.detach();
  }
});

for (const [width, height] of [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [1366, 768],
  [1440, 900],
  [844, 390],
] as const) {
  test("画面内に収まる " + width + "x" + height, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("#cabinet")).toHaveCSS(
      "font-family",
      /Melslot Sans/,
    );
    expect(
      await page.evaluate(() =>
        [...document.fonts]
          .filter((face) => face.status !== "loaded")
          .map((face) => face.family),
      ),
    ).toEqual([]);
    const rect = await page.locator("main").boundingBox();
    if (!rect) throw Error("missing cabinet");
    expect(rect.height).toBeLessThanOrEqual(height + 1);
    expect(rect.width).toBeCloseTo(Math.min(width, (height * 100) / 174), 0);
    expect(rect.y).toBeGreaterThanOrEqual(-1);
    await page.screenshot({
      path:
        "test-results/" + testInfo.project.name + "/screen-" + width + ".png",
    });
    for (const id of ["menu", "data"]) {
      await page.click("#" + id);
      const panel = page.locator("dialog#panel");
      await expect(panel).toBeVisible();
      const menuBox = (await page.evaluate(
        () => matchMedia("(pointer: coarse)").matches,
      ))
        ? { x: 0, y: 0, width, height }
        : rect;
      expect(await panel.boundingBox()).toEqual(menuBox);
      expect(await panel.evaluate((el) => el.matches(":modal"))).toBe(false);
      if (id === "menu") {
        await page.click("#howtoTab");
        await expect(panel.getByRole("tabpanel")).toHaveAccessibleName(
          "遊び方",
        );
        await expect(panel.getByRole("tablist")).toBeInViewport({ ratio: 1 });
        expect(await panel.boundingBox()).toEqual(menuBox);
      }
      expect(
        await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      await panel
        .locator("img")
        .evaluateAll((images: HTMLImageElement[]) =>
          Promise.all(images.map((img) => img.decode())),
        );
      if (id === "menu") {
        const cropped = await panel
          .locator("#howto figure:has(img)")
          .evaluateAll((figures: HTMLElement[]) =>
            figures.flatMap((figure) => {
              const image = figure.querySelector("img")!;
              const caption = figure.querySelector("figcaption")!;
              const box = image.getBoundingClientRect();
              const fullHeight =
                (box.width * image.naturalHeight) / image.naturalWidth;
              return Math.abs(box.height - fullHeight) < 1 &&
                // Adjacent DOMRects can differ by a fraction of a layout unit.
                caption.getBoundingClientRect().top >= box.bottom - 0.01
                ? []
                : [caption.textContent];
            }),
          );
        expect(cropped).toEqual([]);
      }
      if (width === 390)
        await page.screenshot({
          path: "test-results/" + testInfo.project.name + "/" + id + ".png",
        });
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    }
    if (testInfo.project.name === "chrome" && width === 390) {
      await test.step("ノッチのある縦画面と横画面でも設定・配当表を操作", () =>
        checkSafeMenus(page));
    }
  });
}

async function checkSafeMenus(page: Page) {
  const session = await page.context().newCDPSession(page);
  const panel = page.locator("#panel");
  const close = panel.locator(".close-button");
  for (const [width, height, top, right, bottom, left] of [
    [393, 852, 0, 0, 0, 0],
    [393, 852, 59, 0, 34, 0],
    [852, 393, 0, 0, 21, 59],
    [667, 375, 0, 34, 21, 34],
  ] as const) {
    await page.setViewportSize({ width, height });
    await session.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { top, right, bottom, left },
    });
    await page.click("#menu");
    const cabinetBounds = await page.locator("main").boundingBox();
    if (!cabinetBounds) throw Error("missing cabinet");
    for (const payout of [false, true]) {
      if (payout) await page.click("#payoutTable");
      const box = await panel.boundingBox();
      if (!box) throw Error("missing menu");
      expect(box).toEqual(cabinetBounds);
      for (const el of [panel, close, panel.locator("#content > h2")]) {
        const rect = await el.boundingBox();
        if (!rect) throw Error("missing dialog control");
        expect(rect.x).toBeGreaterThanOrEqual(left);
        expect(rect.y).toBeGreaterThanOrEqual(top);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width - right);
        expect(rect.y + rect.height).toBeLessThanOrEqual(height - bottom);
      }
      await expect(close).toHaveCSS("height", "44px");
      await expect(close).toHaveCSS("width", "44px");
    }
    const last = panel.locator(".payout").last();
    expect(
      await panel
        .locator("#payoutBook")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await last.click();
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(panel.locator("#payoutExample")).toBeInViewport({ ratio: 1 });
    await panel.locator("#settingsTab").click();
    await expect(panel.getByRole("tabpanel")).toHaveAccessibleName("設定");
    await close.click();
    await expect(panel).toBeHidden();
    if (width === 667) {
      const cabinet = page.locator("main");
      const before = await cabinet.boundingBox();
      if (!before) throw Error("missing cabinet");
      expect(before.x + before.width / 2).toBeCloseTo(width / 2, 0);
      await page.click("#debugToggle");
      for (const selector of ["#debugPanel", "#debugClose"]) {
        const rect = await page.locator(selector).boundingBox();
        if (!rect) throw Error("missing " + selector);
        expect(rect.x).toBeGreaterThanOrEqual(left);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width - right);
      }
      expect(await cabinet.boundingBox()).toEqual(before);
      await page.click("#debugClose");
      await expect(page.locator("#debugPanel")).toBeHidden();
      expect(await cabinet.boundingBox()).toEqual(before);
    }
  }
  await session.detach();
}

test.describe("タッチ端末の設定画面", () => {
  test.use({ hasTouch: true });
  test("縦画面と横画面の全体を使い、配列・配当表に切り替えても同じ大きさを保つ", async ({
    page,
  }) => {
    await page.goto("/");
    for (const [width, height] of [
      [393, 852],
      [852, 393],
    ]) {
      await page.setViewportSize({ width, height });
      await page.tap("#menu");
      const panel = page.locator("#panel");
      const box = { x: 0, y: 0, width, height };
      expect(await panel.boundingBox()).toEqual(box);
      for (const tab of await panel.getByRole("tab").all()) {
        await tab.tap();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        expect(await panel.boundingBox()).toEqual(box);
      }
      await panel.getByRole("heading", { name: "遊び方・設定" }).tap();
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(page.locator("#menu")).toBeFocused();
      await page.tap("#data");
      expect(await panel.boundingBox()).toEqual(box);
      for (const id of ["openAnalysis", "transfer"]) {
        await page.locator("#" + id).tap();
        expect(await panel.boundingBox()).toEqual(box);
        await panel.getByRole("button", { name: "遊技データに戻る" }).tap();
        expect(await panel.boundingBox()).toEqual(box);
        await expect(panel.locator("#panelTitle")).toHaveText("遊技データ");
      }
      await panel.getByRole("button", { name: "閉じる" }).tap();
      await expect(panel).toBeHidden();
      await expect(page.locator("#data")).toBeFocused();
    }
  });
});
