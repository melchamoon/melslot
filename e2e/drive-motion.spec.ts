import type { Page } from "@playwright/test";
import { payNotes, payRoles, prepareStage } from "../src/debug/stages.ts";
import { initial, start } from "../src/engine/game.ts";
import { dice, finishDriveJudge, flyDrive } from "../test/support.ts";
import { pauseAwardClock } from "./award-controls.ts";
import { driveAward } from "./award-state.ts";
import { expect, test } from "./fixtures.ts";
import { savedGame, seedSave } from "./save.ts";
import { skyView } from "./sky-stage.ts";

const layer = "#driveNotes";
const roll = 0.98;

/** DUAL BONUS with all reels in motion. The third stop adds the medals. */
function adding(amount: (typeof payNotes)[number]) {
  const before = prepareStage(initial(), "pay", dice(3));
  if (!before) throw new Error("DUAL BONUS never starts");
  for (let i = 0; i < 1000; i++) {
    const s = structuredClone(before);
    if (start(s, payRoles[amount], () => i / 1000) && s.spin?.value === amount)
      return s;
  }
  throw new Error(amount + "枚 is never drawn");
}
async function open(page: Page, amount: (typeof payNotes)[number]) {
  await pauseAwardClock(page);
  await seedSave(page, { s: adding(amount), sound: false }, roll);
  await page.goto("/");
  await expect(page.locator(".spinning")).toHaveCount(3);
}
/** The glass opens a moment after the flight has faded out. */
async function glassReady(page: Page) {
  await page.clock.runFor(600);
  await expect(page.locator(layer + " canvas")).toHaveAttribute(
    "data-ready",
    "",
    { timeout: 15_000 },
  );
}
const last = (page: Page, medals: number) =>
  expect(page.locator("#count")).toHaveText("LAST " + medals);

for (const [amount, tier] of [
  [50, "small"],
  [100, "medium"],
  [300, "large"],
] as const)
  test(`DUAL BONUSの${amount}枚は第3停止で数字を出し、そのままLASTに加わる`, async ({
    page,
  }) => {
    await open(page, amount);
    await glassReady(page);
    const glass = page.locator(layer);
    const cabinet = page.locator("main");
    await expect(glass).toBeHidden();
    for (const key of "13") {
      await page.keyboard.press(key);
      await expect(glass).toBeVisible();
    }
    await expect(cabinet).not.toHaveAttribute("data-award");
    await page.keyboard.press("2");
    const { left } = await savedGame(page);
    await last(page, left - amount);
    // The words are there for a screen reader, and out of sight.
    await expect(page.locator("#event")).toHaveText(`＋${amount}枚！`);
    await expect(page.locator("#event")).toHaveCSS("width", "1px");
    // Nobody pulls the lever. The number comes, and then it leaves.
    const tiers = new Set<string | null>();
    for (let i = 0; i < 100 && (await glass.isVisible()); i++) {
      tiers.add(await cabinet.getAttribute("data-award"));
      await page.clock.runFor(100);
    }
    expect(tiers).toContain(tier);
    await expect(glass).toBeHidden();
    await expect(cabinet).not.toHaveAttribute("data-award");
    await last(page, left);
  });

test("上乗せの途中でレバーを叩くと残りがすぐLASTに入り、次のゲームが始まる", async ({
  page,
}) => {
  await open(page, 300);
  await glassReady(page);
  for (const key of "132") await page.keyboard.press(key);
  const { left } = await savedGame(page);
  await page.clock.runFor(900);
  await last(page, left - 300);
  await page.click("#lowerPanel");
  await page.clock.runFor(1000);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await last(page, left);
});

