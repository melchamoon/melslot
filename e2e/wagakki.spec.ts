import type { Page } from "@playwright/test";
import { forceDetails } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test.use({ viewport: { width: 320, height: 568 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
    document.addEventListener("animationstart", (event) => {
      if (!(event.target instanceof HTMLElement)) return;
      const { wagakki } = event.target.dataset;
      if (wagakki && event.animationName === "wagakki-note")
        document.body.dataset.strokes =
          (document.body.dataset.strokes ?? "") + wagakki[0];
    });
  });
  await page.goto("/");
});

async function begin(page: Page, kind = "extra", game = 1) {
  await forceDetails(page, kind, {
    result: "miss",
    game: String(game),
    role: "replay",
    lock: "0",
  });
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function finish(page: Page) {
  for (const key of "321") await page.keyboard.press(key);
}

test("上位CZは専用の和楽器の舞台で全10小節。押すたびに太鼓と三味線が応える", async ({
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
  await expect(screen.locator("#stage")).toHaveText("上位CZ 和楽器セッション");
  await expect(screen.locator("#count")).toHaveText("残り 10 G");
  const phrase = screen.locator("#phrase");
  await expect(phrase).toHaveAccessibleName("全10小節のうち0小節終了");
  await expect(phrase.locator("i")).toHaveCount(10);
  await expect(screen.locator("#backdrop video")).toHaveCount(0);
  await expect(screen.locator(".lyric")).toContainText(/太鼓|三味線|三の糸/);
  await expect(body).toHaveAttribute("data-strokes", "t");
  await page.keyboard.press("2");
  await expect(body).toHaveAttribute("data-strokes", "ts");
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator("[data-wagakki]")).toHaveCount(0);
  await page.keyboard.press("1");
  await expect(body).toHaveAttribute("data-strokes", "tst");
  await page.keyboard.press("3");
  await expect(body).toHaveAttribute("data-strokes", "tsts");
  await expect(phrase.locator(".past")).toHaveCount(1);
  await expect(phrase.locator(".playing")).toHaveCount(1);
  await expect(page.locator("[data-wagakki]")).toHaveCount(0);
  await page.reload();
  await expect(phrase.locator(".past")).toHaveCount(1);
  await expect(page.locator("[data-wagakki]")).toHaveCount(0);
  await begin(page, "extra", 9);
  await expect(body).toHaveAttribute("data-strokes", /^(ts|st)$/);
  await expect(phrase.locator(".past")).toHaveCount(8);
});

// A real handset keeps its viewport while the debug drawer opens. Create
// each size before navigation so no queued resize closes a later drawer.
for (const width of [320, 390, 1440]) {
  test.describe(width + "px", () => {
    test.use({ viewport: { width, height: width > 320 ? 890 : 568 } });
    test("上位CZの見出し・十の印・残りGと吹き出しが重ならない", async ({
      page,
    }) => {
      await begin(page);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const [title, bars, count] = await Promise.all(
        ["stage", "phrase", "count"].map((id) =>
          page.locator("#" + id).evaluate((el) => {
            const { x, right } = el.getBoundingClientRect();
            return { x, right, overflow: el.scrollWidth - el.clientWidth };
          }),
        ),
      );
      // On the stage illustration the hair starts at 11%, the faces end at
      // 49% and the drumhead begins at 82%. Keep both clear of the dialogue.
      const { hud, top, bottom } = await page.locator(".lcd").evaluate((el) => {
        const lcd = el.getBoundingClientRect();
        const box = el.querySelector(".lyric")!.getBoundingClientRect();
        const stage = el.querySelector("#stage")!.getBoundingClientRect();
        return {
          hud: (stage.bottom - lcd.top) / lcd.height,
          top: (box.top - lcd.top) / lcd.height,
          bottom: (box.bottom - lcd.top) / lcd.height,
        };
      });
      expect(hud).toBeLessThan(0.11);
      expect(top).toBeGreaterThan(0.49);
      expect(bottom).toBeLessThan(0.82);
      expect(title.right).toBeLessThanOrEqual(bars.x);
      expect(bars.right).toBeLessThanOrEqual(count.x);
      expect([title.overflow, bars.overflow, count.overflow]).toEqual([
        0, 0, 0,
      ]);
    });
  });
}

test("上位CZから通常・超CZに移ると和楽器と10小節の表示を取り除く", async ({
  page,
}) => {
  await begin(page);
  await expect(page.locator("#phrase i")).toHaveCount(10);
  for (const kind of ["cz", "high"]) {
    await finish(page);
    await begin(page, kind);
    await expect(page.locator(".lcd")).toHaveCSS(
      "background-image",
      /session\.jpg/,
    );
    await expect(page.locator("[data-wagakki]")).toHaveCount(0);
    await expect(page.locator("#phrase i")).toHaveCount(8);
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
    await expect(page.locator("#phrase i.past")).toHaveCount(7);
    await expect(page.locator("#phrase i.playing")).toHaveCSS(
      "animation-name",
      "none",
    );
    await finish(page);
    await expect(page.locator("#phrase i.past")).toHaveCount(8);
    await expect(page.locator("[data-wagakki]")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveAttribute("data-strokes");
  }
});
