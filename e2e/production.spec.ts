import type { Page } from "@playwright/test";
import { productionURL } from "./ports.ts";
import { test, expect } from "./fixtures.ts";
import { initial } from "../src/engine/game.ts";
import { key } from "../src/storage.ts";
import { sealRecord } from "../src/save-codec.ts";
import { version } from "../tools/version.ts";

const production = productionURL;
const read = (page: Page) =>
  page.evaluate((k) => JSON.parse(window.testSave.getItem(k)!), key);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.97;
  });
});
test("本番は台だけを中央に表示し、URLやメニューからデバッグ機能を呼び出せない", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(production + "?debug=1&setting=5&force=at&auto=true");
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(page.locator("#start,#fast,main #payoutTable")).toHaveCount(0);
  const missing = page.locator(
    "#debugPanel,#debugToggle,#queued,#auto,#autoSpeedStep,#setting,#autoSpeed,#autoLimit,#autoPause,#reelWait,#keepAwake," +
      "#addGames,#resetData,#unlockSkills,#resetSkills,[data-demo],[data-preview],[data-startup],[data-setting]," +
      "[data-draw],[data-edit],[data-visit],[data-talk],#drawFields,#queueFlag,#undoReset,#drawSummary,#previewCredit,#previewGuide,#cancelCreditPreview",
  );
  await expect(missing).toHaveCount(0);
  const cabinet = await page.locator("main").boundingBox();
  if (!cabinet) throw Error("missing cabinet");
  expect(cabinet.x + cabinet.width / 2).toBeCloseTo(683, 0);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/production.png",
  });
  await page.click("#menu");
  await expect(missing).toHaveCount(0);
  await expect(page.locator("#panel")).not.toContainText(
    /オート|台設定|強制フラグ/,
  );
  await expect(page.locator("#settingsTabPanel > :last-child")).toHaveText(
    "バージョン " + version(),
  );
  await page.click("#stripGuide");
  await expect(page.locator('.strip-layout img[src$="/bar.png"]')).toHaveCount(
    3,
  );
  await expect(
    page.locator('.strip-layout img[src$="/replay.svg"]'),
  ).toHaveCount(12);
  await page.click("#payoutTable");
  const rows = page.locator(".payout");
  await expect(rows).toHaveCount(11);
  await expect(missing).toHaveCount(0);
  await expect(page.locator("#payoutBook")).not.toContainText(
    /強制フラグ|オート|台設定/,
  );
  await expect(page.locator('.payout img[src$="/replay.svg"]')).toHaveCount(5);
  for (const label of [
    "中段チェリー",
    "弱セッション目",
    "強セッション目",
    "共通ベル",
    "赤7ダブル",
    "青7",
  ])
    await expect(rows.filter({ hasText: label })).toHaveCount(1);
  await rows.filter({ hasText: "強セッション目" }).click();
  const example = page.locator("#payoutExample");
  await expect(example.locator("img")).toHaveCount(9);
  await expect(example.locator("[data-lit]")).toHaveCount(3);
  await expect(example.locator('[data-symbol="2"]')).toHaveCount(0);
  await expect(
    example.locator('i:nth-child(-n+2)[data-lit][data-symbol="6"]'),
  ).toHaveCount(2);
  await expect(
    example.locator('i:nth-child(3)[data-lit][data-symbol="7"] img'),
  ).toHaveCount(1);
  await rows.filter({ hasText: "赤7ダブル" }).click();
  await expect(
    example.locator('[data-lit] img[src$="/7-red.png"]'),
  ).toHaveCount(5);
  await expect(example).toContainText("目標 200枚");
  await expect(missing).toHaveCount(0);
  await page.click("#ok");
  await page.click("#data");
  await page.click("#openAnalysis");
  await expect(missing).toHaveCount(0);
  await expect(page.locator("#analysis")).not.toContainText("強制フラグ");
  await page.keyboard.press("Escape");
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  await page.reload();
  await expect(page.getByLabel("中リール停止")).toBeDisabled();
  for (const k of ["1", "3"]) await page.keyboard.press(k);
  await expect(page.locator("#games")).toHaveText("1");
  await expect(page.locator("#coins")).toHaveText("497");
});

