import { pathToFileURL } from "node:url";
import { expect, test } from "./fixtures.ts";

const credit = "効果音：hitoshi by Senses Circuit";
const homepage = "https://www.senses-circuit.com/";

for (const [edition, path] of [
  ["ローカル", "/"],
  ["本番", "http://127.0.0.1:4374/"],
  ["単体HTML", pathToFileURL("standalone/melslot.html").href],
]) {
  test(
    edition + "の狭い画面でもクレジットを読んで遊技に戻れる",
    async ({ page, context }) => {
      const standalone = path.startsWith("file:");
      if (standalone) await context.setOffline(true);
      await page.setViewportSize({ width: 320, height: 568 });
      await page.addInitScript(() => {
        Math.random = () => 0.99;
      });
      await page.goto(path);
      if (standalone)
        await expect(page.locator("#notices")).toContainText(
          credit + " " + homepage,
        );
      await page.click("#lowerPanel");
      await page.keyboard.press("2");
      const save = () =>
        page.evaluate(() => localStorage.getItem("melslot.v1"));
      const before = await save();
      expect(before).toBeTruthy();

      await page.click("#menu");
      const panel = page.locator("#credits");
      const sound = panel.getByRole("link", { name: credit, exact: true });
      await expect(sound).toBeHidden();
      await panel.locator("summary").click();
      await expect(sound).toHaveAttribute("href", homepage);
      await expect(panel).toContainText("melchamoon/melzon");
      const font = panel.getByRole("link", { name: /Dela Gothic One/ });
      await expect(font).toContainText(
        "Copyright 2020 The Dela Gothic Project Authors",
      );
      await expect(font).toContainText("SIL Open Font License 1.1");
      const links = panel.getByRole("link");
      await expect(links).toHaveCount(3);
      for (const link of await links.all()) {
        await expect(link).toBeInViewport({ ratio: 0.99 });
        await expect(link).toHaveAttribute("target", "_blank");
        await expect(link).toHaveAttribute("rel", "noopener noreferrer");
        await expect(link).not.toHaveAttribute("href", /\.(wav|mp3|zip)$/);
        expect(
          await link.evaluate(
            (el) => el.clientHeight >= 44 && el.scrollWidth <= el.clientWidth,
          ),
        ).toBe(true);
      }
      await expect(page.locator("#ok")).toBeInViewport({ ratio: 0.99 });
      const license = await font.evaluate(async (a: HTMLAnchorElement) =>
        (await fetch(a.href)).text(),
      );
      expect(license).toContain("SIL OPEN FONT LICENSE Version 1.1");
      expect(license).toContain("DISCLAIMER");
      if (!standalone) {
        // Exercise a real new tab without contacting the external provider.
        await context.route(homepage, (route) =>
          route.fulfill({ body: "credit", contentType: "text/html" }),
        );
        const [tab] = await Promise.all([
          context.waitForEvent("page"),
          sound.click(),
        ]);
        await expect(tab.locator("body")).toHaveText("credit");
        expect(await tab.evaluate(() => window.opener === null)).toBe(true);
        await tab.close();
      }
      await page.click("#ok");
      await expect(page.locator("#panel")).toBeHidden();
      expect(await save()).toBe(before);
      await expect(page.locator(".spinning")).toHaveCount(2);
      for (const key of "13") await page.keyboard.press(key);
      await expect(page.locator("#games")).toHaveText("1");
    },
  );
}
