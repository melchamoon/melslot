import type { Locator } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { productionURL } from "./ports.ts";
import { expect, test } from "./fixtures.ts";

const bonusCredits = [
  "赤7シングル　明日を照らそう",
  "青7　空へ解き放て",
  "赤7ダブル・DUAL BONUS　最高のスリルを抱きしめて",
  "プロローグBONUS　終焉の薔薇",
];
const credit = "効果音：hitoshi by Senses Circuit";
const homepage = "https://www.senses-circuit.com/";
const bellCredit = "効果音：Springin’ Sound Stock";
const bellSource = "https://www.springin.org/sound-stock/category/system/";
const music = [
  ["hitoshi", "夜の公園　ループ#164", "loop164"],
  ["hitoshi", "練習　ループ#160", "loop160"],
  ["hitoshi", "和楽器セッション　ループ#158", "loop158"],
  ["hitoshi", "アンコール　ループ#10", "loop10"],
  ["hitoshi", "DUAL DRIVE　The BigFour", "the-big-four"],
  ["hitoshi", "ボーナス終了　ジングル#22", "jingle-22"],
  ["TAZ", "セッション　ループTAZ#04", "loop-taz-04"],
  ["TAZ", "ST　ループTAZ#1", "loop-taz-01"],
];

for (const [edition, path] of [
  ["ローカル", "/"],
  ["本番", productionURL],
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
        page.evaluate(() => window.testSave.getItem("melslot.v3"));
      const before = await save();
      expect(before).toBeTruthy();

      await page.click("#menu");
      await expect(page.locator("#credits")).toBeHidden();
      await page.getByRole("tab", { name: "クレジット" }).click();
      const panel = page.locator("#credits");
      const sound = panel.getByRole("link", { name: credit, exact: true });
      await expect(sound).toHaveAttribute("href", homepage);
      await expect(
        panel.getByRole("link", { name: bellCredit, exact: true }),
      ).toHaveAttribute("href", bellSource);
      if (standalone)
        await expect(page.locator("#notices")).toContainText(
          bellCredit + " " + bellSource,
        );
      await expect(
        panel.getByRole("link", { name: /Video game treasure by Mixkit/ }),
      ).toHaveAttribute("href", "https://mixkit.co/free-sound-effects/game/");
      if (standalone)
        await expect(page.locator("#notices")).toContainText(
          "Video game treasure by Mixkit (Mixkit Free License)",
        );
      await expect(
        panel.getByRole("link", { name: /New Skill 02.wav by LilMati/ }),
      ).toHaveAttribute(
        "href",
        "https://freesound.org/people/LilMati/sounds/523754/",
      );
      if (standalone)
        await expect(page.locator("#notices")).toContainText(
          "New Skill 02.wav by LilMati (CC0)",
        );
      const originals = panel
        .locator(".credit-songs")
        .first()
        .locator(":scope > span");
      await expect(originals).toHaveText(bonusCredits);
      for (const [i, title] of bonusCredits.entries()) {
        const line = originals.nth(i);
        await expect(line).toBeVisible();
        await expect
          .poll(() =>
            line.evaluate(
              (el) =>
                el.scrollWidth <= el.parentElement!.clientWidth &&
                el.scrollHeight <= el.clientHeight,
            ),
          )
          .toBe(true);
        if (standalone)
          await expect(page.locator("#notices")).toContainText(title);
      }
      for (const [artist, track, id] of music) {
        const name = "BGM：" + artist + " by Senses Circuit";
        const section = panel
          .locator(".credit-songs")
          .filter({ hasText: name });
        const url = homepage + "sounds/bgm/" + id + "/";
        await expect(section.getByText(name, { exact: true })).toBeVisible();
        await expect(
          section.locator("a").filter({ hasText: track }),
        ).toHaveAttribute("href", url);
        if (standalone) {
          const notices = page.locator("#notices");
          await expect(notices).toContainText(name + " " + homepage);
          await expect(notices).toContainText(track + " " + url);
        }
      }
      await expect(panel).not.toContainText(/melzon/i);
      await expect(panel.locator('a[href*="melzon" i]')).toHaveCount(0);
      const font = panel.getByRole("link", { name: /Dela Gothic One/ });
      await expect(font).toContainText(
        "Copyright 2020 The Dela Gothic Project Authors",
      );
      await expect(font).toContainText("SIL Open Font License 1.1");
      const links = panel.getByRole("link");
      await expect(links).toHaveCount(music.length + 5);
      await expect(panel).not.toContainText("ジングル#24");
      if (standalone)
        await expect(page.locator("#notices")).not.toContainText("jingle-24");
      for (const link of await links.all()) {
        await link.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await expect(link).toBeInViewport({ ratio: 0.99 });
        // Hit testing also catches links obscured by the sticky header.
        await link.click({ trial: true });
        await expect(link).toHaveAttribute("target", "_blank");
        await expect(link).toHaveAttribute("rel", "noopener noreferrer");
        await expect(link).not.toHaveAttribute("href", /\.(wav|mp3|zip)$/);
      }
      await measureLinks(links, "既定");
      await expect(page.locator("#ok")).toBeInViewport({ ratio: 0.99 });
      for (const face of ["10px Arial, sans-serif", "16px monospace"]) {
        const style = await page.addStyleTag({
          content: "#credits a { font: " + face + "; }",
        });
        await measureLinks(links, face);
        await style.evaluate((el) => el.parentNode?.removeChild(el));
      }
      await panel.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await expect(sound).toBeInViewport({ ratio: 0.99 });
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

async function measureLinks(links: Locator, font: string) {
  const sizes = await links.evaluateAll((rows) =>
    rows.map((link) => {
      const { clientHeight, scrollWidth, clientWidth } = link;
      const text = link.querySelector("span")!.getBoundingClientRect();
      const icon = link.querySelector("svg")!.getBoundingClientRect();
      return {
        label: link.textContent,
        clientHeight,
        scrollWidth,
        clientWidth,
        gap: icon.left - text.right,
      };
    }),
  );
  for (const size of sizes) {
    const info = font + " " + JSON.stringify(size);
    expect(size.clientHeight, info).toBeGreaterThanOrEqual(44);
    expect(size.scrollWidth, info).toBeLessThanOrEqual(size.clientWidth);
    expect(size.gap, info).toBeGreaterThan(0);
  }
}
