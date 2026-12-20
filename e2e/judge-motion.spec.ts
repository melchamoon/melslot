import {
  expectNoAwardFlash,
  expectAwardGlyphHeight,
  expectAwardMotion,
  expectAwardPlus,
  expectAwardWidth,
  holdAwardMotion,
} from "./award-motion.ts";
import type { Page } from "@playwright/test";
import { start } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { skyIntroMs, travelMs } from "../src/blue-collect.ts";
import type { GameState } from "../src/engine/types.ts";
import { playGame } from "../test/support.ts";
import { liveJudgeAward } from "./award-state.ts";
import { savedGame, seedSave } from "./save.ts";
import { expect, test } from "./fixtures.ts";

const judgeRoll = 0.98;
const view = "#judgeView";
const advance = (page: Page) => page.click("#lowerPanel");

function fromAward() {
  const s = liveJudgeAward(judgeRoll);
  s.points = 1000;
  return s;
}

function blueSeven() {
  const s = fromAward();
  playGame(s, "miss", judgeRoll);
  expect(decideJudge(s, () => judgeRoll, "blue")).toBe(true);
  return s;
}

async function load(page: Page, s: GameState) {
  await page.setViewportSize({ width: 320, height: 568 });
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

test("右から止めても第1停止はめるちゃも、第2停止はナギ、第3停止でレバーを促し、7の種類を示さない", async ({
  page,
}) => {
  await load(page, fromAward());
  await advance(page);
  const stage = page.locator(view);
  await expect(stage).toHaveAttribute("data-cut", "poster");
  await expect(stage.locator(".judge-badge")).toBeHidden();
  await expect(stage.locator(".judge-badge")).toBeEmpty();
  await expect(stage.locator(".judge-count img, .judge-pick img")).toHaveCount(
    2,
  );
  await expect(stage.locator(".judge-poster")).toBeVisible();
  await expect(stage.locator(".judge-shots")).toBeHidden();
  await expect(stage.locator(".judge-title")).toHaveText("LIVE JUDGE");
  const call = stage.locator(".judge-call");
  await expect(call).toBeHidden();
  await expect(stage.locator(".judge-title")).toBeVisible();
  for (const [key, cut, lamp] of [
    ["3", "count", "right"],
    ["1", "pick", "left"],
    ["2", "unison", "center"],
  ]) {
    await page.keyboard.press(key);
    await expect(stage).toHaveAttribute("data-cut", cut);
    await expect(stage).toHaveAttribute("data-lamp", lamp);
    await expect(stage.locator(".judge-poster")).toBeHidden();
    await expect(stage.locator(".judge-count img")).toBeVisible({
      visible: cut !== "pick",
    });
    await expect(stage.locator(".judge-pick img")).toBeVisible({
      visible: cut !== "count",
    });
    await expect(stage.locator(".judge-badge")).toBeHidden();
    await expect(call).toBeVisible({ visible: cut === "unison" });
    await expect(stage.locator(".judge-title")).toBeVisible({
      visible: cut !== "unison",
    });
    await expect(page.locator("#judgeView[data-kind], .judge-art")).toHaveCount(
      0,
    );
  }
  await expect(stage).toHaveAttribute("data-step", "ready");
  await expect(call).toHaveText("レバーを叩け！oror");
  const odds = call.locator(".judge-call-odds");
  await expect(odds).toHaveAttribute("role", "img");
  await expect(odds.locator("> span")).toHaveCount(3);
  for (const [n, src] of [/7-red/, /7-red/, /7-red/, /7-blue/].entries())
    await expect(odds.locator("img").nth(n)).toHaveAttribute("src", src);
  await expect(odds.locator("img")).toHaveCount(4);
  await expect(odds.locator("> span").nth(1).locator("img")).toHaveCount(2);
  await expect(call.locator("> b")).toHaveCSS(
    "animation-name",
    "judge-call-slam",
  );
  // The call holds still once it has landed.
  await expect
    .poll(
      () =>
        call
          .locator("> b")
          .evaluate((el) =>
            el.getAnimations().filter((a) => a.playState === "running"),
          )
          .then((a) => a.length),
      { timeout: 4000 },
    )
    .toBe(0);
  await page.reload();
  await expect(stage).toHaveAttribute("data-cut", "unison");
  await expect(call).toBeVisible();
  await expect(call.locator("> b")).toHaveCSS("animation-name", "none");
  await expect(
    page.locator("#judgeView[data-motion], #judgeView[data-lamp]"),
  ).toHaveCount(0);
});

// Landmarks measured on the two 1344×756 opening shots. Sample in LCD
// space, accounting for the scales, translations and the diagonal mask.
function clearFaces(stage: HTMLElement) {
  const box = (selector: string) =>
    stage.querySelector(selector)!.getBoundingClientRect();
  const lcd = stage.getBoundingClientRect();
  const brush = stage.querySelectorAll<SVGPathElement>(".judge-brush path");
  function covered(x: number, y: number) {
    const point = new DOMPoint(x, y);
    return Array.from(brush).some((path) =>
      path.isPointInFill(point.matrixTransform(path.getScreenCTM()!.inverse())),
    );
  }
  const errors: string[] = [];
  if (stage.dataset.cut !== "pick") {
    const drum = box(".judge-count img");
    if (covered(drum.left + drum.width * 0.49, drum.top + drum.height * 0.565))
      errors.push("mouth");
    const tipY = drum.top + drum.height * 0.37;
    const tipX = drum.left + drum.width * 0.765;
    // Left edge of the lightning bolt above its first bend (63%,0) → (57%,39%).
    const split =
      stage.dataset.cut === "count"
        ? lcd.right
        : lcd.left +
          lcd.width * (0.63 - (0.06 * (tipY - lcd.top)) / lcd.height / 0.39);
    if (tipX >= Math.min(split, lcd.right) || tipY < lcd.top)
      errors.push("sticks");
  }
  if (stage.dataset.cut !== "count") {
    const guitar = box(".judge-pick img");
    if (
      covered(
        guitar.left + guitar.width * 0.59,
        guitar.top + guitar.height * 0.38,
      )
    )
      errors.push("guitar mouth");
  }
  return errors;
}

test("実画の口元とスティック先を筆跡や稲妻から離し、開始画面は静止状態で復元する", async ({
  page,
}) => {
  await load(page, fromAward());
  await advance(page);
  const stage = page.locator(view);
  await page.reload();
  await expect(stage).toHaveAttribute("data-cut", "poster");
  await expect(stage.locator(".judge-shots")).toBeHidden();
  await expect(stage.locator(".judge-poster")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(stage.locator(".judge-title")).toHaveCSS(
    "animation-name",
    "none",
  );
  for (const [key, cut] of [
    ["1", "count"],
    ["3", "pick"],
    ["2", "unison"],
  ]) {
    await page.keyboard.press(key);
    await expect(stage).toHaveAttribute("data-cut", cut);
    await expect(stage.locator(".judge-badge")).toBeHidden();
    await expect(
      stage.locator(cut === "pick" ? ".judge-pick img" : ".judge-count img"),
    ).toBeVisible();
    await stage.evaluate(async (el) => {
      const cuts = el
        .getAnimations({ subtree: true })
        .filter(
          (a) =>
            a instanceof CSSAnimation &&
            /^(judge-punch-|judge-quake)/.test(a.animationName),
        );
      await Promise.all(cuts.map((a) => a.finished));
    });
    for (const width of [320, 430]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      expect(await stage.evaluate(clearFaces), cut + " " + width).toEqual([]);
    }
  }
});

const stageTotal = (page: Page, n: number) =>
  expect(page.locator(".judge-value")).toHaveText(String(n));

async function animated(page: Page, s: GameState) {
  const epoch = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await load(page, s);
  // The JS clock drives the actual award. Seek the CSS flight independently,
  // so a slow CI worker can still inspect the first and penultimate frames.
  await page.addStyleTag({
    content: `
    .judge-add > span, .judge-value > span {animation-play-state: paused !important;}
  `,
  });
  await holdAwardMotion(page);
}

async function noTable(page: Page) {
  await expect(page.locator("#judgeView table")).toHaveCount(0);
}

async function collected(page: Page, value: number) {
  await stageTotal(page, value);
  await expect(page.locator(".judge-add")).toBeHidden();
  await expect(page.locator(".judge-add")).toBeEmpty();
  await expect(page.locator("#judgeView")).not.toHaveAttribute(
    "data-sky-award",
  );
}

test("青7の第3停止で枚数が拡大し、次のレバーでTOTALに加算する", async ({
  page,
}) => {
  await animated(page, blueSeven());
  await advance(page);
  const stage = page.locator(view);
  const gain = stage.locator(".judge-add");
  const title = stage.locator(".judge-title");
  const total = stage.locator(".judge-medals");
  const rail = page.locator(".cabinet-glass i").first();
  await expect(rail).toHaveCSS("background-image", /35, 138, 255/);
  await expect(rail).toHaveCSS("animation-name", "cabinet-wave");
  await expect(title).toHaveText("SKY BONUS");
  await expect(total.locator("em")).toHaveText("TOTAL");
  for (const label of [title, total.locator("em")]) {
    await expect(label).toBeVisible();
    await expect(label).toHaveCSS("color", "rgb(255, 244, 173)");
  }
  const games = stage.locator(".award-games");
  await expect(games).toHaveText("LAST 5G");
  const digit = games.locator("b");
  for (const property of ["font-size", "color"])
    await expect(digit).toHaveCSS(
      property,
      await games.evaluate(
        (el, name) => getComputedStyle(el).getPropertyValue(name),
        property,
      ),
    );
  const labelBox = (await games.boundingBox())!;
  const digitBox = (await digit.boundingBox())!;
  expect(digitBox.x).toBeGreaterThan(labelBox.x);
  expect(digitBox.x + digitBox.width).toBeLessThan(labelBox.x + labelBox.width);
  const header = (await stage.boundingBox())!;
  const titleBox = (await title.boundingBox())!;
  const totalBox = (await total.boundingBox())!;
  expect(titleBox.x - header.x).toBeLessThan(header.width * 0.04);
  expect(header.x + header.width - totalBox.x - totalBox.width).toBeLessThan(
    header.width * 0.04,
  );
  expect(titleBox.y).toBeCloseTo(totalBox.y, 1);
  await expect(stage.locator(".judge-rig")).toBeHidden();
  for (const [n, key] of ["2", "1"].entries()) {
    await page.keyboard.press(key);
    await expect(stage).toHaveAttribute("data-sky", "day");
    await expect(stage).toHaveAttribute("data-sky-flash", String(n + 1));
    await expect(games).toHaveText("LAST 5G");
    await stageTotal(page, 0);
    await expect(gain).toBeHidden();
  }
  await page.keyboard.press("3");
  await expect(games).toHaveText("LAST 5G");
  await noTable(page);
  await expect(stage).toHaveAttribute("data-sky-award", "intro");
  await expect(rail).toHaveCSS("animation-name", "none");
  await stageTotal(page, 0);
  expect((await savedGame(page)).amount).toMatchObject({ value: 50, games: 1 });
  await page.clock.runFor(skyIntroMs - 1);
  await expect(gain).toHaveText("＋50");
  await stageTotal(page, 0);
  await page.clock.runFor(1);
  await expect(stage).toHaveAttribute("data-sky-award", "reveal");
  await expect(rail).toHaveCSS("background-image", /255, 176, 25/);
  await expect(rail).toHaveCSS("animation-duration", "0.68s");
  await expect(gain).toHaveText("＋50");
  expect(
    await gain.evaluate((el) => getComputedStyle(el, "::after").content),
  ).toBe("none");
  const glyphs = gain.locator(".drive-glyphs img");
  await expect(glyphs).toHaveCount(3);
  for (const [index, glyph] of ["plus", "5", "0"].entries()) {
    await expect(glyphs.nth(index)).toHaveAttribute(
      "src",
      new RegExp(`drive-diamond-${glyph}\\.webp$`),
    );
  }
  await stageTotal(page, 0);
  await expectAwardMotion(gain, (0.6 / 3) * 2);
  await expectAwardGlyphHeight(
    gain.locator(".drive-glyphs > span:not(.drive-plus) img"),
    2,
    0.6,
  );
  await expectNoAwardFlash(stage.locator(".judge-score"));
  const layout = await gain.evaluate((el) => {
    for (const animation of el.getAnimations()) animation.finish();
    const lcd = el.closest(".lcd")!.getBoundingClientRect();
    const parts = [...el.querySelectorAll(".drive-glyphs img")];
    const [plus, first, last] = parts.map((part) =>
      part.getBoundingClientRect(),
    );
    return {
      centered:
        Math.abs((first.left + last.right) / 2 - lcd.left - lcd.width / 2) < 1,
      joined: plus.right >= first.left - 1 && plus.right < first.right,
    };
  });
  expect(layout).toEqual({ centered: true, joined: true });
  const bounds = (await stage.boundingBox())!;
  const number = (await gain.boundingBox())!;
  expect(
    Math.abs(number.x + number.width / 2 - bounds.x - bounds.width / 2),
  ).toBeLessThan(2);
  expect(
    Math.abs(number.y + number.height / 2 - bounds.y - bounds.height / 2),
  ).toBeLessThan(2);
  await page.setViewportSize({ width: 430, height: 900 });
  await expectAwardWidth(gain, (0.6 / 3) * 2);
  await advance(page);
  await expect(games).toHaveText("LAST 4G");
  await expect(stage).toHaveAttribute("data-sky", "day");
  await expect(gain).toHaveCSS("animation-name", "sky-collect");
  await expect(glyphs).toHaveCount(3);
  await page.clock.runFor(travelMs - 1);
  await stageTotal(page, 0);
  await page.clock.runFor(1);
  await collected(page, 50);
  await page.reload();
  await collected(page, 50);
});

for (const [games, roll, skies, finish, width] of [
  [0, 0.01, ["sunset", "sunset"], "gold", 0.7],
  [1, 0.01, ["day", "sunset"], "gold", 0.7],
  [0, 0.4, ["sunset", "night"], "gold", 0.7],
  [0, 0.98, ["sunset", "night"], "prism", 0.8],
] as const) {
  test(`SKY BONUSの停止ごとの背景 ${games}G消化済み・抽選値${roll}`, async ({
    page,
  }) => {
    const s = blueSeven();
    expect(start(s, "chance", () => roll)).toBe(true);
    const amount = s.amount!;
    if ("games" in amount) Object.assign(amount, { games, value: games * 50 });
    await animated(page, s);
    const stage = page.locator(view);
    const sky = stage.locator(".sky-background");
    await expect(stage).toHaveAttribute("data-sky", "day");
    await expect(stage.locator(".cut-solo")).toHaveCount(0);
    await expect(stage.locator(".judge-sweep")).toBeHidden();
    for (const [n, key] of ["3", "1"].entries()) {
      await page.keyboard.press(key);
      await expect(stage).toHaveAttribute("data-sky", skies[n]);
      await expect(sky).toHaveCSS(
        "background-image",
        new RegExp(`sky-background-${skies[n]}\\.webp`),
      );
      await expect(stage.locator(".judge-flash")).toHaveCSS(
        "animation-name",
        n ? "judge-flash-b" : "judge-flash-a",
      );
      await expect(stage.locator(".judge-flash")).toHaveCSS(
        "animation-duration",
        "0.52s",
      );
      await expect(stage.locator(".judge-add")).toBeHidden();
      if (n === 0) {
        await page.reload();
        await expect(stage).toHaveAttribute("data-sky", skies[n]);
        await expect(stage).not.toHaveAttribute("data-sky-flash");
      }
    }
    await page.keyboard.press("2");
    const gain = stage.locator(".judge-add");
    await expectAwardWidth(gain, width);
    await expect(gain.locator(".drive-plus img")).toHaveAttribute(
      "src",
      new RegExp(`drive-${finish}-plus\\.webp$`),
    );
    await expectAwardGlyphHeight(
      gain.locator(".drive-glyphs > span:not(.drive-plus) img"),
      3,
      width,
    );
    await expectAwardPlus(gain);
    await expect(stage).toHaveAttribute("data-sky", skies[1]);
    await expect(stage.locator(".sky-light")).toHaveCount(0);
  });
}

test("青7は演出中も次のゲームを受け付け、7G目のハズレで枚数が確定する", async ({
  page,
}) => {
  await animated(page, blueSeven());
  for (let game = 0; game < 7; game++) {
    await advance(page);
    const total = game * 50;
    await stageTotal(page, Math.max(total - 50, 0));
    const stage = page.locator(view);
    const remaining = stage.locator(".award-games");
    const label = game < 6 ? `LAST ${5 - game}G` : "EXTRA";
    await expect(remaining).toHaveText(label);
    for (const key of ["2", "1"]) {
      await page.keyboard.press(key);
      await expect(remaining).toHaveText(label);
      await expect(stage).toHaveAttribute("data-sky", "day");
      await stageTotal(page, Math.max(total - 50, 0));
    }
    await page.keyboard.press("3");
    if (game < 6) await expect(remaining).toHaveText(label);
    else await expect(remaining).toBeHidden();
    await stageTotal(page, total);
    const s = await savedGame(page);
    expect(s.amount?.value ?? s.amountResult?.value).toBe(
      Math.min(total + 50, 300),
    );
    await page.clock.runFor(40);
  }
  await noTable(page);
  const result = page.locator('#judgeView[data-step="result"] .judge-medals');
  const heading = page.locator("#judgeView .drive-title");
  await expect(heading).toBeVisible();
  await expect(heading).toHaveText("SKY BONUSTOTAL");
  await expect(heading.locator("strong")).toHaveText("TOTAL");
  await expect(result.locator("em")).toBeHidden();
  await expect(result).not.toContainText("枚");
  await expect(result).toHaveCSS("animation-name", "none");
  const digits = result.locator(".judge-value");
  await expectAwardMotion(digits, 0.8);
  await expectNoAwardFlash(page.locator(view).locator(".judge-score"));
  expect(await savedGame(page)).toMatchObject({
    amount: null,
    amountResult: { value: 300, last: 0 },
    left: 300,
    bonusProgress: { games: 7 },
  });
  await page.reload();
  await collected(page, 300);
  await expect(digits).toHaveCSS("animation-name", "none");
  await expect(digits).toHaveCSS("opacity", "1");
  await expectAwardWidth(digits, 0.8);
  // The result initially displays text, then replaces it with decoded glyphs.
  // The two have different heights even after the web fonts are ready.
  const glyphs = digits.locator(".drive-glyphs img");
  await expect(glyphs).toHaveCount(3);
  await glyphs.evaluateAll((images) =>
    Promise.all(images.map((image) => (image as HTMLImageElement).decode())),
  );
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const layout = await result.evaluate((el) => {
    const lcd = el.closest(".lcd")!.getBoundingClientRect();
    const digitsBox = el.querySelector(".judge-value")!.getBoundingClientRect();
    return {
      centered:
        Math.abs(
          (digitsBox.left + digitsBox.right - lcd.left - lcd.right) / 2,
        ) < 1,
      titleAboveTotal: (() => {
        const title = el.parentElement!.querySelector(".drive-title")!;
        const label = title.querySelector("strong")!.getBoundingClientRect();
        return (
          title.getBoundingClientRect().top < label.top &&
          label.bottom < digitsBox.top &&
          Math.abs(label.left + label.width / 2 - lcd.left - lcd.width / 2) < 1
        );
      })(),
    };
  });
  expect(layout).toEqual({ centered: true, titleAboveTotal: true });
  await expectAwardGlyphHeight(glyphs, 3, 0.8);
  for (const [index, glyph] of ["3", "0", "0"].entries()) {
    await expect(glyphs.nth(index)).toHaveAttribute(
      "src",
      new RegExp(`drive-prism-${glyph}\\.webp$`),
    );
  }
  await advance(page);
  await expect(page.locator(view)).toBeHidden();
  expect(await savedGame(page)).toMatchObject({
    amountResult: null,
    bonusType: "blue",
    spin: { stopped: [] },
  });
});
