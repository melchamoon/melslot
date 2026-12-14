import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { previewAmount } from "../src/debug/judge.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import { key } from "../src/storage.ts";

const production = "http://127.0.0.1:4374/";
const legacy = {
  s: {
    ...initial(),
    setting: 6,
    games: 72,
    coins: 243,
    autoLimit: 10,
    autoPause: "at",
    autoSpeed: 4,
  },
  sound: false,
  force: "premium",
  levels: { voice: 36 },
  debug: {
    force: "legend",
    details: { track: "guitar", left: "2" },
    inFlight: { flag: "legend", details: { track: "drum", left: "3" } },
    autoSpeed: 4,
    autoLimit: 10,
    autoPause: "at",
  },
};

const read = (page: Page) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.97;
  });
});
test("本番は台だけを中央に表示し、URLやメニューからデバッグ機能を呼び出せない", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(production + "?debug=1&setting=6&force=at&auto=true");
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(page.locator("#start,#fast,main #payoutTable")).toHaveCount(0);
  const missing = page.locator(
    "#debugPanel,#debugToggle,#queued,#auto,#setting,#force,#autoSpeed,#autoLimit,#autoPause,#keepAwake,[data-demo],[data-preview],[data-setting]," +
      "[data-force-group],#drawFields,#queueFlag,#useDetails,#drawSummary,#previewCredit,#previewGuide,#cancelCreditPreview",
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
  await page.click("#stripGuide");
  await expect(
    page.locator('.strip-layout img[src$="/bar.svg"] + .bar-label'),
  ).toHaveCount(3);
  await expect(
    page.locator('.strip-layout img[src$="/replay.svg"]'),
  ).toHaveCount(12);
  await page.click("#backToMenu");
  await page.selectOption("#signal", "win");
  await page.click("#ok");
  await page.click("#menu");
  await page.click("#payoutTable");
  const rows = page.locator(".payout");
  await expect(rows).toHaveCount(12);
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
    "上位の青7",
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
  await page.click("#backToMenu");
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

test("本番は予備セーブ・旧設定・別タブから強制フラグを引き継がない", async ({
  page,
  context,
}) => {
  await page.goto(production);
  await page.evaluate(
    ({ k, data }) => {
      localStorage.setItem(k, "{");
      localStorage.setItem(k + ".backup", JSON.stringify(data));
    },
    { k: key, data: legacy },
  );
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("243");
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#warning")).toContainText("予備データ");
  await page.click("#lowerPanel");
  const saved = await read(page);
  expect(saved.s.spin).toMatchObject({
    forced: false,
    setting: 1,
    role: "miss",
    event: "",
  });
  expect(saved.s.setting).toBe(1);
  expect(saved.s.autoSpeed).toBeUndefined();
  expect(saved.s.autoLimit).toBeUndefined();
  expect(saved.s.autoPause).toBeUndefined();
  expect(saved.force).toBeUndefined();
  expect(saved.debug).toBeUndefined();
  expect(saved.levels).toEqual({ music: 36, fx: 65 });
  const other = await context.newPage();
  await other.goto(production);
  await other.evaluate(
    ({ k, data }) => localStorage.setItem(k, JSON.stringify(data)),
    { k: key, data: legacy },
  );
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await page.click("#lowerPanel");
  expect((await read(page)).s.spin).toMatchObject({
    setting: 1,
    forced: false,
    role: "miss",
  });
});

test("本番の引き継ぎで強制当選の途中結果は無効になり、同じ3枚で通常抽選できる", async ({
  page,
}) => {
  const s = initial();
  s.setting = 6;
  start(s, "premium");
  stop(s, 1);
  const file = { format: "melslot", version: 1, data: { ...legacy, s } };
  await page.goto(production);
  await page.click("#data");
  await page.click("#transfer");
  await page.setInputFiles("#saveFile", {
    name: "debug.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await expect(page.locator("#importInfo")).toContainText("投入済み");
  await page.click("#confirmImport");
  await expect(page.locator("#coins")).toHaveText("497");
  await expect(page.locator(".stops button:enabled")).toHaveCount(0);
  await page.reload();
  for (let j = 0; j < 4; j++) await page.click("#lowerPanel");
  await expect(page.locator("#coins")).toHaveText("497");
  await expect(page.locator("#hits")).toHaveText("0");
  const saved = await read(page);
  expect(saved.s).toMatchObject({
    games: 1,
    totalIn: 3,
    setting: 1,
    forced: 0,
    mode: "normal",
    movies: {},
  });
  expect(saved.force).toBeUndefined();
  expect(saved.debug).toBeUndefined();
});

test("ローカルの強制CZを途中で移しても確定済みの前兆と投入を維持する", async ({
  page,
}) => {
  const s = initial();
  start(s, "practice8", () => 0.98);
  for (const i of [0, 1, 2]) stop(s, i);
  const cue = s.cue;
  expect(cue).not.toBeNull();
  prepareCZ(s, {
    kind: "extra",
    game: 4,
    result: "now",
    lock: "auto",
    actor: "auto",
    color: "auto",
  });
  start(s, "miss");
  stop(s, 0);
  expect(s.spin).toMatchObject({ event: "pass", forced: true, stopped: [0] });
  await page.goto(production);
  await page.evaluate(
    ({ k, data }) => localStorage.setItem(k, JSON.stringify(data)),
    { k: key, data: { ...legacy, s } },
  );
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("494");
  await expect(page.locator(".stops button:enabled")).toHaveCount(0);
  await page.click("#lowerPanel");
  const saved = await read(page);
  expect(saved.s).toMatchObject({
    coins: 494,
    totalIn: 6,
    games: 1,
    forced: 1,
    setting: 1,
    mode: "normal",
    passed: false,
    high: false,
    upper: false,
    live: null,
    cue,
    spin: { forced: false },
  });
  expect(saved.debug).toBeUndefined();
});

test("本番復元で未精算の公園指定を外し、元の散歩と投入を引き継ぐ", async ({
  page,
}) => {
  const s = initial();
  const miss = () => 0.98;
  start(s, "", miss);
  for (const index of [1, 0, 2]) stop(s, index);
  const original = s.park;
  expect(original).toMatchObject({ gate: 1, left: 31, cue: null });
  start(s, "park", miss, {
    gate: 401,
    left: 1,
    destination: "high",
    tone: "special",
  });
  stop(s, 1);
  expect(s.spin?.park).toMatchObject({
    gate: 401,
    left: 1,
    cue: { prize: "high" },
  });
  await page.goto(production);
  await page.evaluate(
    ({ k, saved }) =>
      localStorage.setItem(
        k,
        JSON.stringify({ s: saved, levels: {}, sound: false }),
      ),
    { k: key, saved: s },
  );
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("夜の公園");
  await expect(page.locator("#count")).toHaveText("1 G");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#coins")).toHaveText("494");
  await page.click("#lowerPanel");
  const current = (await read(page)).s;
  expect(current).toMatchObject({
    since: 1,
    games: 1,
    forced: 0,
    coins: 494,
    totalIn: 6,
    park: original,
    spin: { forced: false, park: { gate: 1, left: 31, cue: null } },
  });
  await expect(page.locator("#count")).toHaveText("2 G");
});

test("本番のLIVE JUDGEは旧設定6や予約中の青7を引き継がず、種類抽選レバーでは賭けない", async ({
  page,
}) => {
  const s = initial();
  s.setting = 6;
  s.moviesMode = "off";
  for (const flag of ["judge", "miss", "miss"] as const) {
    expect(start(s, flag, () => 0.98)).toBe(true);
    for (const i of [2, 1, 0]) expect(stop(s, i)).toBe(true);
  }
  expect(s.judge).toMatchObject({ step: "ready", floor: "bonus", setting: 6 });
  const data = {
    s,
    sound: false,
    debug: {
      force: "judge",
      judge: {
        kind: "blue",
        outcome: "bell",
        lever: "50",
        first: "25",
        second: "50",
        third: "5",
      },
    },
  };
  await page.goto(production);
  await page.evaluate(
    ({ key: k, data: snapshot }) =>
      localStorage.setItem(k, JSON.stringify(snapshot)),
    { key, data },
  );
  await page.reload();
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  // 0.69 is red under setting 1, W under setting 6. The saved preview wants blue.
  await page.evaluate(() => {
    Math.random = () => 0.69;
  });
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-kind",
    "bonus",
  );
  const saved = await read(page);
  expect(saved.s).toMatchObject({
    setting: 1,
    coins: s.coins,
    totalIn: s.totalIn,
    games: s.games,
    judge: { step: "seven", kind: "bonus" },
  });
  expect(saved.debug).toBeUndefined();
});

test("本番復元は青7の強制途中だけを巻き戻し、同じBETで役と加算を引き直す", async ({
  page,
}) => {
  const s = initial();
  s.moviesMode = "off";
  for (const flag of ["judge", "miss", "miss"] as const) {
    expect(start(s, flag, () => 0.98)).toBe(true);
    for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  }
  expect(decideJudge(s, () => 0.98, "blue")).toBe(true);
  const { plan } = describe("judge", {
    kind: "blue",
    outcome: "bell",
    lever: "15",
    first: "20",
    second: "25",
    third: "30",
  });
  if (plan?.zone !== "judge" || plan.kind !== "blue")
    throw Error("missing debug amount");
  expect(start(s, plan.role, () => 0.98)).toBe(true);
  previewAmount(s, plan);
  expect(stop(s, 0)).toBe(true);
  expect(s.amount).toMatchObject({ kind: "blue", done: true, value: 335 });
  await page.goto(production);
  await page.evaluate(
    ({ k, save }) =>
      localStorage.setItem(k, JSON.stringify({ s: save, sound: false })),
    { k: key, save: s },
  );
  await page.reload();
  await expect(
    page.locator("#judgeView[data-step=amount] .judge-value"),
  ).toHaveText("0");
  await expect(
    page.locator(
      ".spinning,#bonusOrder:visible,.judge-hits:visible,.judge-add:visible",
    ),
  ).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator(".judge-hits")).toBeHidden();
  await expect(page.locator(".judge-add")).toHaveText("＋50");
  await expect(page.locator(".judge-value")).toHaveText("50");
  const saved = await read(page);
  expect(saved.s).toMatchObject({
    coins: s.coins,
    totalIn: s.totalIn,
    games: s.games,
    spin: { forced: false, role: "miss", nav: null, stopped: [] },
    amount: { kind: "blue", hits: [50, 50, 50, 50], value: 50 },
  });
  expect(saved.debug).toBeUndefined();
});
