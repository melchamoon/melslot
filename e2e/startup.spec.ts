import { addSaveInitScript } from "./save-script.ts";
import { initial } from "../src/engine/game.ts";
import { key } from "../src/storage.ts";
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

    const loading = page.getByRole("status").filter({ hasText: /^Loading$/ });
    const cabinet = page.locator("#cabinet");
    try {
      await page.goto("/", { waitUntil: "commit" });
      await expect(loading).toBeVisible();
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
