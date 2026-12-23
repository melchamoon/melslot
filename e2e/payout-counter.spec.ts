import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { period, stopCount } from "../src/engine/reels.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { toggleAuto } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

test.beforeEach(async ({ page }) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});

async function ready(
  page: Page,
  role: Flag = "common",
  state: Partial<GameState> = {},
) {
  const s: GameState = { ...initial(), games: 80, ...state };
  expect(start(s, role, () => 0.98)).toBe(true);
  for (const reel of [0, 1]) expect(stop(s, reel)).toBe(true);
  await page.evaluate(
    (snapshot) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: snapshot, sound: false, levels: {} }),
      ),
    s,
  );
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(1);
}
const finish = (page: Page) => page.keyboard.press("3");
const lever = (page: Page) => page.keyboard.press("Space");
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
async function amounts(page: Page, coins: number, pay: number) {
  const values = await page.locator("#coins, #pay").allTextContents();
  expect(values).toEqual([String(coins), String(pay)]);
}

test("第3停止で15枚を即精算し、所持と払出を500msで1枚ずつ表示。メニューでも再開しない", async ({
  page,
}) => {
  await ready(page, "common", { coins: 996 });
  await amounts(page, 993, 0);
  await finish(page);
  const settled = await saved(page);
  expect(settled).toMatchObject({
    coins: 1008,
    pay: 15,
    totalOut: 15,
    spin: null,
    games: 81,
  });
  await amounts(page, 993, 0);
  let elapsed = 0;
  for (let paid = 1; paid <= 15; paid++) {
    const due = Math.ceil((paid * 500) / 15);
    await page.clock.runFor(due - elapsed - 1);
    await amounts(page, 992 + paid, paid - 1);
    await page.clock.runFor(1);
    await amounts(page, 993 + paid, paid);
    elapsed = due;
    if (paid === 4) await page.click("#menu");
    if (paid === 6) await page.click("#ok");
  }
  await page.clock.runFor(700);
  await amounts(page, 1008, 15);
  expect(await saved(page)).toEqual(settled);
});

test("遅れた描画は現在時刻に追いつき、再読み込みは確定額をそのまま復元する", async ({
  page,
}) => {
  await ready(page);
  await finish(page);
  await page.clock.fastForward(490);
  await amounts(page, 511, 14);
  await page.clock.fastForward(10);
  await amounts(page, 512, 15);
  await ready(page, "middleCherry");
  await finish(page);
  await page.clock.runFor(250);
  await amounts(page, 504, 7);
  await page.reload();
  await amounts(page, 512, 15);
  await page.clock.fastForward(900);
  await amounts(page, 512, 15);
  expect(await saved(page)).toMatchObject({ games: 81, totalOut: 15 });
});

test("途中の次レバーと手動BETは待たせず、古いカウントが新しい残高に重ならない", async ({
  page,
}) => {
  for (const manualBet of [true, false]) {
    await ready(page, "common", {});
    await finish(page);
    await page.clock.runFor(100);
    await amounts(page, 500, 3);
    if (manualBet) await page.keyboard.press("b");
    else await lever(page);
    await amounts(page, 509, 0);
    if (manualBet) {
      await expect(page.locator("#lowerPanel")).toHaveAttribute(
        "data-action",
        "start",
      );
      await lever(page);
    }
    await expect(page.locator(".spinning")).toHaveCount(3);
    await page.clock.runFor(500);
    await amounts(page, 509, 0);
    expect(await saved(page)).toMatchObject({
      totalIn: 6,
      totalOut: 15,
      games: 81,
    });
  }
});

