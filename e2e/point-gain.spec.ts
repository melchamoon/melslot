import { aimReel } from "./aim-reel.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState, JudgeKind } from "../src/engine/types.ts";
import { payingBonus } from "./bonus-entry.ts";
import { toggleAuto } from "./debug.ts";
import { gaugeRun } from "./gauge.ts";
import { test, expect } from "./fixtures.ts";

test.beforeEach(async ({ page }) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addInitScript(() => {
    Math.random = () => 0.5;
  });
  await page.goto("/");
});

async function prepare(
  page: Page,
  kind: "at" | JudgeKind,
  role: Flag,
  extra: Partial<GameState> = {},
  rate = 0.5,
) {
  const s = initial();
  if (kind !== "at") payingBonus(s, kind);
  for (const flag of kind === "at"
    ? (["at", "miss"] as const)
    : (["miss"] as const)) {
    expect(start(s, flag, () => 0.5)).toBe(true);
    for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  }
  Object.assign(s, extra);
  expect(start(s, role, () => rate)).toBe(true);
  await page.evaluate((state) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s: state, sound: false, levels: {} }),
    );
  }, s);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(3);
  // Page clock controls cleanup, while CSS normally runs on the compositor.
  // Hold a frame at its full size for geometry checks and captures.
  await page.addStyleTag({
    content: "#pointGain { animation-play-state: paused !important }",
  });
  return s.spin!.nav ?? [0, 1, 2];
}

async function press(page: Page, order: number[]) {
  for (const i of order) await aimReel(page, i);
}

function conflicts(lcd: HTMLElement) {
  const note = lcd.querySelector<HTMLElement>("#pointGain")!;
  const a = note.getBoundingClientRect();
  const frame = lcd.getBoundingClientRect();
  const bad = [];
  if (
    a.left < frame.left ||
    a.right > frame.right ||
    a.top < frame.top ||
    a.bottom > frame.bottom
  )
    bad.push("outside");
  for (const selector of [
    "#points b",
    "#gifts",
    "#bonusOrder",
    "#orderTrails > span",
    "#bonusResult > strong",
  ]) {
    for (const el of lcd.querySelectorAll<HTMLElement>(selector)) {
      if (!el.offsetHeight || getComputedStyle(el).visibility === "hidden")
        continue;
      const b = el.getBoundingClientRect();
      if (
        a.left < b.right &&
        a.right > b.left &&
        a.top < b.bottom &&
        a.bottom > b.top
      )
        bad.push(selector);
    }
  }
  return bad;
}
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);

test("第3停止で初めて金色の加算分を表示。押し順・ギフト・ゲージと重ならない", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const order = await prepare(page, "bonus", "bell", { points: 95 });
  const gain = page.locator("#pointGain");
  const lcd = page.locator(".lcd");
  const total = page.locator("#points b");
  const anchor = await total.boundingBox();
  await expect(page.locator("#bonusOrder")).toBeVisible();
  await press(page, order.slice(0, 2));
  await expect(gain).toHaveCount(0);
  await expect(total).toHaveText("95/100");
  await press(page, order.slice(2));
  await expect(gain).toHaveText("+5");
  await expect(gain).toHaveCSS("pointer-events", "none");
  await expect(gain).toHaveCSS("animation-name", "point-flight");
  await expect(gain).toHaveCSS("color", "rgb(255, 228, 138)");
  await expect(total).toHaveText("95/100");
  expect(await total.boundingBox()).toEqual(anchor);
  expect(await saved(page)).toMatchObject({ points: 100, pay: 15 });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 920 });
    expect(await lcd.evaluate(conflicts)).toEqual([]);
    await lcd.screenshot({ path: info.outputPath("gain-" + width + ".png") });
  }
  await page.clock.runFor(499);
  await expect(total).toHaveText("95/100");
  await expect(page.locator("#points")).toHaveAttribute("aria-valuenow", "95");
  await page.clock.runFor(1);
  // The label ends in the ring, and the ring takes over from there.
  await expect(gain).toHaveCount(0);
  await expect(page.locator("#points")).toHaveAttribute("aria-valuenow", "0");
  await page.clock.runFor(gaugeRun(95, 5, 500).rest - 500);
  await expect(total).toHaveText("0/100");
});

