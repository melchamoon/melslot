import { afterSkillIntro } from "./save.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { openConditions } from "./debug.ts";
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

test("320pxのメニュー、集計、デバッグもセッションの呼び方をそろえる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const state = initial();
  state.games = 5;
  state.cz = 2;
  await page.goto("/");
  await page.evaluate(
    (s) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, levels: {}, sound: false }),
      ),
    state,
  );
  await page.reload();
  await expect(page.locator(".lcd")).not.toContainText(legacy);
  await labels(page, "#event");
  await page.click("#menu");
  await page.click("#howtoTab");
  const guide = page.getByRole("tabpanel", { name: "遊び方" });
  for (const name of ["セッション", "超セッション", "上位セッション"])
    await expect(guide.getByText(name, { exact: true })).toBeVisible();
  await labels(page, "#panel");
  await page.click("#ok");
  await page.click("#data");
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
    page
      .locator("#analysis")
      .getByRole("rowheader", { name: "セッション柄揃い", exact: true }),
  ).toBeVisible();
  const success = page.locator("#analysis table").filter({ hasText: "成功率" });
  for (const name of names)
    await expect(
      success.getByRole("rowheader", { name, exact: true }),
    ).toBeVisible();
  await labels(page, "#panel");
  await page.click("#panel .close-button");
  await openConditions(page, "flag:practice16");
  await expect(page.locator("#drawSheetTitle")).toHaveText(
    "当選済み・ギター練習へ続行",
  );
  await labels(page, "#debugPanel");
  for (const [i, flag] of ["cz", "high", "extra"].entries()) {
    await openConditions(page, "flag:" + flag);
    await expect(page.locator("#drawSheetTitle")).toHaveText(names[i]);
    await labels(page, "#debugPanel");
  }
  await openConditions(page, "flag:boost");
  await expect(
    page.locator('#draw-boostPhase label:has([value="stage"])'),
  ).toHaveText("特訓場から");
});

test("RUSH回数を保ち、上位RUSHの楽器名に赤い超を付け、ATと上位の接頭辞を表示しない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const s = initial();
  s.mode = "rush";
  s.at = 17;
  s.games = 200;
  s.skills = afterSkillIntro();
  s.left = 8;
  for (const upper of [false, true]) {
    for (const [phase, track, name] of [
      ["main", "drum", "ドラムRUSH"],
      ["main", "guitar", "ギターRUSH"],
      ["st", "guitar", "アンコールRUSH"],
    ] as const) {
      await page.evaluate(
        (state) =>
          window.testSave.setItem(
            "melslot.v3",
            JSON.stringify({ s: state, levels: {}, sound: false }),
          ),
        { ...s, upper, phase, track, message: "RUSH継続" },
      );
      await page.reload();
      await expect(page.locator("header .stat:has(#at) small")).toHaveText(
        "RUSH",
      );
      await expect(page.locator("#at")).toHaveText("17");
      const shown = upper && phase === "main" ? "超" + name : name;
      await expect(page.locator("#stage")).toHaveText(shown);
      await expect(page.locator("#stage .stage-super")).toHaveCount(
        shown === name ? 0 : 1,
      );
      if (shown !== name)
        await expect(page.locator("#stage .stage-super")).toHaveCSS(
          "color",
          "rgb(255, 43, 61)",
        );
      await expect(page.locator("#event")).toHaveText("RUSH継続");
      await expect(page.locator(".lcd")).not.toContainText(
        /上位|(^|[^a-zａ-ｚ])[aａ][tｔ](?![a-zａ-ｚ])/i,
      );
    }
  }
});