test("0枚・リプレイでは増やさず、押し順ミスは1枚だけ増やす。残り1枚での貸出は500枚を即反映する", async ({
  page,
}) => {
  for (const role of ["miss", "replay", "bell"] as const) {
    const bonus = {
      mode: "bonus",
      bonusType: "bonus",
      left: 100,
      phase: "main",
    } as const;
    await ready(page, role, {
      ...(role === "bell" ? bonus : {}),
    });
    if (role === "bell")
      expect((await saved(page)).spin?.nav).not.toEqual([0, 1, 2]);
    const pay = role === "bell" ? 1 : 0;
    await finish(page);
    await amounts(page, 497, 0);
    await expect(page.locator(".payout-rail")).toHaveCount(pay);
    await page.clock.runFor(500);
    await amounts(page, 497 + pay, pay);
    expect(await saved(page)).toMatchObject({
      pay,
      coins: 497 + pay,
      totalOut: pay,
      replay: role === "replay",
    });
  }
  await ready(page, "chance", { coins: 3 });
  await finish(page);
  await expect(page.locator("#borrow")).toBeVisible();
  expect(await saved(page)).toMatchObject({ coins: 1, pay: 1 });
  await page.click("#borrow");
  await amounts(page, 501, 1);
  await page.clock.runFor(700);
  await amounts(page, 501, 1);
  expect(await saved(page)).toMatchObject({
    coins: 501,
    pay: 1,
    totalOut: 1,
    loan: 500,
  });
});

test("オートの次ゲームも所持表示の完了を待たず、二重加算しない", async ({
  page,
}) => {
  await ready(page, "common", {});
  await toggleAuto(page);
  await page.clock.runFor(180);
  expect(await saved(page)).toMatchObject({
    games: 81,
    coins: 512,
    totalOut: 15,
  });
  await page.clock.runFor(200);
  await amounts(page, 503, 6);
  await expect(page.locator(".payout-rail")).toHaveCount(0);
  await page.clock.runFor(120);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await toggleAuto(page);
  await page.clock.runFor(700);
  await amounts(page, 509, 0);
  expect(await saved(page)).toMatchObject({
    totalIn: 6,
    totalOut: 15,
    games: 81,
  });
});

test("別タブは確定額を読み、そこでの次レバーは元のタブのカウントも終了する", async ({
  page,
  context,
}) => {
  await ready(page);
  const other = await context.newPage();
  await other.goto("/");
  await finish(page);
  await expect(other.locator("#games")).toHaveText("81");
  await amounts(other, 512, 15);
  await page.clock.runFor(100);
  await lever(other);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.clock.runFor(800);
  await amounts(page, 509, 0);
  await amounts(other, 509, 0);
  expect(await saved(page)).toMatchObject({
    games: 81,
    totalIn: 6,
    totalOut: 15,
  });
  await other.close();
});

// The page clock drives the count, not the CSS timeline. Keep the last
// ticks visible while we check the final value and layout.
async function holdRail(page: Page) {
  await page.addStyleTag({
    content: ".meter .payout-rail {animation-play-state: paused !important}",
  });
}

test("実際の1・2・5・15枚に沿って右から点灯し、最後の目盛りが点灯してから消える", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const [role, total] of [
    ["chance", 1],
    ["cherry", 2],
    ["melon", 5],
    ["common", 15],
  ] as const) {
    await ready(page, role, {});
    await holdRail(page);
    const rail = page.locator(".payout-rail");
    await expect(rail).toHaveCount(0);
    if (role === "melon") {
      // Starting at 10, move eight cells so the right reel's bottom
      // watermelon lines up with the two reels already stopped.
      await page
        .locator(".reel")
        .last()
        .evaluate(
          (reel, ms) => {
            const strip = reel.firstElementChild!.getAnimations()[0];
            strip.pause();
            strip.currentTime = ms;
            if (reel instanceof HTMLElement) reel.click();
          },
          (8 * period) / stopCount,
        );
    } else await finish(page);
    expect((await saved(page)).pay).toBe(total);
    await expect(rail).toHaveAttribute("aria-hidden", "true");
    await expect(rail.locator("i")).toHaveCount(0);
    for (let n = 1, elapsed = 0; n <= total; n++) {
      const due = Math.ceil((500 * n) / total);
      await page.clock.runFor(due - elapsed - 1);
      await amounts(page, 496 + n, n - 1);
      await expect(rail.locator("i")).toHaveCount(n - 1);
      await expect(rail).toHaveCSS("animation-name", "none");
      await page.clock.runFor(1);
      await amounts(page, 497 + n, n);
      await expect(rail.locator("i")).toHaveCount(n);
      elapsed = due;
    }
    await expect(rail).toHaveCSS("animation-name", "payout-tail");
    const positions = await rail
      .locator("i")
      .evaluateAll((ticks) =>
        ticks.map((tick) => tick.getBoundingClientRect().x),
      );
    expect(positions.every((x, i) => !i || x < positions[i - 1])).toBe(true);
    await rail.evaluate((strip) => strip.getAnimations()[0].finish());
    await expect(rail).toHaveCount(0);
    await amounts(page, 497 + total, total);
  }
});