test("満タンのMAXは輪が満ちてから一度だけ現れ、再読込・次のナビでも位置と光が一定", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const order = await prepare(page, "bonus", "bell", { points: 995 });
  const meter = page.getByRole("meter", { name: "ライブポイント" });
  const label = meter.locator("b");
  const gain = page.locator("#pointGain");
  const nav = page.locator("#bonusOrder");
  const lcd = page.locator(".lcd");
  await expect(nav).toBeVisible();
  await expect(label).toHaveText("95/100");
  await press(page, order.slice(0, 2));
  await expect(meter).toHaveText("95/100");
  await press(page, order.slice(2));
  await expect(gain).toHaveText("+5");
  expect(await lcd.evaluate(conflicts)).toEqual([]);
  expect(await saved(page)).toMatchObject({ points: 1000, pay: 15 });
  await page.clock.runFor(499);
  await expect(label).toHaveText("95/100");
  await page.clock.runFor(gaugeRun(995, 5, 500).rest - 499);
  await expect(label).toHaveText("MAX");
  await expect(gain).toHaveCount(0);
  await expect(label).not.toHaveCSS("text-shadow", "none");
  await label.evaluate((el) =>
    Promise.all(el.getAnimations().map((bump) => bump.finished)),
  );
  const anchor = await label.boundingBox();
  const glow = await label.evaluate((el) => getComputedStyle(el).textShadow);
  const steady = async () => {
    await expect(meter).toHaveText("MAX");
    await expect(label).toHaveText("MAX");
    await expect(meter).toHaveAttribute("aria-valuenow", "100");
    await expect(label).toHaveCSS("text-shadow", glow);
    await expect(label).toHaveCSS("animation-name", "none");
    expect(await label.boundingBox()).toEqual(anchor);
  };
  await steady();
  await page.reload();
  await expect(gain).toHaveCount(0);
  await steady();
  await page.keyboard.press("Space");
  await expect(nav).toBeVisible();
  await expect(nav.locator("[data-nav]")).toHaveCount(3);
  await steady();
  const orderArea = (await nav.boundingBox())!;
  expect(orderArea.y + orderArea.height).toBeLessThan(anchor!.y);
  await press(page, (await saved(page)).spin!.nav!);
  await expect(gain).toHaveCount(0);
  await steady();
});

