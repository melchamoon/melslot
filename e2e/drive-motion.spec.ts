import type { Locator, Page } from "@playwright/test";
import { travelMs } from "../src/blue-collect.ts";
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
  await expect(
    page.locator("#driveStage canvas[data-scene=finish]"),
  ).toBeVisible();
  const layout = await page.locator(".lcd").evaluate(async (lcd) => {
    await document.fonts.ready;
    const art = lcd
      .querySelector("canvas[data-scene=finish]")!
      .getBoundingClientRect();
    const figure = lcd
      .querySelector("#driveScore .drive-figure")!
      .getBoundingClientRect();
    const score = lcd.querySelector("#driveScore")!;
    const screen = lcd.getBoundingClientRect();
    return {
      fullBleed:
        Math.abs(art.width - screen.width) < 1 &&
        Math.abs(art.height - screen.height) < 1 &&
        Math.abs(art.y - screen.y) < 1,
      centered:
        Math.abs(
          figure.top + figure.height / 2 - screen.y - screen.height / 2,
        ) < 1 &&
        Math.abs(figure.left + figure.width / 2 - screen.x - screen.width / 2) <
          1,
      unitFits:
        score.querySelector(".drive-unit")!.getBoundingClientRect().right <
        screen.right,
      large:
        figure.width >= screen.width * 0.8 &&
        figure.height >= screen.height * 0.45,
      fits: score.scrollWidth <= score.clientWidth + 1,
    };
  });
  expect(layout).toEqual({
    fullBleed: true,
    centered: true,
    unitFits: true,
    large: true,
    fits: true,
  });
}

async function expectResultMotion(page: Page) {
  const amount = page.locator("#driveScore .drive-amount");
  await expect
    .poll(() => amount.evaluate((el) => el.getAnimations().map((a) => a.id)))
    .toContain("drive-result");
  const frames = await amount.evaluate(async (el) => {
    const animation = el.getAnimations().find((a) => a.id === "drive-result")!;
    animation.pause();
    await animation.ready;
    const effect = animation.effect;
    if (!(effect instanceof KeyframeEffect))
      throw Error("Missing result effect");
    const duration = effect.getComputedTiming().activeDuration;
    if (typeof duration !== "number") throw Error("Invalid result duration");
    const screen = el.closest(".lcd")!.getBoundingClientRect();
    const times = effect
      .getKeyframes()
      .map(({ computedOffset }) => duration * computedOffset);
    const samples = times.map((time) => {
      animation.currentTime = time;
      const bounds = el.getBoundingClientRect();
      return {
        fill: bounds.width / screen.width,
        center: (bounds.y + bounds.height / 2 - screen.y) / screen.height,
      };
    });
    animation.finish();
    return { times, samples, duration };
  });
  const { times, samples, duration } = frames;
  const [first, peak, firstDip, secondPeak, secondDip, thirdPeak] = samples;
  const rest = samples.at(-1)!;
  expect(first.fill).toBeLessThan(0.3);
  expect(peak.fill).toBeGreaterThan(1);
  expect(peak.fill).toBeLessThan(1.04);
  expect(peak.center).toBeCloseTo(0.5, 1);
  expect(times[3] - times[1]).toBeCloseTo(1000 / 15, 2);
  expect(times[5] - times[3]).toBeCloseTo(1000 / 15, 2);
  expect(times.at(-2)! - times[1]).toBeCloseTo(500, 2);
  expect(duration).toBe(960);
  expect(secondPeak.fill).toBeGreaterThan(firstDip.fill);
  expect(thirdPeak.fill).toBeGreaterThan(secondDip.fill);
  expect(rest.fill).toBeLessThan(firstDip.fill);
  expect(rest.center).toBeCloseTo(0.5, 2);
}

async function expectUprightGrowth(amount: Locator) {
  await expect(amount).toHaveCSS("animation-name", "sky-grow, sky-pulse");
  const growth = await amount.evaluate((el) => {
    const [grow] = el.getAnimations();
    const duration = Number(grow.effect!.getComputedTiming().endTime);
    const time = grow.currentTime;
    grow.currentTime = duration / 20;
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    grow.currentTime = time;
    return { duration, rotation: Math.atan2(matrix.b, matrix.a) };
  });
  expect(growth.duration).toBe(330);
  expect(growth.rotation).toBeCloseTo(0, 2);
}

