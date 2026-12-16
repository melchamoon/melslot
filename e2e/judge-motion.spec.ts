import {
  expectAwardFlash,
  expectAwardGlyphHeight,
  expectAwardMotion,
  expectAwardWidth,
} from "./award-motion.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { skyIntroMs, travelMs } from "../src/blue-collect.ts";
import type { GameState } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

const rng = () => 0.98;
const view = "#judgeView";
const advance = (page: Page) => page.click("#lowerPanel");

function fromAward() {
  const s = initial();
  for (const role of ["judge", "miss"] as const) {
    expect(start(s, role, rng)).toBe(true);
    for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  }
  s.points = 1000;
  return s;
}

function blueSeven() {
  const s = fromAward();
  expect(start(s, "miss", rng)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  expect(decideJudge(s, rng, "blue")).toBe(true);
  return s;
}

async function load(page: Page, s: GameState) {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript((seed) => {
    if (!localStorage.getItem("melslot.v2"))
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s: seed, sound: false }),
      );
    Math.random = () => 0.98;
  }, s);
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

test("右から止めても第1停止はめるちゃも、第2停止はナギ、第3停止でレバーを促し、7の種類を示さない", async ({
  page,
}) => {
  await load(page, fromAward());
  await advance(page);
  const stage = page.locator(view);
  await expect(stage).toHaveAttribute("data-cut", "duet");
  await expect(stage.locator(".judge-badge")).toBeHidden();
  await expect(stage.locator(".judge-badge")).toBeEmpty();
  await expect(stage.locator(".judge-count img, .judge-pick img")).toHaveCount(
    2,
  );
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
  await expect(call.locator(".gold-letters")).toHaveCSS(
    "animation-name",
    "judge-call-slam",
  );
  // The call holds still once it has landed.
  await expect
    .poll(
      () =>
        call
          .locator(".gold-letters")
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
  await expect(call.locator(".gold-letters")).toHaveCSS(
    "animation-name",
    "none",
  );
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
  const score = stage.querySelector(".judge-score")!;
  const line = getComputedStyle(score, "::before");
  const limit = lcd.top + parseFloat(line.top) - lcd.width * 0.016;
  const errors: string[] = [];
  if (stage.dataset.cut !== "pick") {
    const drum = box(".judge-count img");
    if (drum.top + drum.height * 0.565 >= limit) errors.push("mouth");
    const tipY = drum.top + drum.height * 0.37;
    const tipX = drum.left + drum.width * 0.765;
    const edge = getComputedStyle(
      stage.querySelector(".judge-shots")!,
      "::before",
    );
    const split =
      lcd.left +
      parseFloat(edge.left) +
      (0.5 - (tipY - lcd.top) / lcd.height) * 0.16 * lcd.width;
    if (tipX >= Math.min(split, lcd.right) || tipY < lcd.top)
      errors.push("sticks");
  }
  if (stage.dataset.cut !== "count") {
    const guitar = box(".judge-pick img");
    if (guitar.top + guitar.height * 0.38 >= limit) errors.push("guitar mouth");
  }
  return errors;
}

test("実画の口元・スティック先と停止の合図を帯や点灯部から離す", async ({
  page,
}) => {
  await load(page, fromAward());
  await advance(page);
  const stage = page.locator(view);
  for (const name of ["judge-count", "judge-pick"]) {
    await expect(stage.locator("." + name + " img")).toBeVisible();
  }
  for (const [key, cut] of [
    ["", "duet"],
    ["1", "count"],
    ["3", "pick"],
    ["2", "unison"],
  ]) {
    if (key) await page.keyboard.press(key);
    await expect(stage).toHaveAttribute("data-cut", cut);
    await expect(stage.locator(".judge-badge")).toBeHidden();
    for (const width of [320, 430]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      expect(await stage.evaluate(clearFaces), cut + " " + width).toEqual([]);
    }
  }
});

const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
const stageTotal = (page: Page, n: number) =>
  expect(page.locator(".judge-value")).toHaveText(String(n));

declare global {
  interface Window {
    decodedAwardGlyphs: string[];
  }
}

async function observeAwardGlyphs(page: Page) {
  await page.addInitScript(() => {
    window.decodedAwardGlyphs = [];
    const images = HTMLImageElement.prototype;
    images.decode = new Proxy(Reflect.get(images, "decode"), {
      async apply(decode, image: HTMLImageElement, args) {
        await Reflect.apply(decode, image, args);
        const glyph = /\/award-numeral-(plus|[0-9])\.webp$/.exec(
          image.src,
        )?.[1];
        if (glyph) window.decodedAwardGlyphs.push(glyph);
      },
    });
  });
}

async function waitForAwardGlyphs(page: Page) {
  // The game chooses the text fallback at the third stop if any glyph is
  // still decoding. Reloading creates a new set of preloaded images.
  await expect
    .poll(() => page.evaluate(() => [...window.decodedAwardGlyphs].sort()))
    .toEqual([...Array.from({ length: 10 }, (_, n) => String(n)), "plus"]);
}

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
  await observeAwardGlyphs(page);
  await animated(page, blueSeven());
  await waitForAwardGlyphs(page);
  await advance(page);
  const stage = page.locator(view);
  const gain = stage.locator(".judge-add");
  const title = stage.locator(".judge-title");
  const total = stage.locator(".judge-medals");
  await expect(title).toHaveText("SKY BONUS");
  await expect(total.locator("em")).toHaveText("TOTAL");
  for (const label of [title, total.locator("em")]) {
    await expect(label).toBeVisible();
    await expect(label).toHaveCSS("color", "rgb(255, 244, 173)");
  }
  await expect(total.locator("small")).toBeHidden();
  const games = stage.locator(".award-games");
  await expect(games).toHaveText("LAST 6G");
  const digit = games.locator("b");
  await expect(digit).toHaveCSS("position", "relative");
  const labelBox = (await games.boundingBox())!;
  const digitBox = (await digit.boundingBox())!;
  expect(digitBox.x).toBeGreaterThan(labelBox.x);
  expect(digitBox.x + digitBox.width).toBeLessThan(labelBox.x + labelBox.width);
  const gloss = (node: Element) =>
    getComputedStyle(node, "::after").backgroundImage;
  const finish = await digit.evaluate(gloss);
  expect(finish).toContain("linear-gradient");
  expect(finish).toBe(
    await total.locator(".judge-value > span").evaluate(gloss),
  );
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
    await stageTotal(page, 0);
    await expect(gain).toBeHidden();
  }
  await page.keyboard.press("3");
  await noTable(page);
  await expect(stage).toHaveAttribute("data-sky-award", "intro");
  await stageTotal(page, 0);
  expect((await saved(page)).amount).toMatchObject({ value: 50, games: 1 });
  await page.clock.runFor(skyIntroMs - 1);
  await expect(gain).toHaveText("＋50");
  await stageTotal(page, 0);
  await page.clock.runFor(1);
  await expect(stage).toHaveAttribute("data-sky-award", "reveal");
  await expect(gain).toHaveText("＋50");
  expect(
    await gain.evaluate((el) => getComputedStyle(el, "::after").content),
  ).toBe("none");
  const glyphs = gain.locator(".award-numerals img");
  await expect(glyphs).toHaveCount(3);
  for (const [index, glyph] of ["plus", "5", "0"].entries()) {
    await expect(glyphs.nth(index)).toHaveAttribute(
      "src",
      new RegExp(`award-numeral-${glyph}\\.webp$`),
    );
  }
  await stageTotal(page, 0);
  await expectAwardMotion(gain, (0.8 / 3) * 2);
  await expectAwardGlyphHeight(
    gain.locator(".award-numerals img:not(.gain-plus)"),
    2,
  );
  await expectAwardFlash(stage.locator(".judge-score"));
  const layout = await gain.evaluate((el) => {
    for (const animation of el.getAnimations()) animation.finish();
    const lcd = el.closest(".lcd")!.getBoundingClientRect();
    const parts = [...el.querySelectorAll(".award-numerals img")];
    const [plus, first, last] = parts.map((part) =>
      part.getBoundingClientRect(),
    );
    const gap = first.left - plus.right;
    return {
      centered:
        Math.abs((first.left + last.right) / 2 - lcd.left - lcd.width / 2) < 1,
      joined: gap >= 0 && gap < 2,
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
  await expectAwardWidth(gain, (0.8 / 3) * 2);
  await advance(page);
  await expect(stage).toHaveAttribute("data-sky", "day");
  await expect(gain).toHaveCSS("animation-name", "sky-collect");
  const textFaces = gain.locator(":scope > [data-face]");
  await expect(textFaces).toHaveCount(2);
  for (const face of await textFaces.all()) {
    await expect(face).toHaveCSS("animation-name", "none");
    await expect(face).toHaveCSS("opacity", "0");
  }
  await page.clock.runFor(travelMs - 1);
  await stageTotal(page, 0);
  await page.clock.runFor(1);
  await collected(page, 50);
  await page.reload();
  await collected(page, 50);
});

for (const [games, roll, skies] of [
  [0, 0.01, ["sunset", "sunset"]],
  [1, 0.01, ["day", "sunset"]],
  [0, 0.4, ["sunset", "night"]],
  [0, 0.98, ["sunset", "night"]],
] as const) {
  test(`SKY BONUSの停止ごとの背景 ${games}G消化済み・抽選値${roll}`, async ({
    page,
  }) => {
    const s = blueSeven();
    expect(start(s, "chance", () => roll)).toBe(true);
    const amount = s.amount!;
    if ("games" in amount) Object.assign(amount, { games, value: games * 50 });
    await observeAwardGlyphs(page);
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
    await waitForAwardGlyphs(page);
    await page.keyboard.press("2");
    const gain = stage.locator(".judge-add");
    await expectAwardWidth(gain, 0.8);
    await expectAwardGlyphHeight(
      gain.locator(".award-numerals img:not(.gain-plus)"),
      3,
    );
    if (roll >= 0.9) {
      const plusShare = await stage
        .locator(".award-numerals img.gain-plus")
        .evaluate((el) => {
          const lcd = el.closest(".lcd")!.getBoundingClientRect();
          return parseFloat(getComputedStyle(el).width) / lcd.width;
        });
      expect(plusShare).toBeCloseTo(0.12, 2);
    }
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
    for (const key of ["2", "1"]) {
      await page.keyboard.press(key);
      await expect(stage).toHaveAttribute("data-sky", "day");
      await stageTotal(page, Math.max(total - 50, 0));
    }
    await page.keyboard.press("3");
    await stageTotal(page, total);
    const s = await saved(page);
    expect(s.amount?.value ?? s.amountResult?.value).toBe(
      Math.min(total + 50, 300),
    );
    await page.clock.runFor(40);
  }
  await noTable(page);
  const result = page.locator('#judgeView[data-step="result"] .judge-medals');
  await expect(result.locator("em")).toHaveText("TOTAL");
  await expect(result.locator("small")).toHaveText("枚");
  await expect(result.locator("small")).toBeVisible();
  for (const label of [result, result.locator("em"), result.locator("small")])
    await expect(label).toHaveCSS("animation-name", "none");
  const digits = result.locator(".judge-value");
  await expectAwardMotion(digits, 0.8);
  await expectAwardFlash(page.locator(view).locator(".judge-score"));
  expect(await saved(page)).toMatchObject({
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
  const layout = await result.evaluate((el) => {
    const lcd = el.closest(".lcd")!.getBoundingClientRect();
    const digitsBox = el.querySelector(".judge-value")!.getBoundingClientRect();
    return {
      centered:
        Math.abs(
          (digitsBox.left + digitsBox.right - lcd.left - lcd.right) / 2,
        ) < 1,
      labelsFit: [...el.querySelectorAll("em, small")].every((label) => {
        const { left, right, top, bottom } = label.getBoundingClientRect();
        return (
          left >= lcd.left &&
          right <= lcd.right &&
          top >= lcd.top &&
          bottom <= lcd.bottom
        );
      }),
    };
  });
  expect(layout).toEqual({ centered: true, labelsFit: true });
  await advance(page);
  await expect(page.locator(view)).toBeHidden();
  expect(await saved(page)).toMatchObject({
    amountResult: null,
    bonusType: "blue",
    spin: { stopped: [] },
  });
});
