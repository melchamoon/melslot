import { finishDriveJudge, playGame } from "../test/support.ts";
import type { Page } from "@playwright/test";
import { skyIntroMs, travelMs } from "../src/blue-collect.ts";
import { start } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { test, expect } from "./fixtures.ts";
import { forceNext } from "./debug.ts";
import { driveAward } from "./award-state.ts";
import {
  expectNoAwardFlash,
  expectAwardGlyphHeight,
  expectAwardMotion,
  expectAwardPlus,
  expectAwardWidth,
} from "./award-motion.ts";

function driveStarted() {
  const s = driveAward("miss", 0);
  finishDriveJudge(s);
  return s;
}

// The page starts on an actual unstopped spin so reload resumes the game.
function draw(random: number, role: Flag = "miss", rounds = 1) {
  const s = driveStarted();
  for (let i = 0; i < rounds; i++) playGame(s, "miss", 0);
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
    const scoreLayer = lcd.querySelector("#driveScore")!;
    for (const motion of scoreLayer.getAnimations({ subtree: true }))
      if (Number.isFinite(motion.effect?.getComputedTiming().endTime))
        motion.finish();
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
      large:
        Math.abs(figure.width - screen.width * 0.8) < 1 &&
        figure.height >= screen.height * 0.44,
      fits: score.scrollWidth <= score.clientWidth + 1,
    };
  });
  expect(layout).toEqual({
    fullBleed: true,
    centered: true,
    large: true,
    fits: true,
  });
}