test("第3停止で虹色の加算額を中央に大きく出し、次のレバーで金色の合計に吸収する", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const stage = page.locator("#driveStage");
  const score = page.locator("#driveScore");
  const amount = score.locator(".drive-figure");
  const total = page.locator("#driveTotal");
  const totalDigits = total.locator("[data-digit]");
  await load(page, draw(0.999));
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const totalLeft = (await total.boundingBox())!.x;
  const digitsLeft = (await totalDigits.boundingBox())!.x;
  const title = page.locator("#stage");
  await expect(title).toHaveText("DUAL DRIVE");
  await expect(title).toHaveCSS("color", "rgb(255, 244, 173)");
  await expect(total).toHaveCSS("color", "rgb(255, 244, 173)");
  await expect(stage.locator("canvas[data-scene=drive]")).toBeVisible();
  await expect(stage.locator("canvas[data-scene=finish]")).toBeHidden();
  await expect(
    page.locator("#segments, .drive-wings, .drive-glints"),
  ).toHaveCount(0);
  for (const [index, key] of ["1", "3"].entries()) {
    await page.keyboard.press(key);
    await expect(score).toHaveCount(0);
    await expect(stage.locator("canvas[data-scene=drive]")).toBeVisible();
    await expect(stage).toHaveAttribute("data-sky-flash", String(index + 1));
    await expect(stage.locator(".drive-flash")).toHaveCSS(
      "animation-name",
      index === 0 ? "judge-flash-a" : "judge-flash-b",
    );
    await expect(stage).toHaveAttribute("data-zoom", String(index + 1));
    await expect(total).toHaveText("TOTAL 50");
  }
  await page.keyboard.press("2");
  await expect(stage).not.toHaveAttribute("data-sky-flash");
  await expect(stage).toHaveAttribute("data-zoom", "2");
  await expect(score).toHaveAttribute("data-sky-award", "intro");
  await expectUprightGrowth(amount);
  await expect(score.locator("img")).toHaveCount(5);
  await expect(amount.locator(".drive-plus")).toHaveCSS("font-size", "0px");
  await expect(score).toHaveText("＋1000");
  const plusRatio = await amount.evaluate((figure) => {
    const plus = figure.querySelector<HTMLElement>(".drive-plus img")!;
    const digit = figure.querySelector<HTMLElement>(
      ":scope > span:not(.drive-plus) img",
    )!;
    return plus.offsetHeight / digit.offsetHeight;
  });
  expect(plusRatio).toBeCloseTo(0.83, 1);
  await expect(total).toHaveText("TOTAL 50");
  await page.clock.runFor(329);
  await expect(score).toHaveAttribute("data-sky-award", "intro");
  await page.clock.runFor(1);
  await expect(score).toHaveAttribute("data-sky-award", "reveal");
  const layout = await score.evaluate((card) => {
    const lcd = card.parentElement!.getBoundingClientRect();
    const digits = card.querySelector<HTMLElement>(".drive-figure")!;
    for (const animation of digits.getAnimations()) animation.finish();
    const bounds = digits.getBoundingClientRect();
    const plus = digits.querySelector(".drive-plus")!.getBoundingClientRect();
    const figures = [...digits.querySelectorAll("span:not(.drive-plus)")];
    const first = figures[0].getBoundingClientRect();
    const last = figures.at(-1)!.getBoundingClientRect();
    return {
      centered:
        Math.abs(bounds.y + bounds.height / 2 - lcd.y - lcd.height / 2) < 1 &&
        Math.abs((first.left + last.right) / 2 - lcd.x - lcd.width / 2) < 1,
      joined: Math.abs(plus.right - first.left) < 1,
      large: digits.offsetHeight >= lcd.width * 0.17,
      fits: plus.left >= lcd.left && last.right <= lcd.right,
    };
  });
  expect(layout).toEqual({
    centered: true,
    joined: true,
    large: true,
    fits: true,
  });
  await forceNext(page, "bell");
  await page.keyboard.press("Space");
  await expect(score).toHaveAttribute("data-sky-award", "flight");
  await expect(amount).toHaveCSS("animation-name", "sky-collect");
  await expect(score).toHaveText("＋1000");
  await expect(stage).not.toHaveAttribute("data-zoom");
  await page.clock.runFor(travelMs - 1);
  await expect(total).toHaveText("TOTAL 50");
  await page.clock.runFor(1);
  await expect(score).toHaveCount(0);
  await expect(total).toHaveText("TOTAL 1050");
  await expect(total.locator("img")).toHaveCount(0);
  await expect(totalDigits).toHaveText("1050");
  expect((await total.boundingBox())!.x).toBeCloseTo(totalLeft, 1);
  expect((await totalDigits.boundingBox())!.x).toBeCloseTo(digitsLeft, 1);
  await expect(totalDigits).toHaveCSS(
    "font-size",
    await total.evaluate((el) => getComputedStyle(el).fontSize),
  );
  expect(
    await totalDigits.evaluate(
      (el) => getComputedStyle(el, "::after").backgroundClip,
    ),
  ).toMatch(/^text(?:,\s*text)*$/);
});

