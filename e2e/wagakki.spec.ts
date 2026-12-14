import type { Page } from "@playwright/test";
import { forceDetails } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test.use({ viewport: { width: 320, height: 568 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
    // Catch even a hit removed before the next animation frame.
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes)
        for (const node of addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          const { wagakki } = node.dataset;
          if (wagakki)
            document.body.dataset.strokes =
              (document.body.dataset.strokes ?? "") + wagakki[0];
        }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/");
});

async function begin(page: Page, kind = "extra", game = 1) {
  await forceDetails(page, kind, {
    result: "miss",
    game: String(game),
    role: "replay",
    freeze: "none",
  });
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function finish(page: Page) {
  for (const key of "321") await page.keyboard.press(key);
}

test("和楽器の打点はレバー時だけ。各停止とメニュー復帰で楽器を光らせない", async ({
  page,
}) => {
  await begin(page);
  const screen = page.locator(".lcd");
  const body = page.locator("body");
  await expect(screen).toHaveCSS("background-image", /wagakki\.jpg/);
  const ratio = await screen.evaluate(async (lcd) => {
    const url = getComputedStyle(lcd).backgroundImage.match(
      /^url\(["']?(.+?)["']?\)$/,
    );
    const still = new Image();
    still.src = url?.[1] ?? "";
    await still.decode();
    return still.naturalWidth / still.naturalHeight;
  });
  expect(ratio).toBeCloseTo(16 / 9, 2);
  await expect(screen.locator("#stage")).toHaveText("和楽器セッション");
  await expect(screen.locator("#count")).toHaveText("残り 10 G");
  await expect(screen.locator("#phrase")).toHaveCount(0);
  await expect(screen.locator("#backdrop video")).toHaveCount(0);
  await expect(screen.locator(".lyric")).toContainText(/太鼓|三味線|三の糸/);
  await expect(body).toHaveAttribute("data-strokes", "t");
  await page.keyboard.press("2");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(screen.locator("[data-wagakki]")).toHaveCount(0);
  await expect(body).toHaveAttribute("data-strokes", "t");
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator("[data-wagakki]")).toHaveCount(0);
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(1);
  await expect(body).toHaveAttribute("data-strokes", "t");
  await page.keyboard.press("3");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(body).toHaveAttribute("data-strokes", "t");
  await expect(screen).toHaveCSS("background-image", /wagakki\.jpg/);
  await expect(screen.locator("#count")).toHaveText("残り 9 G");
  await expect(page.locator("[data-wagakki]")).toHaveCount(0);
  await page.reload();
  await expect(screen.locator("#count")).toHaveText("残り 9 G");
  await expect(screen.locator("#phrase")).toHaveCount(0);
  await expect(page.locator("[data-wagakki]")).toHaveCount(0);
  await begin(page, "extra", 9);
  await expect(body).toHaveAttribute("data-strokes", "ts");
  await expect(screen.locator("#count")).toHaveText("残り 2 G");
  await finish(page);
  await expect(screen.locator("#count")).toHaveText("残り 1 G");
  await expect(body).toHaveAttribute("data-strokes", "ts");
  await expect(screen.locator("[data-wagakki]")).toHaveCount(0);
});

test("和楽器の寄りは停止と次のゲームで巻き戻らず、メニュー中は一時停止する", async ({
  page,
}) => {
  await begin(page);
  const deck = page.locator("#backdrop");
  await expect(deck).toHaveCSS("animation-name", "wagakki-pair");
  const pan = await deck.evaluateHandle((el) => el.getAnimations()[0]);
  const samePan = async () =>
    expect(
      await deck.evaluate((el, a) => el.getAnimations().includes(a), pan),
    ).toBe(true);
  for (const key of "231") {
    await page.keyboard.press(key);
    await samePan();
  }
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.click("#menu");
  await expect(deck).toHaveCSS("animation-play-state", "paused");
  await page.click("#ok");
  await expect(deck).toHaveCSS("animation-play-state", "running");
  await samePan();
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#count")).toHaveText("残り 9 G");
  await samePan();
});

// A real handset keeps its viewport while the debug drawer opens. Create
// each size before navigation so no queued resize closes a later drawer.
for (const width of [320, 390, 1440]) {
  test.describe(width + "px", () => {
    test.use({ viewport: { width, height: width > 320 ? 890 : 568 } });
    test("和楽器セッションの見出し・残りGと吹き出しが重ならない", async ({
      page,
    }) => {
      await begin(page);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const [title, count] = await Promise.all(
        ["stage", "count"].map((id) =>
          page.locator("#" + id).evaluate((el) => {
            const { x, right } = el.getBoundingClientRect();
            return { x, right, overflow: el.scrollWidth - el.clientWidth };
          }),
        ),
      );
      // Measure the pictured landmarks in the moving frame, accounting for
      // the 1152 × 648 source's headroom and the dialogue above the drum.
      const views = await page.locator("#backdrop").evaluate((art) => {
        const move = art.getAnimations()[0];
        const timing = move.effect!.getComputedTiming();
        move.pause();
        const lcd = art.closest(".lcd")!;
        const headerBottom = Math.max(
          ...[...lcd.querySelectorAll("#stage, #count")].map(
            (el) => el.getBoundingClientRect().bottom,
          ),
        );
        const bubble = lcd.querySelector(".lyric")!.getBoundingClientRect();
        return [0, 0.5, 1].map((t) => {
          move.currentTime =
            (timing.delay ?? 0) + (2 + t) * Number(timing.duration);
          const frame = art.getBoundingClientRect();
          const y = (pixel: number) => frame.top + (pixel / 648) * frame.height;
          return {
            center: frame.left + frame.width / 2,
            hair: y(68) - headerBottom,
            chin: bubble.top - y(306),
            drum: y(536) - bubble.bottom,
            bridge: lcd.getBoundingClientRect().bottom - y(613),
          };
        });
      });
      expect(views[0].center).toBeGreaterThan(views[2].center);
      for (const { hair, chin, drum, bridge } of views)
        expect(Math.min(hair, chin, drum, bridge)).toBeGreaterThan(0);
      expect(title.right).toBeLessThanOrEqual(count.x);
      expect([title.overflow, count.overflow]).toEqual([0, 0]);
    });
  });
}

test("和楽器・通常・超の各セッションは進捗マスを出さず右上に残りGを示す", async ({
  page,
}) => {
  await begin(page);
  const count = page.locator("#count");
  await expect(count).toBeVisible();
  await expect(count).toHaveText("残り 10 G");
  await expect(page.locator("#phrase")).toHaveCount(0);
  for (const kind of ["cz", "high"]) {
    await finish(page);
    await begin(page, kind);
    await expect(page.locator(".lcd")).toHaveCSS(
      "background-image",
      /session\.jpg/,
    );
    await expect(page.locator("[data-wagakki]")).toHaveCount(0);
    await expect(page.locator("#backdrop")).toHaveCSS(
      "animation-name",
      "session-pair",
    );
    await expect(page.locator("#stage")).toHaveText(
      kind === "cz" ? "セッション" : "超セッション",
    );
    await expect(count).toBeVisible();
    await expect(count).toHaveText("残り 8 G");
    await expect(page.locator("#phrase")).toHaveCount(0);
  }
});

test("軽量・演出オフ・動きの抑制中も上位CZの進み具合は分かり、光は静止する", async ({
  page,
}) => {
  for (const mode of ["major", "off", "all"]) {
    if (mode === "all") await page.emulateMedia({ reducedMotion: "reduce" });
    await page.click("#menu");
    await page.selectOption("#moviesMode", mode);
    await page.click("#ok");
    await begin(page, "extra", 8);
    await expect(page.locator("#backdrop")).toHaveCSS("animation-name", "none");
    await expect(page.locator("#count")).toHaveText("残り 3 G");
    await expect(page.locator("#phrase")).toHaveCount(0);
    await finish(page);
    await expect(page.locator("#count")).toHaveText("残り 2 G");
    await expect(page.locator("[data-wagakki]")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveAttribute("data-strokes");
  }
});
