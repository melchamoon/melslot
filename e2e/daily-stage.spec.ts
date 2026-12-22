import { initial, start, stop } from "../src/engine/game.ts";
import { dailyLocations } from "../src/daily-stage.ts";
import { openDebug, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { fixTalks } from "./talks.ts";

test("規定Gの直前に日常を選ぶと、再読込後も選んだ場所で遊技を開始する", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  for (const since of [0, 100]) {
    const state = initial({ place: "night", remaining: 40, pending: false });
    state.since = since;
    state.games = since;
    await page.evaluate((s) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false, levels: {} }),
      );
    }, state);
    await page.reload();
    await openDebug(page, "draw");
    await page.selectOption("#dailyPlace", "diner");
    await page.click("#moveDaily");
    await page.reload();
    await expect(page.locator("#count")).toHaveText(since + " G");
    await page.keyboard.press("Space");
    await expect(page.locator("#stage")).toHaveText("ファミレス");
    await expect(page.locator("#count")).toHaveText(since + 1 + " G");
    for (const key of "123") await page.keyboard.press(key);
    const saved = await page.evaluate(() =>
      JSON.parse(window.testSave.getItem("melslot.v3")!),
    );
    expect(saved.s.since).toBe(since + 1);
    expect(saved.s.park).toBeNull();
    expect(saved.debug.skipParkGate).toBeUndefined();
  }
});

test("公園から規定G直前の日常へ復帰しても新しい場所を選び、再読込では引き直さない", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  const state = initial({ place: "night", remaining: 30, pending: false });
  state.since = state.games = 100;
  for (let i = 0; i < 32; i++) {
    start(state, "", () => 0.98);
    for (const index of [0, 1, 2]) stop(state, index);
  }
  // Saves from before the new return rule did not include this flag.
  delete state.daily.returnPending;
  await page.goto("/");
  await page.evaluate((s) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s, sound: false, levels: {} }),
    );
  }, state);
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("夜の公園");
  await expect(page.locator("#count")).toHaveText("132 G");
  await page.keyboard.press("Space");
  await expect(page.locator("#stage")).toHaveText("ゲームセンター");
  await expect(page.locator("#count")).toHaveText("133 G");
  const savedDaily = () =>
    page.evaluate(
      () => JSON.parse(window.testSave.getItem("melslot.v3")!).s.daily,
    );
  const selected = await savedDaily();
  expect(selected).toEqual({
    place: "arcade",
    remaining: 40,
    pending: false,
    outing: { art: "aisle", next: ["prizes", "rest"], remaining: 12 },
  });
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("ゲームセンター");
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await savedDaily()).toEqual(selected);
});

test("日常10地点を直接選択し、会話を表示して復元する", async ({
  page,
}, info) => {
  await fixTalks(page, [0, 0.4, 0]);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  for (const [place, title] of Object.entries(dailyLocations)) {
    const s = initial({ place: "night", remaining: 10, pending: false });
    s.games = 4;
    s.since = 2;
    await page.evaluate((state) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: state, sound: false, levels: {} }),
      );
    }, s);
    await page.reload();
    await openDebug(page, "draw");
    await page.selectOption("#dailyPlace", place);
    await page.click("#moveDaily");
    await expect(page.locator("#stage")).toHaveText(title);
    await expect(page.locator("main")).toHaveAttribute("data-location", place);
    await forceNext(page, "miss");
    await page.keyboard.press("Space");
    await expect(page.locator(".lyric [data-speaker] span")).toBeVisible();
    await page.keyboard.press("1");
    await page.keyboard.press("2");
    await expect(page.locator(".scene-cut")).toHaveCount(0);
    await page
      .locator(".lcd")
      .screenshot({ path: info.outputPath(place + ".png") });
    const line = await page.locator(".lyric").innerText();
    await page.reload();
    await expect(page.locator("#stage")).toHaveText(title);
    await expect(page.locator(".lyric")).toHaveText(line);
    await expect(page.locator(".scene-cut")).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(1);
    await page.keyboard.press("3");
    await expect(page.locator("#games")).toHaveText("5");
  }
});

test("旧セーブの日常を初期化して保存し、途中のリールと遊技状態を保つ", async ({
  page,
}) => {
  const state = initial();
  state.since = 22;
  start(state, "bell", () => 0.98);
  stop(state, 0);
  Reflect.deleteProperty(state, "daily");
  await page.goto("/");
  await page.evaluate((s) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s, sound: false, levels: {} }),
    );
  }, state);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  const saved = () =>
    page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
  const restored = await saved();
  expect(restored.daily).toEqual({
    outing: { art: "gate", next: ["locker", "passage"], remaining: 12 },
    place: "night",
    remaining: 40,
    pending: false,
  });
  expect(restored.spin).toEqual(state.spin);
  expect(restored.coins).toBe(state.coins);
  expect(restored.since).toBe(22);
  await page.reload();
  expect(await saved()).toEqual(restored);
  await expect(page.locator(".scene-cut")).toHaveCount(0);
});