for (const [roll, gain, zoom] of [
  [0, 50, undefined],
  [0.5, 100, "1"],
  [0.95, 300, "2"],
] as const) {
  test(`${gain}枚の構図を途中復帰しても保ち、停止フラッシュは繰り返さない`, async ({
    page,
  }) => {
    await page.goto("/");
    await load(page, draw(roll));
    const stage = page.locator("#driveStage");
    await page.keyboard.press("1");
    await page.reload();
    await expect(stage).not.toHaveAttribute("data-sky-flash");
    if (zoom) await expect(stage).toHaveAttribute("data-zoom", "1");
    else await expect(stage).not.toHaveAttribute("data-zoom");
    await page.keyboard.press("3");
    if (zoom) await expect(stage).toHaveAttribute("data-zoom", zoom);
    else await expect(stage).not.toHaveAttribute("data-zoom");
    await page.keyboard.press("2");
    await expect(page.locator("#driveScore")).toHaveText(`＋${gain}`);
  });
}

test("レア役の加算額だけが再読込で復元され、次のレバーで消える", async ({
  page,
}) => {
  await page.goto("/");
  await load(page, draw(0.999, "strong"));
  const dialogue = page.locator(".lcd .lyric");
  await expect(dialogue).toBeEmpty();
  await stopAll(page);
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("＋1000");
  await page.reload();
  await expect(score).toHaveText("＋1000");
  await expect(dialogue).toBeEmpty();
  await forceNext(page, "bell");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("Space");
  await expect(score).toHaveCount(0);
  await expect(page.locator("#driveTotal")).toHaveText("TOTAL 1050");
  await expect(page.locator("#bonusOrder")).toBeHidden();
});

