import type { Page } from "@playwright/test";
import { start, stop } from "../src/engine/game.ts";
import { skyFloor, sum } from "../src/engine/sky.ts";
import type { GameState } from "../src/engine/types.ts";
import { pauseAwardClock } from "./award-controls.ts";
import { expect, test } from "./fixtures.ts";
import { savedGame, seedSave } from "./save.ts";
import {
  blueSevens,
  loadedTubes,
  playOut,
  skyView,
  stageReady,
} from "./sky-stage.ts";

const roll = 0.98;
const pull = (page: Page) => page.click("#lowerPanel");
const total = (page: Page, value: number) =>
  expect(page.locator(skyView)).toHaveAttribute("data-total", String(value));
const state = (page: Page, name: string) =>
  expect(page.locator(skyView)).toHaveAttribute("data-state", name);

async function open(page: Page, s: GameState) {
  await pauseAwardClock(page);
  await seedSave(page, { s, sound: false }, roll);
  await page.goto("/");
  await stageReady(page);
}

test("3ゲーム込めて4ゲーム目に打ち上げ、保存した枚数どおりのTOTALから払い出しへ移る", async ({
  page,
}) => {
  const s = blueSevens();
  await open(page, s);
  const stage = page.locator(skyView);
  await expect(stage).toBeHidden();
  // The same draws in the engine tell what the glass has to show.
  const twin = structuredClone(s);
  for (let game = 0; !game || twin.amount; game++) {
    await pull(page);
    expect(start(twin, "", () => roll)).toBe(true);
    await expect(stage).toBeVisible();
    await state(page, "play");
    await total(page, 0);
    await expect(page.locator("#points, #bonusOrder")).toHaveCount(2);
    for (const hud of ["#points", "#bonusOrder"])
      await expect(page.locator(hud)).toBeHidden();
    for (const reel of [1, 0, 2]) {
      await page.keyboard.press(String(reel + 1));
      expect(stop(twin, reel)).toBe(true);
    }
    await playOut(page, twin.amount ? "rest" : "total");
    await total(page, twin.amountResult?.value ?? 0);
    const saved = await savedGame(page);
    expect(saved.amount).toEqual(twin.amount);
    expect(saved.amountResult).toEqual(twin.amountResult);
  }
  const { value } = twin.amountResult!;
  expect(value).toBeGreaterThanOrEqual(skyFloor);
  expect((await savedGame(page)).left).toBe(value);
  await expect(page.locator("#bonusStart")).toHaveCount(0);

  await pull(page);
  await expect(page.locator("#bonusStart")).toHaveAttribute(
    "data-kind",
    "blue",
  );
  await page.clock.runFor(400);
  await expect(stage).toBeHidden();
  await expect(stage.locator("canvas")).toHaveCount(0);
  expect(await savedGame(page)).toMatchObject({
    amount: null,
    amountResult: null,
    bonusType: "blue",
    left: value,
  });
});

for (const release of [true, false])
  test(
    release
      ? "打ち上げの第3停止は、押しているあいだ締めの大玉を出さず、離すと上がる"
      : "第3停止を離したことが届かなくても、締めの大玉はいつまでも待たない",
    async ({ page }) => {
      const s = loadedTubes();
      const loaded = sum(s.amount!.stock.flat());
      await open(page, s);
      const button = page.locator(".stops button").nth(2);
      const third = (await button.boundingBox())!;
      await pull(page);
      await page.clock.runFor(1500);
      for (const key of "12") await page.keyboard.press(key);
      await page.clock.runFor(700);
      await page.mouse.move(
        third.x + third.width / 2,
        third.y + third.height / 2,
      );
      await page.mouse.down();
      await expect(page.locator(".spinning")).toHaveCount(0);
      // The reel stops on the touch and the result is already safe.
      const { value } = (await savedGame(page)).amountResult!;
      expect(value).toBeGreaterThan(loaded);
      await page.clock.runFor(3000);
      await state(page, "show");
      await total(page, loaded);
      if (release) await page.mouse.up();
      else await page.clock.runFor(5200);
      await playOut(page, "total");
      await total(page, value);
      if (!release) await page.mouse.up();
    },
  );

