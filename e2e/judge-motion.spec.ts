import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { liveJudgeAward } from "./award-state.ts";
import { seedSave } from "./save.ts";
import { expect, test } from "./fixtures.ts";

const judgeRoll = 0.98;
const view = "#judgeView";
const advance = (page: Page) => page.click("#lowerPanel");

function fromAward() {
  const s = liveJudgeAward(judgeRoll);
  s.points = 1000;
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