test("最終停止後のMAX BETで金色の背景と中央に合計枚数を表示し、レバーでDUAL BONUSを始める", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await load(page, draw(0.999, "miss", 6));
  await stopAll(page);
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("＋1000");
  await expect(page.locator("#lever")).toHaveAttribute("data-action", "bet");
  await page.keyboard.press("b");
  await expect(score).toHaveText("1300枚");
  await expect(score.locator("img")).toHaveCount(4);
  await expect(page.locator("#driveStage .drive-title strong")).toHaveText(
    "TOTAL",
  );
  await expect(
    page.locator("#stage:visible, #count:visible, #driveTotal:visible"),
  ).toHaveCount(0);
  await expect(page.locator("#pay")).toHaveText("0");
  await expectResultMotion(page);
  await expectResultLayout(page);
  await page.reload();
  await expect(score).toHaveText("1300枚");
  await expect(score.locator("img")).toHaveCount(4);
  expect(
    await score.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .filter((a) => a.id === "drive-result"),
    ),
  ).toHaveLength(0);
  await expect(page.locator("#driveStage")).not.toHaveAttribute("data-merge");
  await expectResultLayout(page);
  await expect(page.locator("#lever")).toHaveAttribute("data-action", "start");
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await forceNext(page, "strong");
  await page.click("#lever");
  const title = page.locator("#stage");
  await expect(title).toHaveText("DUAL BONUS");
  await expect(title).toHaveCSS("color", "rgb(255, 244, 173)");
  const count = page.locator("#count");
  await expect(count).toBeVisible();
  await expect(count).toHaveText("LAST 1300");
  await expect(count).toHaveCSS("color", "rgb(255, 244, 173)");
  expect(
    await count.evaluate((el) => {
      const readout = el.getBoundingClientRect();
      const lcd = el.closest(".lcd")!.getBoundingClientRect();
      return (
        readout.left > lcd.left + lcd.width / 2 &&
        readout.top < lcd.top + lcd.height / 4
      );
    }),
  ).toBe(true);
  const total = page.locator("#driveTotal");
  const stage = page.locator("#driveStage");
  const dialogue = page.locator(".lcd .lyric");
  await expect(total).toBeHidden();
  await expect(dialogue).toBeEmpty();
  await expect(page.locator("#driveScore, #driveStage")).toHaveCount(0);
  const film = page.locator("#backdrop video.stageFilm");
  await expect(film).toHaveCSS("opacity", "1");
  for (const [index, key] of ["1", "3"].entries()) {
    await page.keyboard.press(key);
    await expect(dialogue).toBeEmpty();
    await expect(stage).not.toHaveAttribute("data-sky-flash");
    await expect(stage.locator(".drive-flash")).toHaveCSS(
      "animation-name",
      "none",
    );
    await expect(stage).toHaveAttribute("data-zoom", String(index + 1));
    await expect(stage.locator("canvas:visible")).toHaveCount(0);
    await expect(score).toHaveCount(0);
    await expect(film).toHaveCSS("scale", index === 0 ? "1.12" : "1.26");
  }
  await page.keyboard.press("2");
  await expect(score).toHaveText("＋300");
  await expect(count).toHaveText("LAST 1599");
  await expect(dialogue).toBeEmpty();
  await expect(score.locator("img")).toHaveCount(4);
  await expect(score).toHaveAttribute("data-sky-award", "intro");
  await expectUprightGrowth(score.locator(".drive-figure"));
  await page.clock.runFor(330);
  await expect(score).toHaveAttribute("data-sky-award", "reveal");
  await page.reload();
  await expect(score).toHaveText("＋300");
  await expect(score).not.toHaveAttribute("data-motion");
  await expect(stage).not.toHaveAttribute("data-sky-flash");
  await expect(total).toBeHidden();
  await expect(count).toHaveText("LAST 1599");
  await forceNext(page, "common");
  await page.keyboard.press("Space");
  await expect(score).toHaveAttribute("data-sky-award", "flight");
  await expect(stage).toHaveCount(0);
  await page.clock.runFor(travelMs - 1);
  await expect(count).toHaveText("LAST 1599");
  await page.clock.runFor(1);
  await expect(score).toHaveCount(0);
  for (const key of "132") {
    await page.keyboard.press(key);
    await expect(stage).toHaveCount(0);
  }
  await expect(score).toHaveCount(0);
  await expect(total).toBeHidden();
  await expect(count).toHaveText("LAST 1584");
});

test("動きを減らす設定では320px幅の4桁の合計を中央に表示する", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const s = initial();
  play(s, "legend");
  play(s, "miss");
  for (let i = 0; i < 6; i++) play(s, "strong", 0.999);
  expect(start(s, "strong", () => 0.999)).toBe(true);
  await load(page, s);
  await stopAll(page);
  await page.keyboard.press("b");
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("7000枚");
  const glyphs = score.locator("img");
  await expect(glyphs).toHaveCount(4);
  expect(
    await glyphs.evaluateAll((images: HTMLImageElement[]) =>
      images.map((image) => image.src.split("/").at(-1)),
    ),
  ).toEqual(Array.from("7000", (digit) => `drive-prism-${digit}.webp`));
  expect(
    await score.evaluate((el) => el.getAnimations({ subtree: true })),
  ).toHaveLength(0);
  await expectResultLayout(page);
});

test("3桁の合計も中央に残し、動きを減らす設定では背景を固定する", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await load(page, draw(0, "miss", 6));
  await stopAll(page);
  await page.keyboard.press("b");
  await expect(page.locator("#driveScore")).toHaveText("350枚");
  await expect(page.locator("#driveScore img")).toHaveCount(3);
  await expectResultLayout(page);
  const canvas = page.locator("#driveStage canvas[data-scene=finish]");
  const snapshot = () =>
    canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  const still = await snapshot();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect(await snapshot()).toBe(still);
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
  await page.keyboard.press("b");
  await expect(page.locator("#stage")).toBeHidden();
  await expect(page.locator("#backdrop video")).toHaveCount(0);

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