test("本番は予備セーブを復元し、ローカルのセーブは読み込まない", async ({
  page,
}) => {
  const data = {
    s: { ...initial(), setting: 6, coins: 243, totalIn: 257 },
    sound: false,
  };
  await page.goto(production);
  await page.evaluate(
    ({ k, primary, backup }) => {
      localStorage.setItem(k, primary);
      localStorage.setItem(k + ".backup", backup);
    },
    {
      k: key,
      primary: sealRecord(JSON.stringify({ ...data, debug: {} }), "save", true),
      backup: sealRecord(JSON.stringify(data), "save", false),
    },
  );
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("243");
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#warning")).toContainText("予備データ");
  await page.click("#lowerPanel");
  expect((await read(page)).s.spin).toMatchObject({
    forced: false,
    setting: 6,
  });
});

test("保存データの読み込み警告は5秒で消える", async ({ page }) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addInitScript((k) => {
    localStorage.setItem(k, "{");
  }, key);
  await page.goto(production);
  const warning = page.locator("#warning");
  await expect(warning).toHaveText("保存データを読み込めませんでした");
  await expect(warning).toBeVisible();
  await page.clock.runFor(4999);
  await expect(warning).toBeVisible();
  await page.clock.runFor(1);
  await expect(warning).toBeHidden();
});

test("本番はローカル版の引き継ぎファイルを拒否し、本番のファイルを読み込む", async ({
  page,
}) => {
  const data = {
    s: { ...initial(), setting: 6, coins: 243, totalIn: 257 },
    sound: false,
  };
  await page.goto(production);
  await page.click("#data");
  await page.click("#transfer");
  const input = page.locator("#saveFile");
  const valid = sealRecord(JSON.stringify(data), "transfer", false);
  const tampered = JSON.parse(valid);
  tampered.ciphertext =
    (tampered.ciphertext[0] === "0" ? "1" : "0") + tampered.ciphertext.slice(1);
  for (const file of [
    JSON.stringify({ format: "melslot", version: 2, data }),
    sealRecord(JSON.stringify(data), "transfer", true),
    sealRecord(JSON.stringify({ ...data, debug: {} }), "transfer", false),
    sealRecord(
      JSON.stringify({ ...data, s: { ...data.s, setting: 1 } }),
      "transfer",
      false,
    ),
    sealRecord(
      JSON.stringify({ ...data, s: { ...data.s, coins: 100000 } }),
      "transfer",
      false,
    ),
    JSON.stringify(tampered),
  ]) {
    await input.setInputFiles({
      name: "invalid.melslot",
      mimeType: "application/json",
      buffer: Buffer.from(file),
    });
    await expect(page.locator("#importInfo")).toContainText("読み込めません");
    await expect(page.locator("#confirmImport")).toHaveCount(0);
    await expect(page.locator("#coins")).toHaveText("500");
  }
  await input.setInputFiles({
    name: "production.melslot",
    mimeType: "application/json",
    buffer: Buffer.from(valid),
  });
  await page.click("#confirmImport");
  await expect(page.locator("#coins")).toHaveText("243");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("243");
});

test("旧セーブや暗号文の改ざんから遊技データを復元しない", async ({ page }) => {
  await page.goto(production);
  const old = JSON.stringify({
    s: { ...initial(), setting: 6, coins: 243, totalIn: 257 },
    sound: false,
  });
  await page.evaluate((raw) => {
    localStorage.setItem("melslot.v2", raw);
    localStorage.setItem("melslot.v2.backup", raw);
  }, old);
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("500");
  const sealed = JSON.parse(sealRecord(old, "save", false));
  sealed.ciphertext =
    (sealed.ciphertext[0] === "0" ? "1" : "0") + sealed.ciphertext.slice(1);
  await page.evaluate(
    ({ k, raw }) => {
      localStorage.setItem(k, raw);
      localStorage.setItem(k + ".backup", raw);
    },
    { k: key, raw: JSON.stringify(sealed) },
  );
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(page.locator("#warning")).toContainText("読み込めませんでした");
});