test("上乗せの途中で再読み込みすると、演出を繰り返さずに加えたあとのLASTを出す", async ({
  page,
}) => {
  await open(page, 300);
  await glassReady(page);
  for (const key of "132") await page.keyboard.press(key);
  const { left } = await savedGame(page);
  await page.clock.runFor(500);
  await last(page, left - 300);
  await page.reload();
  await last(page, left);
  await glassReady(page);
  await expect(page.locator(layer)).toBeHidden();
  await last(page, left);
});

test("WebGL2を使えない環境でも、DUAL BONUSの上乗せを文字で伝える", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype;
    proto.getContext = new Proxy(Reflect.get(proto, "getContext"), {
      apply: (get, canvas, args) =>
        args[0] === "webgl2" ? null : Reflect.apply(get, canvas, args),
    });
  });
  await open(page, 50);
  await page.clock.runFor(600);
  await expect(page.locator(layer)).toHaveAttribute("data-plain", "");
  for (const key of "132") await page.keyboard.press(key);
  const words = page.locator("#event");
  await expect(words).toHaveText("＋50枚！");
  await expect(words).not.toHaveCSS("width", "1px");
  // Medals never dim the film behind the words.
  await expect(words).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await last(page, (await savedGame(page)).left);
});

// Check decoded frames as well as the composited LCD. A running clock can
// otherwise hide both a frozen decoder and a poster left over the movie.
async function expectMovingDuet(page: Page) {
  const movie = page.locator('#backdrop video.stageFilm[data-angle="duo"]');
  await expect(movie).toHaveCount(1);
  await expect(movie).toHaveAttribute("src", /stage-duo\.mp4$/);
  await expect(movie).toHaveCSS("opacity", "1");
  await expect(movie).toBeVisible();
  await expect(page.locator("#backdrop .stage-still")).toHaveCount(0);
  const clip = await movie.evaluate((video: HTMLVideoElement) => {
    const { x, y, width, height } = video.getBoundingClientRect();
    return {
      x: x + width * 0.2,
      y: y + height * 0.3,
      width: width * 0.6,
      height: height * 0.3,
    };
  });
  const screen = await page.screenshot({ clip });
  const frame = () =>
    movie.evaluate((video: HTMLVideoElement) => {
      if (video.paused || video.seeking || video.readyState < 2) return null;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(video, 0, 0, 32, 18);
      return Array.from(ctx.getImageData(0, 0, 32, 18).data);
    });
  let first: number[] | undefined;
  await expect
    .poll(async () => {
      const next = await frame();
      if (!next) return 0;
      // Ignore a transient seek around beat resynchronisation, including
      // one in progress exactly when we try to read the reference frame.
      const reference = (first ??= next);
      return next.filter((v, i) => Math.abs(v - reference[i]) > 8).length;
    })
    .toBeGreaterThan(32);
  await expect
    .poll(async () => screen.equals(await page.screenshot({ clip })))
    .toBe(false);
}

test("DUAL DRIVEのTOTALからDUAL BONUSに入り、停止・次ゲーム・途中復帰でも共演映像が動く", async ({
  page,
}) => {
  const s = driveAward("miss", 0);
  finishDriveJudge(s);
  flyDrive(s, roll);
  await seedSave(page, { s, sound: false }, roll);
  await page.goto("/");
  await expect(page.locator(skyView)).toHaveAttribute("data-state", "total");
  await expect(page.locator("#stage")).toBeHidden();

  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await expect(page.locator(skyView)).toBeHidden();
  await expectMovingDuet(page);
  const film = await page.locator("#backdrop video").elementHandle();
  if (!film) throw Error("missing duet");
  for (const key of ["1", "3", "2", "Space", "2"]) {
    await page.keyboard.press(key);
    expect(
      await film.evaluate(
        (v: HTMLVideoElement) =>
          v.isConnected && v.loop && v.muted && !v.paused,
      ),
    ).toBe(true);
  }
  await expect(page.locator(".spinning")).toHaveCount(2);
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expectMovingDuet(page);
  for (const key of "13") await page.keyboard.press(key);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expectMovingDuet(page);
});
