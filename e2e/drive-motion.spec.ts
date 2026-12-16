import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { test, expect } from "./fixtures.ts";
import { forceNext } from "./debug.ts";

// Build all fixtures through the game. The page starts on an actual
// unstopped spin, so reload tests exercise the same path as interrupted play.
function play(s: GameState, role: Flag, random = 0) {
  expect(start(s, role, () => random)).toBe(true);
  for (const i of s.spin!.nav ?? [0, 1, 2]) expect(stop(s, i)).toBe(true);
}
function draw(random: number, role: Flag = "miss", rounds = 1) {
  const s = initial();
  play(s, "legend");
  play(s, "miss"); // The confirmation game does not add medals.
  for (let i = 0; i < rounds; i++) play(s, "miss");
  expect(start(s, role, () => random)).toBe(true);
  return s;
}
async function load(page: Page, state: GameState) {
  await page.evaluate(
    (s) =>
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s, levels: {}, sound: false }),
      ),
    state,
  );
  await page.reload();
  await expect(page.locator("#driveTotal")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function stopAll(page: Page) {
  for (const digit of "132") await page.keyboard.press(digit);
}
async function expectResultLayout(page: Page) {
  await expect(page.locator("#driveStage .drive-flare")).toBeVisible();
  const layout = await page.locator(".lcd").evaluate(async (lcd) => {
    await document.fonts.ready;
    const art = lcd.querySelector(".drive-flare")!.getBoundingClientRect();
    const figure = lcd
      .querySelector("#driveScore .drive-figure")!
      .getBoundingClientRect();
    const score = lcd.querySelector("#driveScore")!;
    return {
      belowArt: figure.top >= art.bottom - 1,
      large: figure.height >= lcd.clientWidth * 0.1 - 1,
      fits: score.scrollWidth <= score.clientWidth + 1,
    };
  });
  expect(layout).toEqual({ belowArt: true, large: true, fits: true });
}

test("上乗せ中はイラストを固定し、第3停止で加算額を表示し、次のレバーで合計に吸収する", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  const stage = page.locator("#driveStage");
  const score = page.locator("#driveScore");
  await load(page, draw(0.999));
  await expect(stage.locator(".drive-duet")).toBeVisible();
  await expect(stage.locator(".drive-flare")).toBeHidden();
  await expect(
    page.locator("#segments, .drive-wings, .drive-glints"),
  ).toHaveCount(0);
  for (const key of "13") {
    await page.keyboard.press(key);
    await expect(score).toHaveCount(0);
    await expect(stage.locator(".drive-duet")).toBeVisible();
    await expect(page.locator("#driveTotal")).toHaveText("合計 50枚");
  }
  await page.keyboard.press("2");
  await expect(score).toHaveText("＋1000枚");
  await expect(score.locator("img")).toHaveCount(5);
  await expect(page.locator("#driveTotal")).toHaveText("合計 50枚");
  expect(
    await stage.evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
  await forceNext(page, "bell");
  await page.keyboard.press("Space");
  await expect(score).toHaveAttribute("data-collecting", "");
  await expect(page.locator("#driveTotal")).toHaveText("合計 50枚");
  await page.clock.fastForward(440);
  await expect(score).toHaveCount(0);
  await expect(page.locator("#driveTotal")).toHaveText("合計 1050枚");
  await expect(page.locator("#driveTotal img")).toHaveCount(4);
});

test("延長と加算額が再読込で復元され、次のレバーで消える", async ({ page }) => {
  await page.goto("/");
  await load(page, draw(0.999, "strong"));
  await stopAll(page);
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("延長！ ＋1000枚");
  await page.reload();
  await expect(score).toHaveText("延長！ ＋1000枚");
  await forceNext(page, "bell");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("Space");
  await expect(score).toHaveCount(0);
  await expect(page.locator("#driveTotal")).toHaveText("合計 1050枚");
  await expect(page.locator("#bonusOrder")).toBeHidden();
});

test("最終停止後のMAX BETで一枚絵と枚数を表示し、レバーでDUAL BONUSを始める", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await load(page, draw(0.999, "miss", 6));
  await stopAll(page);
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("＋1000枚");
  await expect(page.locator("#lever")).toHaveAttribute("data-action", "bet");
  await page.keyboard.press("b");
  await expect(score).toHaveText("1300枚");
  await expect(score.locator("img")).toHaveCount(4);
  await expect(page.locator("#driveStage img:visible")).toHaveCount(1);
  await expect(
    page.locator("#stage:visible, #count:visible, #driveTotal:visible"),
  ).toHaveCount(0);
  await expect(page.locator("#pay")).toHaveText("0");
  await expectResultLayout(page);
  await page.reload();
  await expect(score).toHaveText("1300枚");
  await expect(score.locator("img")).toHaveCount(4);
  await expect(page.locator("#lever")).toHaveAttribute("data-action", "start");
  await forceNext(page, "strong");
  await page.click("#lever");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await expect(page.locator("#count")).toHaveText("残り 1300 枚");
  await expect(page.locator("#driveTotal")).toBeHidden();
  await expect(page.locator("#driveScore, #driveStage")).toHaveCount(0);
  await stopAll(page);
  await expect(score).toHaveText(/^＋(?:100|300)枚$/);
  await expect(page.locator("#driveTotal")).toBeHidden();
});

