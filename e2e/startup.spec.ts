import { addSaveInitScript } from "./save-script.ts";
import { initial } from "../src/engine/game.ts";
import { key } from "../src/storage.ts";
import { openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

for (const hasSave of [false, true]) {
  test(`起動中は Loading を表示し、準備後に遊技画面を表示する（保存データ${hasSave ? "あり" : "なし"}）`, async ({
    page,
  }) => {
    const state = hasSave ? { ...initial(), games: 42, coins: 320 } : initial();
    if (hasSave) {
      await addSaveInitScript(
        page,
        ({ name, s }) => {
          window.testSave.setItem(name, JSON.stringify({ s, sound: false }));
        },
        { name: key, s: state },
      );
    }
    let release!: () => void;
    const pending = new Promise<void>((done) => {
      release = done;
    });
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() === "script") await pending;
      await route.continue();
    });

    const loading = page
      .getByRole("status")
      .filter({ hasText: /^\s*Loading\s*$/ });
    const cabinet = page.locator("#cabinet");
    try {
      await page.goto("/", { waitUntil: "commit" });
      await expect(loading).toBeVisible();
      // The pictures do not wait for the program either.
      for (const picture of await loading.locator("img").all())
        await expect(picture).toBeVisible();
      await expect(cabinet).toBeHidden();
      await page.keyboard.press("Tab");
      await expect(cabinet.locator(":focus")).toHaveCount(0);
    } finally {
      release();
    }

    // The scripts only start to load here. How long they take depends on the
    // machine, so wait like the fixture does, without a limit of its own.
    await loading.waitFor({ state: "hidden" });
    await expect(cabinet).toBeVisible();
    await expect(cabinet.locator("#games")).toHaveText(String(state.games));
    await expect(cabinet.locator("#coins")).toHaveText(String(state.coins));
    await expect(cabinet.locator(".reel")).toHaveCount(3);
    await cabinet.locator("#lowerPanel").click();
    await expect(cabinet.locator(".spinning")).toHaveCount(3);
  });
}

test.describe("起動画面の切り替わり", () => {
  test.use({ startupMotion: true, reducedMotion: "no-preference" });

  test("読み込みが長いときは、二人が跳んでから遊技画面に替わる", async ({
    page,
  }) => {
    // Stop the moment that the screen stays at least, so that the load is long.
    await page.addInitScript(() => {
      const pause = new CSSStyleSheet();
      pause.replaceSync("#startupLoading { animation-play-state: paused }");
      document.adoptedStyleSheets.push(pause);
    });
    await page.goto("/", { waitUntil: "commit" });
    const loading = page.locator("#startupLoading");
    const cabinet = page.locator("#cabinet");
    // The program has started and has every face it asks for.
    await expect(page.locator(".reel")).toHaveCount(3);
    await page.waitForFunction(() =>
      [...document.fonts].every(({ status }) => status === "loaded"),
    );
    await page.waitForFunction(() => {
      const [paint] = performance.getEntriesByName("first-contentful-paint");
      return paint && performance.now() - paint.startTime > 1000;
    });
    await expect(loading).not.toHaveClass("leaving");
    await expect(cabinet).toBeHidden();

    const seen = page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const screen = document.getElementById("startupLoading");
          if (!screen) throw Error("起動画面がありません");
          const names: string[] = [];
          screen.addEventListener("animationend", ({ animationName }) => {
            names.push(animationName);
            if (animationName === "startup-fade") resolve(names);
          });
          document.adoptedStyleSheets = [];
        }),
    );
    expect(await seen).toEqual([
      "startup-hold",
      "startup-jump",
      "startup-fade",
    ]);
    await expect(loading).toHaveCount(0);
    await expect(cabinet).toBeVisible();
    await cabinet.locator("#lowerPanel").click();
    await expect(cabinet.locator(".spinning")).toHaveCount(3);
  });

  test("一瞬で読み込めたときは、起動画面を合計0.3秒だけ見せてすぐ遊べる", async ({
    page,
  }) => {
    await page.goto("/");
    await openDebug(page, "films");
    const steps = page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const seen: string[] = [];
          document.addEventListener("animationstart", (event) => {
            const { target, animationName } = event;
            if (!(target instanceof Element) || target.id !== "startupLoading")
              return;
            const style = getComputedStyle(target);
            seen.push(
              [
                animationName,
                style.animationDuration,
                style.animationDelay,
                style.pointerEvents,
              ].join(" "),
            );
            if (animationName === "startup-fade") resolve(seen);
          });
        }),
    );
    await page.click('[data-startup="0"]');
    expect(await steps).toEqual([
      "startup-hold 0.18s 0s auto",
      "startup-fade 0.12s 0s none",
    ]);
    await expect(page.locator("#startupLoading")).toHaveCount(0);
    await page.locator("#lowerPanel").click();
    await expect(page.locator(".spinning")).toHaveCount(3);
  });
});

test("デバッグから起動画面を3秒と20秒で表示してゲージを伸ばし、タップか Esc で早く終える", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
  const loading = page.locator("#startupLoading");
  const cabinet = page.locator("#cabinet");
  const show = async (seconds: number) => {
    await openDebug(page, "films");
    await page.click(`[data-startup="${seconds}"]`);
    await expect(loading).toBeVisible();
    await expect(cabinet).toBeHidden();
  };
  const progress = () =>
    loading.evaluate((screen) =>
      Number(getComputedStyle(screen).getPropertyValue("--progress")),
    );
  const gone = async () => {
    await expect(loading).toHaveCount(0);
    await expect(cabinet).toBeVisible();
  };
  for (const seconds of [3, 20]) {
    await show(seconds);
    expect(await progress()).toBe(0);
    await page.clock.runFor(seconds * 500);
    expect(await progress()).toBeGreaterThanOrEqual(48);
    expect(await progress()).toBeLessThanOrEqual(50);
    await page.clock.runFor(seconds * 500 - 100);
    await expect(loading).toBeVisible();
    expect(await progress()).toBeGreaterThanOrEqual(95);
    await page.clock.runFor(100);
    await gone();
  }
  await show(20);
  // The lever behind the picture stays where it is.
  await page.keyboard.press("Space");
  await loading.click();
  await gone();
  await expect(cabinet.locator("#games")).toHaveText("0");
  await expect(cabinet.locator(".spinning")).toHaveCount(0);
  await show(20);
  await page.keyboard.press("Escape");
  await gone();
  await page.keyboard.press("Space");
  await expect(cabinet.locator(".spinning")).toHaveCount(3);
});
