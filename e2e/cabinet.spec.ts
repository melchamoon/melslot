import { initial } from "../src/engine/game.ts";
import { enterBonus } from "./bonus-entry.ts";
import { forceNext } from "./debug.ts";
import { test, expect, createSave } from "./fixtures.ts";
import type { GameState } from "../src/engine/types.ts";

test.use({ hasTouch: true });

test("機種名がタブ・ホーム画面・下パネルで揃い、二段ロゴをタップして遊べる", async ({
  page,
}) => {
  const short = "スマスロめるちゃも";
  const name = short + " 金ネームへの道";
  await page.goto("/");
  await expect(page).toHaveTitle(name);
  await expect(
    page.locator('meta[name="apple-mobile-web-app-title"]'),
  ).toHaveAttribute("content", short);
  const manifest = await page
    .locator('link[rel="manifest"]')
    .evaluate(async (link: HTMLLinkElement) => (await fetch(link.href)).json());
  expect(manifest).toMatchObject({ name, short_name: short });

  const logo = page.locator(".faceplate h1");
  await expect(logo).toHaveAccessibleName(name);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [460, 850],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const fits = await logo.evaluate((el) => {
      const plate = el.parentElement!.getBoundingClientRect();
      const title = el.querySelector("b")!.getBoundingClientRect();
      const sub = el.querySelector("small")!.getBoundingClientRect();
      return (
        title.top > plate.top + plate.height * 0.63 &&
        title.bottom < sub.top &&
        sub.bottom < plate.bottom &&
        [title, sub].every(
          (row) =>
            row.left > plate.left &&
            row.right < plate.right &&
            document.elementFromPoint(
              row.x + row.width / 2,
              row.y + row.height / 2,
            )?.id === "lowerPanel",
        )
      );
    });
    expect(fits).toBe(true);
  }
  const line = await logo.locator("small").boundingBox();
  if (!line) throw Error("機種の副題がありません");
  await page.touchscreen.tap(line.x + line.width / 2, line.y + line.height / 2);
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("下パネル全体が1タップ1操作になり、途中でリールやボタンを直接押せる", async ({
  page,
}) => {
  await page.goto("/");

  await forceNext(page, "miss");
  const panel = page.locator("#lowerPanel");
  await panel.tap({ position: { x: 13, y: 14 } });
  await expect(page.locator("#coins")).toHaveText("497");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await panel.tap();
  await expect(page.locator(".reel").first()).not.toHaveClass(/spinning/);
  await page.tap(".stops button:last-child");
  await expect(page.locator(".spinning")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".reel").nth(1)).toHaveClass(/spinning/);
  const rect = await panel.boundingBox();
  if (!rect) throw Error("missing faceplate");
  await panel.tap({ position: { x: rect.width - 16, y: rect.height - 14 } });
  await expect(page.locator("#games")).toHaveText("1");
  await page.tap("#lever");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.tap(".reel:last-child");
  await expect(page.locator(".spinning")).toHaveCount(2);
});
test("パネルがMAX BETとレバー、ボーナスの順押し以外のナビにも対応", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.91;
  });
  const s = enterBonus(initial(), "bonus");
  s.manualBet = true;
  s.moviesMode = "off";
  await page.addInitScript((state) => {
    if (!localStorage.getItem("melslot.v2"))
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s: state, sound: false, levels: {} }),
      );
  }, s);
  await page.goto("/");

  const tap = () => page.tap("#lowerPanel");
  const read = () =>
    page.evaluate(
      (): GameState => JSON.parse(localStorage.getItem("melslot.v2")!).s,
    );
  expect((await read()).mode).toBe("bonus");
  await forceNext(page, "bell");
  await tap();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "lever",
  );
  expect((await read()).coins).toBe(s.coins - 3);
  await tap();
  const order = (await read()).spin?.nav;
  if (!order) throw Error("ナビが表示されません");
  expect(order).not.toEqual([0, 1, 2]);
  for (const i of order) {
    await expect(page.locator(".stops button").nth(i)).toHaveClass(/next/);
    await tap();
  }
  await expect(page.locator("#pay")).toHaveText("15");
  expect((await read()).games).toBe(s.games + 1);
});
test("小さい画面でも筐体と遊び方・設定の操作ボタンを切らない", async ({
  page,
}, info) => {
  await page.goto("/");
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(() => {
      const box = (q: string) =>
        document.querySelector(q)!.getBoundingClientRect();
      const main = box("main");
      return {
        center: main.x + main.width / 2,
        bottom: main.bottom,
        height: document.documentElement.scrollHeight,
        width: document.documentElement.scrollWidth,
        button: box(".stops button").width,
        ratio: box("#reels").width / main.width,
      };
    });
    expect(layout.center).toBeCloseTo(width / 2, 0);
    expect(layout.width).toBe(width);
    expect(layout.height).toBeLessThanOrEqual(height + 1);
    expect(layout.bottom).toBeLessThanOrEqual(height + 1);
    expect(layout.button).toBeGreaterThanOrEqual(44);
    expect(layout.ratio).toBeGreaterThan(0.55);
    expect(layout.ratio).toBeLessThan(0.66);
    if (width === 390 || width === 1440)
      await page.screenshot({
        path: "test-results/" + info.project.name + "/housing" + width + ".png",
      });
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await page.tap("#menu");
  const panel = page.locator("#panel");
  await expect(panel.locator("h2")).toHaveText("遊び方・設定");
  await expect(panel).not.toContainText("金ネームへの道");
  await expect(panel.locator(".close-button")).toBeInViewport({ ratio: 1 });
  const entry = panel
    .getByRole("navigation", { name: "設定メニュー" })
    .getByRole("button", { name: "遊び方", exact: true });
  await expect(entry).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: "test-results/" + info.project.name + "/settings.png",
  });
  await entry.tap();
  await expect(panel.locator("#howto")).toHaveJSProperty("open", true);
  await page.tap("dialog .close-button");
  await expect(page.locator("#panel")).toBeHidden();
});

