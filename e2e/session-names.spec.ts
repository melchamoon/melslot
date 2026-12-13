import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { selectFlag } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const legacy = /[cｃ][zｚ]|前兆|変換/iu;
const names = ["セッション", "超セッション", "和楽器セッション"];

async function labels(page: Page, selector: string) {
  const surface = page.locator(selector);
  await expect(surface).not.toContainText(legacy);
  const repeated = await surface.evaluate((root) => {
    const reader = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = reader.nextNode(); node; node = reader.nextNode()) {
      if (/セッション\s*セッション/.test(node.textContent ?? ""))
        return node.textContent;
    }
    return "";
  });
  expect(repeated).toBe("");
  const hiddenText = await surface.evaluate((root) =>
    [...root.querySelectorAll("[aria-label],[title],[alt]")]
      .flatMap((el) =>
        ["aria-label", "title", "alt"].map((key) => el.getAttribute(key) ?? ""),
      )
      .join(" "),
  );
  expect(hiddenText).not.toMatch(legacy);
  expect(
    await surface.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
}

test("旧履歴と保存メッセージの表記を更新。320pxのメニュー、集計、デバッグも同じ呼び方", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const state = initial();
  state.message = "上位CZ 突入！";
  state.history = [
    "通常CZ突入！",
    "高期待度ｃｚ",
    "上位ＣＺ 和楽器セッション",
    "セッション CZ",
    "cz 超セッション",
  ].map((label, index) => ({ g: 5 - index, label, diff: 20 }));
  state.games = 5;
  state.cz = 2;
  await page.goto("/");
  await page.evaluate(
    (s) =>
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s, levels: {}, sound: false }),
      ),
    state,
  );
  await page.reload();
  await expect(page.locator("#event")).toContainText("和楽器セッション");
  await expect(page.locator(".lcd")).not.toContainText(legacy);
  await labels(page, "#event");
  await page.click("#menu");
  await page.selectOption("#signal", "win");
  await page.selectOption("#moviesMode", "major");
  await expect(page.locator("#signalHint")).toContainText(names[2]);
  const gap = await page
    .locator("#moviesMode")
    .evaluate((el: HTMLSelectElement) => {
      const style = getComputedStyle(el);
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.font = style.fontSize + " " + style.fontFamily;
      return (
        el.clientWidth - ctx.measureText(el.selectedOptions[0].label).width
      );
    });
  // Leave room for the native arrow and the horizontal padding.
  expect(gap).toBeGreaterThanOrEqual(35);
  await labels(page, "#panel");
  await page.click("#ok");
  await page.click("#data");
  await expect(page.locator("#history > div span:nth-child(2)")).toHaveText([
    "セッション突入！",
    names[1],
    names[2],
    names[0],
    names[1],
  ]);
  await labels(page, "#panel");
  const rows = await page.locator("#openAnalysis").evaluate((el) => {
    const label = document.createRange();
    label.selectNodeContents(el);
    return new Set(
      [...label.getClientRects()].map((box) => Math.round(box.top)),
    ).size;
  });
  expect(rows).toBe(1);
  await page.click("#openAnalysis");
  await expect(
    page.locator("#analysis").getByRole("rowheader", { name: "花揃い当選" }),
  ).toBeVisible();
  const success = page.locator("#analysis table").filter({ hasText: "成功率" });
  for (const name of names)
    await expect(
      success.getByRole("rowheader", { name, exact: true }),
    ).toBeVisible();
  await labels(page, "#panel");
  await page.click("#panel .close-button");
  await selectFlag(page, "practice16");
  await expect(page.locator("#force option:checked")).toHaveText(
    "後半へ続行 → クリア",
  );
  await labels(page, "#debugPanel");
  await selectFlag(page, "cz");
  await page.check("#useDetails");
  await expect(page.locator("#force option")).toHaveText(names);
  await labels(page, "#debugPanel");
});

test("RUSH回数を保ち、通常と上位の楽器別ステージやアンコールはATを表示しない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const s = initial();
  s.mode = "rush";
  s.moviesMode = "off";
  s.at = 17;
  s.games = 200;
  s.left = 8;
  s.message = "AT継続";
  for (const upper of [false, true]) {
    for (const [phase, track, name] of [
      ["main", "drum", "ドラムRUSH"],
      ["main", "guitar", "ギターRUSH"],
      ["st", "guitar", "アンコール"],
    ] as const) {
      await page.evaluate(
        (state) =>
          localStorage.setItem(
            "melslot.v1",
            JSON.stringify({ s: state, levels: {}, sound: false }),
          ),
        { ...s, upper, phase, track },
      );
      await page.reload();
      await expect(page.locator("header .stat:has(#at) small")).toHaveText(
        "RUSH",
      );
      await expect(page.locator("#at")).toHaveText("17");
      await expect(page.locator("#stage")).toHaveText(
        (upper ? "上位" : "") + name,
      );
      await expect(page.locator("#event")).toHaveText("RUSH継続");
      await expect(page.locator(".lcd")).not.toContainText(
        /(^|[^a-zａ-ｚ])[aａ][tｔ](?![a-zａ-ｚ])/i,
      );
    }
  }
});
