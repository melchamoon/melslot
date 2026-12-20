import type { Page } from "@playwright/test";
import { forceDetails } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

const concealed = async (page: Page, kind: string) => {
  const session = kind !== "song" && kind !== "hold";
  await expect(page.locator("#suspense")).toBeVisible({ visible: !session });
  await expect(page.locator("#failure")).toHaveCount(0);
  await expect(page.locator("#recap")).toBeHidden();
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator("#event")).toBeEmpty();
  if (!session) await expect(page.locator(".lcd .lyric")).toBeEmpty();
  await expect(page.locator(".light-guide, .frame[data-reveal]")).toHaveCount(
    0,
  );
};

const cases = [
  ["cz", "cz", "セッション失敗", { result: "fail" }],
  ["high", "high", "超セッション失敗", { result: "fail" }],
  ["extra", "extra", "和楽器セッション失敗", { result: "fail" }],
  [
    "fail8",
    "song",
    "チャレンジ失敗",
    { songGame: "3", game: "8", route: "short", prize: "" },
  ],
  [
    "fail16",
    "song",
    "チャレンジ失敗",
    { songGame: "3", game: "16", route: "retry", prize: "" },
  ],
  [
    "hold",
    "hold",
    "チャレンジ失敗",
    { phase: "intro", hold: "", move: "1", holdTotal: "2", holdLeft: "1" },
  ],
] as const;
for (const [flag, kind, title, settings] of cases) {
  test(
    flag + " 失敗は第3停止で伏せ、告知を3停止・BET・再読込後の次レバーまで保つ",
    async ({ page }, info) => {
      await observeTakes(page);
      const failures = async () =>
        (await playLog(page)).filter(({ key }) => key === "failure");
      await page.addInitScript(() => {
        Math.random = () => 0.98;
      });
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto("/");
      await readyTakes(page);
      await forceDetails(page, flag, settings);
      await page.click("#lowerPanel");
      for (const k of "213") await page.keyboard.press(k);
      // The local song and story reservations first enter the challenge.
      if (kind === "song" || kind === "hold") {
        await page.click("#lowerPanel");
        for (const k of "132") await page.keyboard.press(k);
      }
      await concealed(page, kind);
      await page.click("#menu");
      await page.click("#ok");
      await concealed(page, kind);
      await page.reload();
      await concealed(page, kind);
      await readyTakes(page);
      expect(await failures()).toHaveLength(0);
      const recap = page.locator("#recap");
      if (kind === "extra") {
        await page.keyboard.press("b");
        await concealed(page, kind);
      }
      await page.click("#lowerPanel");
      const layer = page.locator("#failure");
      if (kind === "extra") {
        await expect(page.locator(".frame")).toHaveAttribute(
          "data-reveal",
          "freeze",
        );
        await expect(layer).toHaveCount(0);
        expect(await failures()).toHaveLength(0);
        await expect(page.locator(".spinning")).toHaveCount(0);
      }
      await expect(recap).toBeHidden();
      await expect(layer).toHaveAttribute("data-kind", kind, { timeout: 7500 });
      await expect(layer.locator("b")).toHaveText(title);
      expect(await failures()).toHaveLength(1);
      if (kind === "hold") {
        await expect(layer.locator("span, .last-echo")).toHaveCount(0);
        await expect(layer.locator("b em")).toHaveText("失敗");
        await expect(layer).toHaveText("チャレンジ失敗");
        await expect(layer.locator("strong")).toHaveCount(0);
        await expect(layer.locator("small")).toHaveCount(0);
      } else {
        if (kind === "song")
          await expect(layer).toHaveText(
            "チャレンジ失敗あのフレーズ、もう一度やろう。",
          );
        await expect(layer.locator("strong")).toHaveCount(0);
        await expect(layer.locator("small")).toHaveText(/\S/);
        await expect(layer.locator("small")).toHaveCSS(
          "border-left-width",
          "0px",
        );
      }
      if (kind === "extra") {
        await expect(layer.locator("span")).toHaveText("祭りのあと");
        await expect(layer.locator("small")).toContainText("払出");
      }
      await expect(layer).toHaveCSS("pointer-events", "none");
      await expect(page.locator("#suspense")).toBeHidden();
      await expect(
        page.locator(".light-guide,.frame[data-reveal]"),
      ).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await expect(page.locator(".stops button:enabled")).toHaveCount(3);
      await page.screenshot({
        animations: "disabled",
        path: "test-results/" + info.project.name + "/failure-" + flag + ".png",
      });
      const copy = (await layer.textContent())!;
      await page.click(".reel:nth-child(2)");
      await expect(layer).toHaveText(copy);
      await expect(page.locator(".spinning")).toHaveCount(2);
      expect(await failures()).toHaveLength(1);
      await page.reload();
      await expect(layer).toHaveText(copy);
      expect(await failures()).toHaveLength(0);
      await expect(page.locator(".spinning")).toHaveCount(2);
      for (const key of "13") {
        await page.keyboard.press(key);
        await expect(layer).toHaveText(copy);
        await expect(page.locator("#suspense")).toBeHidden();
        await expect(
          page.locator("#event,.lcd .lyric").filter({ hasText: /./ }),
        ).toHaveCount(0);
      }
      await page.click("#menu");
      await page.click("#ok");
      await expect(layer).toHaveText(copy);
      await page.reload();
      await expect(layer).toHaveText(copy);
      await expect(page.locator("#lowerPanel")).toHaveAttribute(
        "data-action",
        kind === "extra" ? "bet" : "start",
      );
      await page.keyboard.press("b");
      if (kind === "extra") {
        await expect(layer).toHaveCount(0);
        await expect(recap).toBeVisible();
        await page.reload();
        await expect(recap).toBeVisible();
      } else await expect(layer).toHaveText(copy);
      await page.click("#lowerPanel");
      await expect(recap).toBeHidden();
      await expect(layer).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
    },
  );
}