test("メダル帯はリール・3灯の下、ボタンの上。大きな枚数と払出15枚が重ならない", async ({
  page,
}, info) => {
  await page.goto("/");
  await createSave(page);
  await expect(page.locator("#pay")).toHaveText("0");
  await forceNext(page, "bell");
  await page.tap("#lowerPanel");
  for (const i of [1, 2, 0]) await page.locator(".stops button").nth(i).tap();
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#pay")).toHaveText("15");
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem("melslot.v2")!);
    save.s.coins = Number.MAX_SAFE_INTEGER;
    localStorage.setItem("melslot.v2", JSON.stringify(save));
  });
  await page.reload();
  await expect(page.locator("#pay")).toHaveText("15");
  await expect(page.locator("#coins")).toHaveText("9,007,199,254,740,991");
  await expect(page.locator(".diamonds i")).toHaveCount(3);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const positions = await page.evaluate(() => {
      const box = (q: string) =>
        document.querySelector(q)!.getBoundingClientRect();
      const arm = box(".meter");
      const left = box(".meter div:first-child");
      const right = box(".meter div:last-child");
      return {
        above:
          box("#reels").bottom < box(".diamonds").bottom &&
          box(".diamonds").bottom <= arm.top + 1,
        inside:
          left.left >= arm.left - 1 &&
          left.right < right.left &&
          right.right <= arm.right + 1,
        below: arm.bottom <= box(".console").top + 1,
        height: box(".stops button").height,
      };
    });
    expect(positions).toMatchObject({ above: true, inside: true, below: true });
    expect(positions.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({
      animations: "disabled",
      path: "test-results/" + info.project.name + "/coins-" + width + ".png",
    });
  }
});

test("結果と貸出を短くフェードし、軽量・演出オフ・動き抑制では省略する", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => (Math.random = () => 0.98));
  await page.goto("/");
  await createSave(page);
  for (const mode of ["all", "major", "off", "reduce"]) {
    await page.emulateMedia({
      reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
    });
    await page.evaluate((selected) => {
      const save = JSON.parse(localStorage.getItem("melslot.v2")!);
      // Old saves already disclosed the result and have no pending verdict.
      delete save.s.verdict;
      Object.assign(save.s, {
        coins: 2,
        loan: 0,
        retry: true,
        moviesMode: selected === "reduce" ? "all" : selected,
      });
      localStorage.setItem("melslot.v2", JSON.stringify(save));
    }, mode);
    await page.reload();
    const animation = (selector: string) =>
      page
        .locator(selector)
        .evaluate((el) => getComputedStyle(el).animationName);
    const smooth = mode === "all";
    await expect(page.locator("#borrow")).toBeVisible();
    expect(await animation("#panel")).toBe(smooth ? "creditIn" : "none");
    expect(await animation("#recap")).toBe(smooth ? "recapIn" : "none");
    if (smooth)
      await page.screenshot({
        animations: "disabled",
        path: "test-results/" + info.project.name + "/loan-320.png",
      });
    await page.tap("#borrow");
    await expect(page.locator("#coins")).toHaveText("502");
    await expect(page.locator("#pay")).toHaveText("0");
    await expect(page.locator("#panel")).toBeHidden();
    expect(await animation("main")).toBe(smooth ? "creditReturn" : "none");
    await expect(page.locator("#tourValue")).toHaveText("セッション失敗");
    await expect(page.locator("#tourName")).toHaveText("SESSION RESULT");
    await expect(page.locator("#tourLine")).toHaveText(
      "最後の一音、ずれちゃったね。",
    );
    if (smooth)
      await page.screenshot({
        animations: "disabled",
        path: "test-results/" + info.project.name + "/failure-320.png",
      });
    await page.tap("#lowerPanel");
    await expect(page.locator("#recap")).toBeHidden();
    await expect(page.locator(".spinning")).toHaveCount(3);
    await page.reload();
    for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  }
});
