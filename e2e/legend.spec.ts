import { followOrder } from "./aim-reel.ts";
import { acceptAward, previewFilm } from "./award-controls.ts";
import { forceNext, pressScene } from "./debug.ts";
import { listenForAudio } from "./observe.ts";
import type { Page, TestInfo } from "@playwright/test";
import { sum } from "../src/engine/sky.ts";
import { test, expect } from "./fixtures.ts";
import { driveAward } from "./award-state.ts";
import { savedGame, seedSave } from "./save.ts";
import { flightView, stageReady } from "./sky-stage.ts";
import { finishDriveJudge, playGame } from "../test/support.ts";
const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
async function stopNext(page: Page, step: number) {
  await page.locator("#lowerPanel").click();
  await expect(page.locator(".spinning")).toHaveCount(3 - step);
}
async function stopAll(page: Page) {
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const step of [1, 2, 3]) await stopNext(page, step);
}
const spin = async (page: Page, role: string) => {
  await forceNext(page, role);
  await page.locator("#lowerPanel").click();
  await stopAll(page);
};
test("DUAL DRIVEで途中復旧し、合計の画面から専用ボーナスへ", async ({
  page,
}, info) => {
  // Keep the full playthrough and both reloads in the same playthrough.
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");

  await page.click("#menu");
  await page.click("#ok");
  await pressScene(page, "drive");
  await spin(page, "strong");
  // The confirmation spin pays its role but does not add to the total.
  const card = page.locator("#awardArt[data-confirmed][data-kind=legend]");
  const flight = page.locator(flightView);
  await expect(card).toBeVisible();
  await expect(card.locator(":scope > div")).toHaveText("ボーナス確定");
  await expect(card.locator(":scope > img")).toHaveAttribute(
    "src",
    /bonus-celebrate[.]jpg$/,
  );
  await expect(card).toHaveAttribute("data-tone", "gold");
  await expect(page.locator("#stage")).toHaveText("ボーナス");
  await expect(page.locator("#count")).toBeEmpty();
  await expect(card.locator(":scope > div > b")).toBeHidden();
  await expect(page.locator("#event")).toBeEmpty();
  await expect(flight).toBeHidden();
  await spin(page, "miss");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await page.click("#lowerPanel");
  await expect(page.locator("#driveEntry")).toBeVisible();
  await expect(page.locator("#driveEntry")).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(flight).toBeVisible();
  await expect(flight).toHaveAttribute("data-total", "0");
  await expect(card).toBeHidden();
  const { games, coins } = await savedGame(page);
  expect(await savedGame(page)).toMatchObject({ left: 10, spin: null });

  // The first game leaves the clouds. A rare role puts a climb in stock.
  await forceNext(page, "strong");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#count")).toBeHidden();
  const { turn } = (await savedGame(page)).legend!.climb!;
  expect(turn).toMatchObject({ rise: true, ends: false, stock: 1 });
  for (const step of [1, 2, 3]) {
    await stopNext(page, step);
    await expect(flight).toHaveAttribute(
      "data-total",
      String(sum(turn!.gains.slice(0, step))),
    );
  }
  expect((await savedGame(page)).legend).toMatchObject({
    climb: { stage: 2, games: 1, stock: 1 },
    total: sum(turn!.gains),
  });
  await shot(page, info, "dual");

  // A reload in the middle of a game shows what has been stopped, no more.
  await page.evaluate(() => {
    Math.random = () => 0.92;
  });
  await forceNext(page, "redBell");
  await page.click("#lowerPanel");
  const order = page.locator("#bonusOrder");
  await stopNext(page, 1);
  await expect(order).toBeHidden();
  await shot(page, info, "dualspin");
  const halfway = await savedGame(page);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(flight).toHaveAttribute("data-state", "play");
  await expect(flight).toHaveAttribute(
    "data-total",
    String(halfway.legend!.total),
  );
  await expect(page.locator("#count")).toBeHidden();
  await expect(order).toBeHidden();
  await expect(order).not.toHaveAttribute("aria-label");
  expect((await savedGame(page)).legend).toEqual(halfway.legend);
  await stopNext(page, 2);
  await stopNext(page, 3);
  await expect(page.locator("#pay")).toHaveText("1");
  // Avoid reopening the debug drawer. This roll never climbs, never draws a
  // role and never comes back.
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
  let climb = (await savedGame(page)).legend!.climb!;
  for (; !climb.turn?.ends; climb = (await savedGame(page)).legend!.climb!) {
    await page.click("#lowerPanel");
    await stopAll(page);
  }
  expect(climb).toMatchObject({ games: 11, turn: { returns: false } });
  await expect(flight).toHaveAttribute("data-state", "total", {
    timeout: 15_000,
  });
  const saved = await savedGame(page);
  expect(saved).toMatchObject({ mode: "bonus", games: games + 11 });
  expect(saved.coins).toBeGreaterThan(coins - 33);
  expect(saved.left).toBe(saved.legend!.total);
  expect(saved.left).toBeGreaterThanOrEqual(500);
  await expect(flight).toHaveAttribute("data-total", String(saved.left));
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await shot(page, info, "dualend");
  await page.reload();
  await expect(flight).toHaveAttribute("data-state", "total");
  await expect(flight).toHaveAttribute("data-total", String(saved.left));
  await expect(page.locator("#stage")).toBeHidden();
  await expect(page.locator("#count")).toBeHidden();
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await expect(flight).toBeHidden();
  await expect(page.locator("#count")).toBeVisible();
  await expect(page.locator("#count")).toHaveText(`LAST ${saved.left}`);
  await expect(order).toBeVisible();
  await followOrder(page);
  expect((await savedGame(page)).left).toBe(saved.left - 15);
  expect(errors).toEqual([]);
});

test("ギターが去る途中のレバーは合計を完成させ、その次のレバーで払い出しへ進む", async ({
  page,
}) => {
  const s = driveAward("miss", 0.98);
  finishDriveJudge(s);
  while (s.left) playGame(s, "bell", 0.98);
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
  const flight = page.locator(flightView);
  await stageReady(page);
  await page.click("#lowerPanel");
  await stopAll(page);
  const { left } = await savedGame(page);
  await expect(flight).not.toHaveAttribute("data-state", "total");
  await page.click("#lowerPanel");
  await expect(flight).toHaveAttribute("data-state", "total");
  await expect(flight).toHaveAttribute("data-total", String(left));
  expect((await savedGame(page)).spin).toBeNull();
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
});
test("ライブ開幕映像と字幕が最後まで再生されてから操作を再開", async ({
  page,
}, info) => {
  await listenForAudio(page);
  await page.goto("/");

  await spin(page, "legend");
  await acceptAward(page);
  await page.locator(".stops button").first().click();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await previewFilm(page, "live");
  const film = page.locator(".lcd > video");
  await expect(film).toBeVisible();
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>(".lcd > video")!.currentTime >
      1.1,
    null,
    { timeout: 14000 },
  );
  await shot(page, info, "dualmovie");
  await expect(film).toBeHidden();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "stop",
  );
  expect(await film.evaluate((el: HTMLVideoElement) => el.ended)).toBe(true);
  const lines = await page.evaluate(() => window.lines);
  expect(lines.map(([text]) => text)).toEqual(["届け、二人の音！"]);
  await expect(page.locator("#games")).toHaveText("1");
});