test("打ち上げの途中のレバーは枚数を完成させ、その次のレバーで払い出しへ進む", async ({
  page,
}) => {
  await open(page, loadedTubes());
  await pull(page);
  await page.clock.runFor(1400);
  for (const key of "123") await page.keyboard.press(key);
  await page.clock.runFor(600);
  const { amountResult, games } = await savedGame(page);
  await state(page, "show");
  expect(
    Number(await page.locator(skyView).getAttribute("data-total")),
  ).toBeLessThan(amountResult!.value);
  await pull(page);
  await state(page, "total");
  await total(page, amountResult!.value);
  expect((await savedGame(page)).games).toBe(games);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await pull(page);
  await expect(page.locator("#bonusStart")).toHaveCount(1);
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("玉を込めるゲームは、演出の終わりを待たずに次のレバーを受け付ける", async ({
  page,
}) => {
  await open(page, blueSevens());
  for (let game = 0; game < 3; game++) {
    await pull(page);
    await state(page, "play");
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const key of "123") await page.keyboard.press(key);
    expect((await savedGame(page)).amount).toMatchObject({ games: game + 1 });
  }
  await pull(page);
  await state(page, "play");
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("込める途中・打ち上げの途中・TOTALの再読み込みは、確定した枚数を演出なしで示す", async ({
  page,
}) => {
  const s = blueSevens();
  await open(page, s);
  const stage = page.locator(skyView);
  const restored = async (name: string, value: number) => {
    const before = await savedGame(page);
    await page.reload();
    await stageReady(page);
    await expect(stage).toBeVisible();
    await expect(stage).not.toHaveAttribute("data-motion");
    await state(page, name);
    await total(page, value);
    const after = await savedGame(page);
    expect(after.amount).toEqual(before.amount);
    expect(after.amountResult).toEqual(before.amountResult);
    expect(after.spin).toEqual(before.spin);
  };
  for (let game = 0; game < 4; game++) {
    await pull(page);
    await page.keyboard.press("2");
    await page.keyboard.press("1");
    await restored("play", (await savedGame(page)).amount!.value);
    await expect(page.locator(".spinning")).toHaveCount(1);
    await page.keyboard.press("3");
    if (game < 3) await restored("rest", 0);
  }
  await restored("total", (await savedGame(page)).amountResult!.value);
  await pull(page);
  await expect(page.locator("#bonusStart")).toHaveAttribute(
    "data-kind",
    "blue",
  );
  await page.clock.runFor(400);
  await expect(stage).toBeHidden();
});

test("描画を失っても、保存した状態から画面を作り直して続きを遊べる", async ({
  page,
}) => {
  await open(page, blueSevens());
  await pull(page);
  for (const key of "123") await page.keyboard.press(key);
  await playOut(page, "rest");
  await page.locator(skyView + " canvas").evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw Error("no canvas");
    canvas.dataset.old = "";
    const gl = canvas.getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  });
  await expect(page.locator(skyView + " canvas[data-old]")).toHaveCount(0);
  await stageReady(page);
  await state(page, "rest");
  await total(page, 0);
  await pull(page);
  await state(page, "play");
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("WebGL2を使えない環境でも、文字の枚数だけで最後まで遊べる", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype;
    proto.getContext = new Proxy(Reflect.get(proto, "getContext"), {
      apply: (get, canvas, args) =>
        args[0] === "webgl2" ? null : Reflect.apply(get, canvas, args),
    });
  });
  await pauseAwardClock(page);
  await seedSave(page, { s: blueSevens(), sound: false }, roll);
  await page.goto("/");
  const stage = page.locator(skyView);
  const words = stage.getByRole("status");
  for (let game = 0; game < 4; game++) {
    await pull(page);
    await expect(stage).toBeVisible();
    await expect(stage).toHaveAttribute("data-plain", "");
    await expect(stage.locator("canvas")).toHaveCount(0);
    for (const key of "123") await page.keyboard.press(key);
  }
  const { value } = (await savedGame(page)).amountResult!;
  await expect(words).toBeVisible();
  await expect(words).toContainText("TOTAL " + value + "枚");
  await pull(page);
  await expect(page.locator("#bonusStart")).toBeVisible();
});
