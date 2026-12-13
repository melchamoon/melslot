import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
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

function blueSpin() {
  const s = fromAward();
  expect(start(s, "miss", rng)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  expect(decideJudge(s, rng, "blue")).toBe(true);
  expect(start(s, "bell", rng)).toBe(true);
  const a = s.amount!;
  a.hits = [5, 10, 25, 50];
  a.value = 305;
  a.done = true;
  return s;
}

async function load(page: Page, s: GameState) {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript((seed) => {
    if (!localStorage.getItem("melslot.v1"))
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s: seed, sound: false }),
      );
    Math.random = () => 0.98;
  }, s);
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

test("右からの一音でギターへ寄り、切り返しと合奏の間に7の種類を示さない", async ({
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
  for (const [key, cut, lamp, badge] of [
    ["3", "pick", "right", "ONE"],
    ["1", "count", "left", "TWO"],
    ["2", "unison", "center", "THREE!"],
  ]) {
    await page.keyboard.press(key);
    await expect(stage).toHaveAttribute("data-cut", cut);
    await expect(stage).toHaveAttribute("data-lamp", lamp);
    await expect(stage.locator(".judge-badge")).toBeVisible();
    await expect(stage.locator(".judge-badge")).toHaveText(badge);
    await expect(cue).toBeHidden();
    await expect(cue).toBeEmpty();
    await expect(
      page.locator("#judgeView[data-kind], .judge-art, .cut-solo"),
    ).toHaveCount(0);
  }
  await expect(stage).toHaveAttribute("data-step", "ready");
  await page.reload();
  await expect(stage).toHaveAttribute("data-cut", "unison");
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
  const points = document.querySelector("#points b")!.getBoundingClientRect();
  const errors: string[] = [];
  if (
    cue.bottom >= lcd.bottom ||
    (cue.bottom > points.top && cue.right > points.left)
  )
    errors.push("cue");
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
    if (guitar.top + guitar.height * 0.23 <= box(".judge-hits").bottom)
      errors.push("eyes");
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
    await expect(stage.locator(".judge-badge")).toBeVisible({ visible: !!key });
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
    const rects = [
      ".judge-title",
      ".judge-medals",
      ".judge-add",
      ".judge-hits",
      ".judge-cue",
    ];
    const visible = rects.map(bounds).filter((r) => r.height > 0);
    const nav = bounds("#bonusOrder");
    const ceiling = nav.height ? nav.top : bounds("#points b").top;
    // Check the two actual Japanese characters, not just their flex row.
    // Baseline-aligned vertical text previously lost 計 under the hit tiles.
    const label = bounds(".judge-medals em");
    const total = bounds(".judge-value");
    const first = bounds(".judge-medals em > :first-child");
    const last = bounds(".judge-medals em > :last-child");
    const hits = bounds(".judge-hits");
    const readable =
      first.height > 0 &&
      last.height > 0 &&
      first.bottom <= last.top + 0.5 &&
      label.right <= total.left &&
      first.top >= total.top &&
      last.bottom <= total.bottom &&
      (!hits.height || last.bottom < hits.top);
    return {
      readable,
      inside: visible.every(
        (r) =>
          r.left >= lcd.left - 1 &&
          r.right <= lcd.right + 1 &&
          r.top >= lcd.top - 1,
      ),
      above: visible.every((r) => r.bottom < ceiling),
      apart: bounds(".judge-medals").right < bounds(".judge-add").left,
    };
  });
}
const collect = (page: Page) =>
  page
    .locator(".judge-add > span")
    .evaluate((el) => getComputedStyle(el, "::before").animationName);

test("ナビとポイントの上に4回の実加算。連打と復元で加算が再演されない", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const s = blueSpin();
  await load(page, s);
  const keys = s.spin!.nav!.map((i) => String(i + 1));
  const stage = page.locator(view);
  await expect(stage).toHaveAttribute("data-beat", "1");
  await expect(stage.locator(".judge-add")).toHaveText("＋5");
  await expect(stage.locator(".judge-medals em")).toHaveText("合計");
  expect(await collect(page)).toBe("none");
  await expect(page.locator("#bonusOrder")).toBeVisible();
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    expect(await positions(page)).toEqual({
      readable: true,
      inside: true,
      above: true,
      apart: true,
    });
  }
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [index, [n, total, accent]] of [
    ["10", "315", "light"],
    ["25", "340", "bright"],
    ["50", "390", "gold"],
  ].entries()) {
    await page.keyboard.press(keys[index]);
    const gain = stage.locator(".judge-add > span");
    await expect(gain).toHaveText("＋" + n);
    await expect(stage).toHaveAttribute("data-beat", String(index + 2));
    await expect(stage).toHaveAttribute("data-accent", accent);
    await expect(stage.locator(".judge-value")).toHaveText(total);
    expect(await collect(page)).toBe("blue-collect");
    const reflection = await gain.evaluate(
      (el) => getComputedStyle(el, "::before").content,
    );
    expect(reflection).not.toMatch(/[0-9＋]/);
    expect(await positions(page)).toEqual({
      readable: true,
      inside: true,
      above: true,
      apart: true,
    });
    if (index === 0) {
      const firstHit = await gain.elementHandle();
      await page.keyboard.press(keys[index]);
      expect(await firstHit.evaluate((el) => el.isConnected)).toBe(true);
      await page.reload();
      expect(await collect(page)).toBe("none");
    }
  }
  await expect(stage).toHaveAttribute("data-step", "result");
  await expect(stage.locator(".judge-cue")).toHaveText("枚数決定！");
  await advance(page);
  await expect(stage).toBeHidden();
  await expect(page.locator(scene + " img")).toHaveCount(0);
});

for (const mode of ["off", "major", "reduce"] as const) {
  test(
    "青7は画像取得失敗と動き抑制でも合計と停止操作を維持 " + mode,
    async ({ page }) => {
      await page.emulateMedia({
        reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
      });
      const s = blueSpin();
      if (mode !== "reduce") s.moviesMode = mode;
      await page.route("**/assets/cut-solo.jpg", (route) => route.abort());
      await load(page, s);
      await expect(page.locator(".judge-rig")).toBeVisible();
      await expect(page.locator(".cut-solo")).toHaveCount(0);
      for (const key of s.spin!.nav!) {
        await page.keyboard.press(String(key + 1));
        expect(await collect(page)).toBe("none");
      }
      await expect(page.locator(".judge-value")).toHaveText("390");
      await expect(page.locator(".judge-add")).toHaveText("＋50");
      await expect(page.locator(".spinning")).toHaveCount(0);
    },
  );
}