for (const points of [90, 95]) {
  test(`最終ゲームの開封後も次の宝箱とポイントを表示する (${points}pt)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const order = await prepare(page, "bonus", "bell", { points, left: 15 });
    const label = page.locator("#points b");
    const chest = page.locator("#gifts .chest");
    await expect(label).toBeVisible();
    // The digits grow and shrink to the left.
    const place = () =>
      label.evaluate((el) => {
        const { right, bottom } = el.getBoundingClientRect();
        return { right, bottom, size: getComputedStyle(el).fontSize };
      });
    const anchor = await place();
    const steady = async (value = (points + 5) % 100) => {
      await expect(label).toHaveText(`${value}/100`);
      await expect.poll(place).toEqual(anchor);
    };
    await press(page, order);
    // The last chest leaves without a label, so the ring runs right away.
    await steady(95);
    await expect(chest).toBeVisible();
    await page.clock.runFor(2500);
    await expect(page.locator("#giftReveal")).toHaveCount(0);
    await expect(chest).toBeVisible();
    const tone = points === 95 ? "red" : "white";
    await expect(page.locator("#gifts")).toHaveAttribute("data-tone", tone);
    await steady();
    await page.reload();
    await expect(chest).toBeVisible();
    await expect(page.locator("#gifts")).toHaveAttribute("data-tone", tone);
    await steady();
    await page.keyboard.press("b");
    await expect(page.locator("#bonusResult")).toBeVisible();
    await expect(label).toBeHidden();
    await expect(chest).toBeHidden();
  });
}

test("最終ゲームの加算でMAX特典は有効になり、終了画面では枚数のみ表示", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const order = await prepare(
    page,
    "bonus",
    "bell",
    { points: 995, phase: "st", left: 15 },
    0.91,
  );
  expect((await saved(page)).spin?.points?.gain).toBe(10);
  await press(page, order);
  await expect(page.locator("#pointGain")).toHaveCount(0);
  await expect(
    page.locator('#giftReveal [data-tone="max"] .gift-icon'),
  ).toBeVisible();
  await expect(page.locator("#bonusResult")).toBeHidden();
  await page.clock.runFor(1000);
  await page.keyboard.press("b");
  await expect(page.locator("#bonusResult")).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
  await expect(page.locator("#gifts")).toBeHidden();
  expect(await saved(page)).toMatchObject({ mode: "extra", points: 0 });
  const lcd = page.locator(".lcd");
  await lcd.screenshot({ path: info.outputPath("gain-final.png") });
  await page.reload();
  await expect(page.locator("#gifts")).toBeHidden();
  await expect(page.locator("#pointGain")).toHaveCount(0);
});

test("連続加算時は次レバーですぐ切り替え、メニューや再描画で再表示しない", async ({
  page,
}) => {
  const order = await prepare(page, "double", "replay");
  const gain = page.locator("#pointGain");
  await press(page, order);
  await expect(gain).toHaveText("+10");
  await expect(page.locator("#points b")).toHaveText("0/100");
  await page.clock.runFor(250);
  await page.keyboard.press("Space");
  await expect(gain).toHaveCount(0);
  await expect(page.locator("#points b")).toHaveText("10/100");
  const nav = (await saved(page)).spin!.nav!;
  await press(page, nav.slice().reverse());
  await expect(gain).toHaveText("+5");
  expect(await saved(page)).toMatchObject({ points: 15, pay: 1 });
  await expect(page.locator("#points b")).toHaveText("10/100");
  await page.clock.runFor(250);
  await expect(page.locator("#points b")).toHaveText("10/100");
  await expect(gain).toHaveText("+5");
  await page.click("#menu");
  await page.click("#ok");
  await expect(gain).toHaveCount(0);
  await expect(page.locator("#points b")).toHaveText("15/100");
});

test("プロローグもゲージを出し、加算と宝箱の獲得を通常のボーナスと同じに見せる", async ({
  page,
}) => {
  const order = await prepare(page, "at", "bell", { points: 95 });
  await expect(page.locator("#stage")).toHaveText("プロローグBONUS");
  await expect(page.locator("#points")).toBeVisible();
  await expect(page.locator("#points")).toHaveAttribute("data-speed", "1");
  await expect(page.locator("#points b")).toHaveText("95/100");
  await expect(page.locator("#gifts .chest")).toBeVisible();
  await press(page, order);
  await expect(page.locator("#pointGain")).toHaveText("+5");
  await expect(page.locator("#giftReveal .chest")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("#points b")).toHaveText("0/100");
  await expect(page.locator("#pointGain")).toHaveCount(0);
});

test("上限・ハズレでは加算表示を作らない", async ({ page }) => {
  for (const [kind, role, points] of [
    ["bonus", "strong", 1000],
    ["bonus", "miss", 25],
  ] as const) {
    const order = await prepare(page, kind, role, { points });
    await press(page, order);
    await expect(page.locator("#pointGain")).toHaveCount(0);
    await expect(page.locator("#points")).toHaveText(
      points === 1000 ? "MAX" : points + "/100",
    );
  }
});

test("オートは加点後も通常の間隔で次レバーへ。別タブでは合計だけ更新", async ({
  page,
  context,
}) => {
  const order = await prepare(page, "blue", "bell", {});
  await press(page, order.slice(0, 2));
  const other = await context.newPage();
  await other.goto("/");
  await page.bringToFront();
  await toggleAuto(page);
  await page.clock.runFor(180);
  await expect(page.locator("#pointGain")).toHaveText("+5");
  await expect(page.locator("#pointGain")).toHaveCSS("animation-name", "none");
  await expect(page.locator("#points b")).toHaveText("5/100");
  await expect(other.locator("#points b")).toHaveText("5/100");
  await expect(other.locator("#pointGain")).toHaveCount(0);
  await page.clock.runFor(320);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#pointGain")).toHaveCount(0);
  await toggleAuto(page);
  await other.close();
});

test("最終ベルの30ptも中央表示の後に加算し、BETで表示を終了する", async ({
  page,
}) => {
  const order = await prepare(
    page,
    "double",
    "bell",
    { points: 25, left: 15, accel: 2, accelLeft: 2 },
    0.8,
  );
  await press(page, order);
  const gain = page.locator("#pointGain[data-center]");
  const meter = page.locator("#points b");
  await expect(gain).toHaveText("+30");
  await expect(meter).toHaveText("25/100");
  await page.clock.runFor(720);
  await expect(gain).toHaveCount(0);
  await page.clock.runFor(gaugeRun(25, 30, 720).rest - 720);
  await expect(meter).toHaveText("55/100");
  await page.clock.runFor(460);
  await expect(page.locator("#gifts .chest")).toBeVisible();
  await page.keyboard.press("b");
  await expect(page.locator("#bonusResult")).toBeVisible();
  await page.clock.runFor(1200);
  await expect(meter).toBeHidden();
});

for (const [role, gain, animation] of [
  ["bell", 5, "flight"],
  ["cherry", 30, "center"],
] as const) {
  test(`加算演出中にリロードしても加算済みで演出を繰り返さない (+${gain})`, async ({
    page,
  }) => {
    const order = await prepare(page, "double", role, { points: 15 });
    await press(page, order);
    await expect(page.locator(`#pointGain[data-${animation}]`)).toHaveText(
      `+${gain}`,
    );
    await expect(page.locator("#points b")).toHaveText("15/100");
    await page.reload();
    await expect(page.locator("#points b")).toHaveText(`${15 + gain}/100`);
    await expect(page.locator("#pointGain")).toHaveCount(0);
  });
}
