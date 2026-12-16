import type { Locator, Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { skyIntroMs, travelMs } from "../src/blue-collect.ts";
import type { GameState } from "../src/engine/types.ts";
import { expect, test } from "./fixtures.ts";

const rng = () => 0.98;
const view = "#judgeView";
const scene = ".judge-shots";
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

function blueSpin() {
  const s = blueSeven();
  expect(start(s, "bell", rng)).toBe(true);
  s.spin!.nav = [2, 1, 0];
  s.amount = {
    kind: "blue",
    hits: [5, 10, 25, 50],
    step: 1,
    value: 305,
    done: true,
  };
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
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await load(page, fromAward());
  await advance(page);
  const stage = page.locator(view);
  await expect(stage).toHaveAttribute("data-cut", "duet");
  await expect(stage.locator(".judge-badge")).toBeHidden();
  await expect(stage.locator(".judge-badge")).toBeEmpty();
  const cue = stage.locator(".judge-cue");
  await expect(cue).toBeHidden();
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
    await expect(cue).toBeHidden();
    await expect(cue).toBeEmpty();
    await expect(
      page.locator("#judgeView[data-kind], .judge-art, .cut-solo"),
    ).toHaveCount(0);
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
  await expect(cue).toBeHidden();
  await expect(cue).toBeEmpty();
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
  const cue = box(".judge-cue");
  const errors: string[] = [];
  if (cue.bottom >= lcd.bottom) errors.push("cue");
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
  await page.emulateMedia({ reducedMotion: "reduce" });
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

async function positions(page: Page) {
  return page.locator(view).evaluate((node) => {
    const bounds = (sel: string) =>
      document.querySelector(sel)!.getBoundingClientRect();
    const lcd = node.getBoundingClientRect();
    const rects = [".judge-title", ".judge-medals", ".judge-add", ".judge-cue"];
    const visible = rects.map(bounds).filter((r) => r.height > 0);
    const nav = bounds("#bonusOrder");
    const ceiling = nav.height ? nav.top : lcd.bottom;
    // Check the two actual Japanese characters, not just their flex row.
    // Baseline-aligned vertical text previously lost 計 under the hit tiles.
    const label = bounds(".judge-medals em");
    const total = bounds(".judge-value");
    const first = bounds(".judge-medals em > :first-child");
    const last = bounds(".judge-medals em > :last-child");
    const gain = bounds(".judge-add");
    const readable =
      first.height > 0 &&
      last.height > 0 &&
      first.bottom <= last.top + 0.5 &&
      label.right <= total.left &&
      first.top >= total.top &&
      last.bottom <= total.bottom;
    return {
      readable,
      inside: visible.every(
        (r) =>
          r.left >= lcd.left - 1 &&
          r.right <= lcd.right + 1 &&
          r.top >= lcd.top - 1,
      ),
      above: visible.every((r) => r.bottom < ceiling),
      apart: !gain.height || bounds(".judge-medals").right < gain.left,
    };
  });
}
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
const stageTotal = (page: Page, n: number) =>
  expect(page.locator(".judge-value")).toHaveText(String(n));

async function animated(page: Page, s: GameState) {
  const epoch = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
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
  await expect(page.locator(".judge-medals[data-collecting]")).toHaveCount(0);
}

async function expectSkyScale(digits: Locator) {
  const animation = await digits.evaluate((el) => {
    const [grow, scale] = el.getAnimations();
    const timing = [grow, scale].map((track) => {
      const { delay, endTime, iterations } = track.effect!.getComputedTiming();
      return { delay, endTime, iterations };
    });
    const growTime = grow.currentTime;
    const scaleTime = scale.currentTime;
    scale.currentTime = 0;
    grow.currentTime = 0;
    const firstWidth = el.getBoundingClientRect().width;
    grow.currentTime = 25;
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    const rotation = Math.atan2(matrix.b, matrix.a);
    grow.currentTime = 500;
    const width = el.getBoundingClientRect().width;
    // Four paints per cycle at 60 Hz, with different phase offsets.
    const pulse = [0, 1 / 16, 1 / 8, 3 / 16].map((offset) => {
      const frames = [0, 1 / 4, 1 / 2, 3 / 4].map((step) => {
        scale.currentTime = 500 + (1000 / 15) * (offset + step);
        return el.getBoundingClientRect().width - width;
      });
      return [Math.max(...frames), Math.min(...frames)];
    });
    grow.currentTime = growTime;
    scale.currentTime = scaleTime;
    return { timing, firstWidth, rotation, pulse };
  });
  expect(animation.timing).toEqual([
    { delay: 0, endTime: 500, iterations: 1 },
    { delay: 500, endTime: expect.closeTo(1000), iterations: 7.5 },
  ]);
  expect(animation.firstWidth).toBeCloseTo(1, 1);
  expect(animation.rotation).toBeCloseTo(0, 2);
  for (const extremes of animation.pulse) {
    expect(extremes).toEqual([expect.closeTo(20, 0), expect.closeTo(-20, 0)]);
  }
}

test("青7の第3停止で枚数が拡大し、次のレバーでTOTALに加算する", async ({
  page,
}) => {
  await animated(page, blueSeven());
  await page.waitForLoadState("networkidle");
  await advance(page);
  const stage = page.locator(view);
  const gain = stage.locator(".judge-add");
  const remaining = stage.locator(".sky-remaining");
  await expect(remaining).toHaveText("残り 6G");
  await expect(remaining).toBeInViewport({ ratio: 1 });
  await expect(stage.locator(".judge-medals em")).toHaveText("TOTAL");
  await expect(stage.locator(".judge-medals small")).toHaveText("枚");
  await expect(stage.locator(".judge-medals small")).toBeVisible();
  await expect(stage.locator(".judge-rig")).toBeHidden();
  for (const [n, key] of ["2", "1"].entries()) {
    await page.keyboard.press(key);
    await expect(stage).toHaveAttribute("data-sky", "day");
    await expect(stage).toHaveAttribute("data-sky-flash", String(n + 1));
    await stageTotal(page, 0);
    await expect(gain).toBeHidden();
    await expect(remaining).toHaveText("残り 6G");
  }
  await page.keyboard.press("3");
  await expect(remaining).toHaveText("残り 5G");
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
  await expect(gain).toHaveCSS("animation-name", "sky-grow, sky-pulse");
  await expectSkyScale(gain);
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
  await expect
    .poll(() =>
      gain.evaluate((el) => {
        const style = getComputedStyle(el);
        return (
          parseFloat(style.getPropertyValue("--sky-pulse-size")) *
          parseFloat(style.width)
        );
      }),
    )
    .toBeCloseTo(20, 0);
  await advance(page);
  await expect(stage).toHaveAttribute("data-sky", "day");
  await expect(gain).toHaveCSS("animation-name", "sky-collect");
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
  await expect(page.locator(".judge-cue")).toBeHidden();
  const result = page.locator('#judgeView[data-step="result"] .judge-medals');
  await expect(result.locator("em")).toHaveText("TOTAL");
  await expect(result.locator("small")).toHaveText("枚");
  for (const label of [result, result.locator("em"), result.locator("small")])
    await expect(label).toHaveCSS("animation-name", "none");
  const digits = result.locator(".judge-value");
  await expect(digits).toHaveCSS("animation-name", "sky-total-grow, sky-pulse");
  await expectSkyScale(digits);
  const bounds = (await page.locator(view).boundingBox())!;
  const number = (await result.boundingBox())!;
  expect(
    Math.abs(number.x + number.width / 2 - bounds.x - bounds.width / 2),
  ).toBeLessThan(2);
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
  await advance(page);
  await expect(page.locator(view)).toBeHidden();
  expect(await saved(page)).toMatchObject({
    amountResult: null,
    bonusType: "blue",
    spin: { stopped: [] },
  });
});

test("旧保存の青7は吸収中の再読込とメニューで新合計を保ち、同じ停止の上乗せを再演しない", async ({
  page,
}) => {
  const s = blueSpin();
  await animated(page, s);
  const keys = s.spin!.nav!.map((i) => String(i + 1));
  const stage = page.locator(view);
  await expect(stage).toHaveAttribute("data-beat", "1");
  await collected(page, 305);
  await expect(stage.locator(".judge-medals em")).toHaveText("合計");
  await expect(page.locator("#bonusOrder")).toBeHidden();
  const layout = { readable: true, inside: true, above: true, apart: true };
  for (const [index, [n, total, accent]] of (
    [
      [10, 315, "light"],
      [25, 340, "bright"],
      [50, 390, "gold"],
    ] as const
  ).entries()) {
    await page.keyboard.press(keys[index]);
    const gain = stage.locator(".judge-add > span");
    await expect(gain).toHaveText("＋" + n);
    const rotation = await gain.evaluate((el) => {
      const { a, b } = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return Math.atan2(b, a);
    });
    expect(rotation).toBeCloseTo(0, 2);
    await expect(stage).toHaveAttribute("data-beat", String(index + 2));
    await expect(stage).toHaveAttribute("data-accent", accent);
    await stageTotal(page, total - n);
    await noTable(page);
    const reflection = await gain.evaluate(
      (el) => getComputedStyle(el, "::before").content,
    );
    expect(reflection).not.toMatch(/[0-9＋]/);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      expect(await positions(page)).toEqual(layout);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await page.clock.runFor(310);
    if (index === 0) {
      const firstHit = await gain.elementHandle();
      await page.keyboard.press(keys[index]);
      expect(await firstHit.evaluate((el) => el.isConnected)).toBe(true);
      await stageTotal(page, 305);
      await page.reload();
      await collected(page, total);
    } else if (index === 1) {
      await page.click("#menu");
      await page.click("#ok");
      await collected(page, total);
    }
  }
  await expect(stage).toHaveAttribute("data-step", "result");
  await expect(stage.locator(".judge-cue")).toBeHidden();
  await advance(page);
  await expect(stage).toBeHidden();
  await page.clock.runFor(800);
  await expect(stage).toBeHidden();
  await expect(stage.locator(".judge-add > span")).toHaveCount(0);
  await expect(page.locator(scene + " img")).toHaveCount(0);
  expect(await saved(page)).toMatchObject({
    amountResult: null,
    bonusType: "blue",
    spin: { stopped: [] },
  });
});

for (const mode of ["reduce"] as const) {
  test(
    "旧保存の青7は画像取得失敗と動き抑制でも合計と停止操作を維持 " + mode,
    async ({ page }) => {
      await page.emulateMedia({
        reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
      });
      const s = blueSpin();
      await page.route("**/assets/cut-solo.jpg", (route) => route.abort());
      await load(page, s);
      await expect(page.locator(".judge-rig")).toBeHidden();
      await expect(page.locator(".cut-solo")).toHaveCount(0);
      for (const [index, key] of s.spin!.nav!.entries()) {
        await page.keyboard.press(String(key + 1));
        await noTable(page);
        await stageTotal(page, [315, 340, 390][index]);
        await expect(page.locator(".judge-add > span")).toHaveText(
          "＋" + [10, 25, 50][index],
        );
        await expect(page.locator(".judge-add > span")).toHaveCSS(
          "animation-name",
          "none",
        );
        await expect(
          page.locator(".judge-medals[data-collecting]"),
        ).toHaveCount(0);
      }
      await expect(page.locator(".judge-value")).toHaveText("390");
      await expect(page.locator(".judge-add")).toHaveText("＋50");
      await expect(page.locator(".spinning")).toHaveCount(0);
    },
  );
}
