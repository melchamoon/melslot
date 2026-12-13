import { expect, test } from "./fixtures.ts";

for (const motion of ["no-preference", "reduce"] as const) {
  test(`起動待機中の3つのシャッターは最初のリールと交代する（${motion}）`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
    let release!: () => void;
    const pending = new Promise<void>((done) => {
      release = done;
    });
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() === "script") await pending;
      await route.continue();
    });
    const reelBox = page.locator("#reels");
    const shutter = page.locator(".reel-warmup");
    const pad = page.locator("#lowerPanel");
    const bounds = () =>
      Promise.all([
        reelBox.boundingBox(),
        page.locator(".console").boundingBox(),
      ]);
    let initial;
    try {
      await page.goto("/", { waitUntil: "commit" });
      await expect(shutter).toHaveCSS("display", "flex");
      await expect(
        page.getByRole("status").filter({ hasText: "準備中" }),
      ).toBeVisible();
      await expect(page.locator("#reels:empty")).toBeVisible();
      const ramp = await shutter.locator("i").evaluateAll((plates) =>
        plates.map((element) => {
          const style = getComputedStyle(element, "::after");
          if (style.animationName === "none") return null;
          return [
            parseFloat(style.animationDelay),
            style.animationIterationCount,
          ];
        }),
      );
      expect(ramp).toEqual(
        motion === "reduce"
          ? [null, null, null]
          : [
              [0, "1"],
              [0.22, "1"],
              [0.44, "1"],
            ],
      );
      await expect(pad).toHaveCSS("pointer-events", "none");
      await page.keyboard.press("Tab");
      await expect(page.locator("main button:focus")).toHaveCount(0);
      initial = await bounds();
      expect(initial[0]).toEqual(await shutter.boundingBox());
    } finally {
      release();
    }
    await expect(reelBox.locator(".reel")).toHaveCount(3);
    await expect(shutter).toBeHidden();
    expect(await bounds()).toEqual(initial);
    await pad.click();
    await expect(page.locator(".spinning")).toHaveCount(3);
  });
}