test("第3停止で虹色の加算額を中央に大きく出し、次のレバーで金色の合計に吸収する", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const stage = page.locator("#driveStage");
  const cut = stage.locator(".st-last-cut[data-cut=rainbow][data-face=duo]");
  const score = page.locator("#driveScore");
  const amount = score.locator(".drive-figure");
  const total = page.locator("#driveTotal");
  const totalDigits = total.locator("[data-digit]");
  await load(page, draw(0.999, "strong"));
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const totalLeft = (await total.boundingBox())!.x;
  const digitsLeft = (await totalDigits.boundingBox())!.x;
  const title = page.locator("#stage");
  const games = page.locator(".lcd > .award-games");
  await expect(games).toBeVisible();
  const gloss = (node: Element) =>
    getComputedStyle(node, "::after").backgroundImage;
  const remainingDigit = games.locator("b");
  expect(await remainingDigit.evaluate(gloss)).toBe("none");
  expect(await totalDigits.evaluate(gloss)).toContain("linear-gradient");
  for (const property of ["font-size", "color"])
    await expect(remainingDigit).toHaveCSS(
      property,
      await games.evaluate(
        (el, name) => getComputedStyle(el).getPropertyValue(name),
        property,
      ),
    );
  await expect(games).toHaveText("LAST 5G");
  await expect(title).toHaveText("DUAL DRIVE");
  await expect(title).toHaveCSS("color", "rgb(255, 244, 173)");
  await expect(total).toHaveCSS("color", "rgb(255, 244, 173)");
  const background = stage.locator("canvas[data-scene=drive]");
  await expect(background).toBeVisible();
  const frame = () =>
    background.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const beforeStops = await frame();
  await expect(stage.locator("canvas[data-scene=finish]")).toBeHidden();
  await expect(
    page.locator("#segments, .drive-wings, .drive-glints"),
  ).toHaveCount(0);
  for (const [index, key] of ["1", "3"].entries()) {
    await page.keyboard.press(key);
    if (index === 0) {
      // Keep the CSS animation from ending while checking the stop inputs.
      await cut.evaluate((el) => {
        for (const animation of el.getAnimations()) animation.pause();
      });
    }
    await expect(score).toHaveCount(0);
    await expect(stage.locator("canvas[data-scene=drive]")).toBeVisible();
    await expect(stage).not.toHaveAttribute("data-sky-flash");
    await expect(stage.locator(".drive-flash")).toHaveCount(0);
    await expect(stage).not.toHaveAttribute("data-zoom");
    await expect(cut).toHaveCount(1);
    await expect(total).toHaveText("TOTAL 50");
    expect((await frame()) === beforeStops).toBe(true);
    await expect(games).toHaveText("LAST 5G");
  }
  await page.keyboard.press("2");
  expect((await frame()) === beforeStops).toBe(true);
  await expect(games).toHaveText("LAST 5G");
  await expect(stage).not.toHaveAttribute("data-sky-flash");
  await expect(stage).not.toHaveAttribute("data-zoom");
  await expect(score).toHaveAttribute("data-sky-award", "intro");
  await expect(stage.locator(".st-last-cut")).toHaveCount(0);
  await expectAwardMotion(amount, 0.8);
  await expectNoAwardFlash(score);
  await expect(score.locator("img")).toHaveCount(5);
  await expect(amount.locator(".drive-plus")).toHaveCSS("font-size", "0px");
  await expect(score).toHaveText("＋1000");
  const plusRatio = await amount.evaluate((figure) => {
    const plus = figure.querySelector<HTMLElement>(".drive-plus img")!;
    const digit = figure.querySelector<HTMLElement>(
      ".drive-glyphs > span:not(.drive-plus) img",
    )!;
    return plus.offsetHeight / digit.offsetHeight;
  });
  expect(plusRatio).toBeCloseTo(0.7, 2);
  await expect(total).toHaveText("TOTAL 50");
  const lamps = () =>
    page.evaluate(() => {
      const glass = document.querySelector(".cabinet-glass")!;
      const bay = document.querySelector(".bay")!;
      const read = (style: CSSStyleDeclaration) => [
        style.animationName,
        style.animationDelay,
        style.animationDuration,
        style.backgroundImage,
      ];
      return {
        dim: getComputedStyle(glass).filter,
        inner: getComputedStyle(bay, "::before").filter,
        rails: [...glass.children].map((el) => read(getComputedStyle(el))),
        slots: ["::before", "::after"].map((part) =>
          read(getComputedStyle(bay, part)),
        ),
      };
    });
  await page.clock.runFor(skyIntroMs - 1);
  expect(await lamps()).toMatchObject({
    dim: "brightness(0.16)",
    inner: "brightness(0.16)",
  });
  await expect(score).toHaveAttribute("data-sky-award", "intro");
  await page.clock.runFor(1);
  await expect(score).toHaveAttribute("data-sky-award", "reveal");
  const lit = await lamps();
  expect(lit.dim).toBe("none");
  expect(lit.rails[0]).toEqual(lit.rails[1]);
  expect(lit.slots[0]).toEqual(lit.slots[1]);
  for (const lens of [lit.rails[0], lit.slots[0]]) {
    expect(lens.slice(0, 3)).toEqual(["cabinet-wave", "0s", "0.68s"]);
    expect(lens[3]).toContain("255, 176, 25");
  }
  const layout = await score.evaluate((card) => {
    const lcd = card.parentElement!.getBoundingClientRect();
    const digits = card.querySelector<HTMLElement>(".drive-figure")!;
    for (const animation of digits.getAnimations()) animation.finish();
    const bounds = digits.getBoundingClientRect();
    const plus = digits.querySelector(".drive-plus")!.getBoundingClientRect();
    const figures = [
      ...digits.querySelectorAll(".drive-glyphs > span:not(.drive-plus)"),
    ];
    const first = figures[0].getBoundingClientRect();
    const last = figures.at(-1)!.getBoundingClientRect();
    return {
      centered:
        Math.abs(bounds.y + bounds.height / 2 - lcd.y - lcd.height / 2) < 1 &&
        Math.abs((first.left + last.right) / 2 - lcd.x - lcd.width / 2) < 1,
      joined: plus.right >= first.left - 1 && plus.right < first.right,
      large: digits.offsetHeight >= lcd.width * 0.17,
      fits: plus.left >= lcd.left && last.right <= lcd.right,
      plusReadable: plus.width >= lcd.width * 0.12 - 1,
    };
  });
  expect(layout).toEqual({
    centered: true,
    joined: true,
    large: true,
    fits: true,
    plusReadable: true,
  });
  await expectAwardPlus(amount);
  await forceNext(page, "bell");
  await page.keyboard.press("Space");
  await expect(games).toHaveText("LAST 4G");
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

for (const [role, roll, gain, color, finish, width] of [
  ["miss", 0, 50, undefined, "diamond", 0.6],
  ["miss", 0.2, 100, "red", "gold", 0.7],
  ["replay", 0.85, 200, "red", "gold", 0.7],
  ["strong", 0.95, 300, "rainbow", "prism", 0.8],
] as const) {
  test(`${gain}枚の第1停止だけでカットインを判定し、復帰時に再生しない`, async ({
    page,
  }) => {
    await page.goto("/");
    await load(page, draw(roll, role));
    const stage = page.locator("#driveStage");
    const cut = stage.locator(".st-last-cut");
    const canvas = stage.locator("canvas[data-scene=drive]");
    await expect(cut).toHaveCount(0);
    await page.keyboard.press("1");
    if (color) {
      await expect(cut).toHaveAttribute("data-cut", color);
      await expect(cut).toHaveAttribute(
        "data-face",
        color === "red" ? /^(drum|string)$/ : "duo",
      );
    } else await expect(cut).toHaveCount(0);
    await expect(canvas).toHaveCSS("transform", "none");
    await page.reload();
    await expect(stage).not.toHaveAttribute("data-sky-flash");
    await expect(cut).toHaveCount(0);
    await page.keyboard.press("3");
    await expect(cut).toHaveCount(0);
    await expect(canvas).toHaveCSS("transform", "none");
    await page.keyboard.press("2");
    const figure = page.locator("#driveScore .drive-figure");
    await expect(figure).toHaveText(`＋${gain}`);
    if (role === "replay") {
      expect(
        await page
          .locator("[data-flashing] .hit-lit")
          .evaluateAll((nodes) =>
            nodes.map((node) => [
              getComputedStyle(node).animationName,
              getComputedStyle(node).animationDelay,
            ]),
          ),
      ).toEqual([
        ["driveDip", "0.08s"],
        ["driveDip", "0.04s"],
        ["driveDip", "0s"],
      ]);
    }
    const glyphs = figure.locator(".drive-glyphs img");
    for (const [index, glyph] of [
      "plus",
      ...String(gain).split(""),
    ].entries()) {
      await expect(glyphs.nth(index)).toHaveAttribute(
        "src",
        new RegExp(`drive-${finish}-${glyph}\\.webp$`),
      );
    }
    const length = String(gain).length;
    await expectAwardWidth(figure, (width / 3) * length);
    await expectAwardGlyphHeight(
      figure.locator(".drive-glyphs > span:not(.drive-plus) img"),
      length,
      width,
    );
    await expectAwardPlus(figure);
    await page.reload();
    await expect(figure).toHaveText(`＋${gain}`);
    await expectAwardWidth(figure, (width / 3) * length);
    await expect(glyphs).toHaveCount(length + 1);
    await expectAwardPlus(figure);
    await expect(figure).toHaveCSS("animation-name", "none");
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
  await page.keyboard.press("Space");
  await expect(score).toHaveCount(0);
  await expect(page.locator("#driveTotal")).toHaveText("TOTAL 1050");
  await expect(page.locator("#bonusOrder")).toBeHidden();
});

test("最終停止後のMAX BETで金色の背景と中央に合計枚数を表示し、レバーでDUAL BONUSを始める", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0.999;
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await load(page, draw(0, "miss", 5));
  await stopAll(page);
  const games = page.locator(".lcd > .award-games");
  await expect(games).toHaveText("LAST 1G");
  await expect(games).toHaveCSS("color", "rgb(255, 244, 173)");
  await forceNext(page, "strong");
  await page.keyboard.press("Space");
  await expect(games).toHaveText("LAST 0G");
  await expect(games.locator("b")).toHaveText("0");
  for (const key of "132") {
    await page.keyboard.press(key);
    await expect(games).toHaveText("LAST 0G");
    if (key === "1") {
      await page.reload();
      await expect(games).toHaveText("LAST 0G");
    }
  }
  await page.reload();
  await expect(games).toHaveText("LAST 0G");
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("＋1000");
  await expect(page.locator("#lever")).toHaveAttribute("data-action", "bet");
  // Keep the short spin available while the assertions seek its keyframes.
  await page.addStyleTag({
    content:
      '#driveScore[data-phase="finish"] .drive-figure { animation-play-state: paused !important }',
  });
  await page.keyboard.press("b");
  await expect(games).toBeHidden();
  await expect(score).toHaveText("1300");
  await expect(score.locator("img")).toHaveCount(4);
  await expect(page.locator("#driveStage .drive-title strong")).toHaveText(
    "TOTAL",
  );
  await expect(
    page.locator("#stage:visible, #count:visible, #driveTotal:visible"),
  ).toHaveCount(0);
  await expect(page.locator("#pay")).toHaveText("0");
  const resultDigits = score.locator(".drive-figure");
  await expectAwardMotion(resultDigits, 0.8);
  await expectNoAwardFlash(score);
  await expectResultLayout(page);
  await page.reload();
  await expect(score).toHaveText("1300");
  await expect(score.locator("img")).toHaveCount(4);
  expect(
    await score.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .filter(
          (a) => a instanceof CSSAnimation && a.animationName === "sky-grow",
        ),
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
    await expect(stage.locator(".drive-flash")).toHaveCount(0);
    await expect(stage).toHaveAttribute("data-zoom", String(index + 1));
    await expect(stage.locator("canvas:visible")).toHaveCount(0);
    await expect(score).toHaveCount(0);
    await expect(film).toHaveCSS("scale", index === 0 ? "1.12" : "1.26");
  }
  await page.keyboard.press("2");
  await expect(score).toHaveText("＋300");
  await expect(count).toHaveText("LAST 1600");
  await expect(dialogue).toBeEmpty();
  await expect(score.locator("img")).toHaveCount(4);
  await expect(score).toHaveAttribute("data-sky-award", "intro");
  await expectAwardMotion(score.locator(".drive-figure"), 0.8);
  await expectNoAwardFlash(score);
  await page.clock.runFor(skyIntroMs);
  await expect(score).toHaveAttribute("data-sky-award", "reveal");
  await page.reload();
  await expect(score).toHaveText("＋300");
  await expect(score).not.toHaveAttribute("data-motion");
  await expect(stage).not.toHaveAttribute("data-sky-flash");
  await expect(total).toBeHidden();
  await expect(count).toHaveText("LAST 1600");
  await forceNext(page, "common");
  await page.keyboard.press("Space");
  await expect(score).toHaveAttribute("data-sky-award", "flight");
  await expect(stage).toHaveCount(0);
  await page.clock.runFor(travelMs - 1);
  await expect(count).toHaveText("LAST 1600");
  await page.clock.runFor(1);
  await expect(score).toHaveCount(0);
  for (const key of "132") {
    await page.keyboard.press(key);
    await expect(stage).toHaveCount(0);
  }
  await expect(score).toHaveCount(0);
  await expect(total).toBeHidden();
  await expect(count).toHaveText("LAST 1600");
});

test("320px幅の4桁の合計を中央に表示する", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const s = driveStarted();
  for (let i = 0; i < 6; i++) playGame(s, "strong", 0.999);
  expect(start(s, "strong", () => 0.999)).toBe(true);
  await load(page, s);
  await stopAll(page);
  await page.keyboard.press("b");
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("7000");
  const glyphs = score.locator("img");
  await expect(glyphs).toHaveCount(4);
  expect(
    await glyphs.evaluateAll((images: HTMLImageElement[]) =>
      images.map((image) => image.src.split("/").at(-1)),
    ),
  ).toEqual(Array.from("7000", (digit) => `drive-prism-${digit}.webp`));
  await expectResultLayout(page);
});

test("3桁の合計も中央に表示する", async ({ page }) => {
  await page.goto("/");
  await load(page, draw(0, "miss", 6));
  await stopAll(page);
  await page.keyboard.press("b");
  await expect(page.locator("#driveScore")).toHaveText("350");
  await expect(page.locator("#driveScore img")).toHaveCount(3);
  await expectResultLayout(page);
});

test("リザルトの虹色素材が欠けても合計を文字で表示する", async ({ page }) => {
  await page.route("**/assets/drive-prism-3.webp", (route) => route.abort());
  await page.goto("/");
  await load(page, draw(0.999, "strong", 6));
  await stopAll(page);
  await page.keyboard.press("b");
  const score = page.locator("#driveScore");
  await expect(score).toHaveText("1300");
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
  for (const key of "13") await page.keyboard.press(key);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expectMovingDuet(page);
});