test("320px幅でも5桁の合計がイラストの下に収まる", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const s = initial();
  play(s, "legend");
  play(s, "miss");
  play(s, "miss");
  for (let i = 0; i < 9; i++) play(s, "strong", 0.999);
  for (let i = 0; i < 5; i++) play(s, "miss");
  expect(start(s, "miss", () => 0.999)).toBe(true);
  await load(page, s);
  await stopAll(page);
  await page.keyboard.press("b");
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("10300枚");
  const glyphs = score.locator("img");
  await expect(glyphs).toHaveCount(5);
  expect(
    await glyphs.evaluateAll((images: HTMLImageElement[]) =>
      images.map((image) => image.src.split("/").at(-1)),
    ),
  ).toEqual(Array.from("10300", (digit) => `drive-prism-${digit}.webp`));
  await expectResultLayout(page);
});

test("リザルトの虹色素材が欠けても合計を文字で表示する", async ({ page }) => {
  await page.route("**/assets/drive-prism-3.webp", (route) => route.abort());
  await page.goto("/");
  await load(page, draw(0.999, "miss", 6));
  await stopAll(page);
  await page.keyboard.press("b");
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("1300枚");
  await expect(score.locator("img")).toHaveCount(0);
});

// Check decoded frames as well as the composited LCD. A running clock can
// otherwise hide both a frozen decoder and a poster left over the movie.
async function expectMovingDuet(page: Page) {
  const movie = page.locator('#backdrop video.stageFilm[data-angle="duo"]');
  await expect(movie).toHaveCount(1);
  await expect(movie).toHaveAttribute("src", /stage-duo\.mp4$/);
  await expect(movie).toHaveCSS("opacity", "1");
  await expect(movie).toBeVisible();
  await expect(page.locator("#driveStage, #backdrop .stage-still")).toHaveCount(
    0,
  );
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

test("DUAL DRIVEのリザルトからDUAL BONUSに入り、停止・次ゲーム・途中復帰でも共演映像が動く", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await load(page, draw(0, "miss", 6));
  await stopAll(page);
  await expect(page.locator("#lever")).toHaveAttribute("data-action", "bet");
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  await expect(page.locator("#backdrop video")).toHaveCount(0);

  await page.keyboard.press("b");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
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
  await page.click("#menu");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click("#ok");
  await expect(page.locator("#backdrop video")).toHaveCount(0);
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /stage-duo\.webp/,
  );
  for (const key of "13") await page.keyboard.press(key);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#backdrop video")).toHaveCount(0);
});