function meterLayout() {
  const rect = (selector: string) =>
    document.querySelector(selector)!.getBoundingClientRect();
  const panels = [
    ".meter div:first-child span",
    "#coins",
    ".meter div:last-child span",
    "#pay",
  ];
  const boxes = panels.map(rect);
  const rail = rect(".payout-rail");
  const meter = rect(".meter");
  return {
    aligned:
      boxes.every(
        (box) => box.top >= meter.top - 0.1 && box.bottom <= meter.bottom + 0.1,
      ) &&
      [0, 2].every(
        (i) =>
          boxes[i].top > boxes[i + 1].bottom &&
          Math.abs(
            boxes[i].left +
              boxes[i].right -
              boxes[i + 1].left -
              boxes[i + 1].right,
          ) < 1,
      ) &&
      boxes[1].right < boxes[3].left &&
      Math.abs(boxes[3].right - rect(".reel:last-child").right) < 1,
    reserved:
      rail.top >= Math.max(boxes[2].bottom, boxes[3].bottom) - 0.1 &&
      rail.bottom <= meter.bottom + 0.1 &&
      rail.bottom <= rect(".console").top + 0.1 &&
      rail.left > boxes[1].right,
    fixed: [...boxes, rail].map(({ x, y, width, height }) => [
      x,
      y,
      width,
      height,
    ]),
  };
}

test("320幅からPCの最大所持枚数でも、数字とラベル、レール、リールと停止ボタンの間隔を保つ", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await ready(page, "common", {
      coins: Number.MAX_SAFE_INTEGER - 12,
    });
    await holdRail(page);
    await finish(page);
    await page.clock.runFor(300);
    const before = await page.evaluate(meterLayout);
    expect(before).toMatchObject({ aligned: true, reserved: true });
    await page.clock.runFor(200);
    await amounts(page, Number.MAX_SAFE_INTEGER, 15);
    expect(await page.evaluate(meterLayout)).toEqual(before);
    await page.locator(".meter").evaluate((meter) => {
      for (const animation of meter.getAnimations({ subtree: true }))
        animation.currentTime = 92;
    });
    await page
      .locator(".meter")
      .screenshot({ path: info.outputPath("pay-" + width + ".png") });
  }
});

test("所持と払出の数字は、桁数が変わっても枠の右端にそろう", async ({
  page,
}) => {
  const gaps = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      return ["#coins", "#pay"].map((selector) => {
        const readout = document.querySelector(selector)!;
        const digits = document.createRange();
        digits.selectNodeContents(readout.querySelector("span") ?? readout);
        const text = digits.getBoundingClientRect();
        const box = readout.getBoundingClientRect();
        const padding = parseFloat(getComputedStyle(readout).paddingRight);
        return {
          right: Math.abs(box.right - padding - text.right),
          left: text.left - box.left - padding,
        };
      });
    });
  await ready(page, "common", { coins: 90 });
  await amounts(page, 87, 0);
  for (const { right, left } of await gaps()) {
    expect(right).toBeLessThan(1);
    expect(left).toBeGreaterThan(3);
  }
  await finish(page);
  await page.clock.runFor(500);
  await amounts(page, 102, 15);
  for (const { right } of await gaps()) expect(right).toBeLessThan(1);
});

test("残像をメニュー・次レバー・再読込に持ち越さない", async ({ page }) => {
  const rail = page.locator(".payout-rail");
  for (const mode of ["dialog", "next", "reload"] as const) {
    await ready(page, "common", {});
    await finish(page);
    await page.clock.fastForward(100);
    await amounts(page, 500, 3);
    await expect(rail).toHaveCount(1);
    if (mode === "dialog") {
      await page.click("#menu");
      await expect(rail).toHaveCount(0);
      await page.click("#ok");
    }
    if (mode === "next") await lever(page);
    if (mode === "reload") await page.reload();
    await page.clock.runFor(400);
    await expect(rail).toHaveCount(0);
    if (mode === "next") await amounts(page, 509, 0);
    else await amounts(page, 512, 15);
  }
});
