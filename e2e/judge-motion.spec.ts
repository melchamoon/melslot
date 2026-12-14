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
  const a = s.amount!;
  a.hits = [5, 10, 25, 50];
  a.value = 305;
  a.done = true;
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
    "judge-call-slam, judge-call-shake",
  );
  // The call shakes for about a second after landing, then holds still.
  await expect(call.locator(".gold-letters")).toHaveCSS(
    "animation-iteration-count",
    "1, 3",
  );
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
const travel = 440;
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

async function flight(page: Page) {
  const path = await page.locator(".judge-add > span").evaluate((el) => {
    const motion = el
      .getAnimations()
      .find(
        (a) => a instanceof CSSAnimation && a.animationName === "blue-collect",
      );
    if (!motion) throw Error("上乗せの数字に移動がありません");
    const dst = document.querySelector(".judge-value")!.getBoundingClientRect();
    function frame(ms: number) {
      motion!.currentTime = ms;
      const r = el.getBoundingClientRect();
      return {
        opacity: Number(getComputedStyle(el).opacity),
        distance: Math.hypot(
          r.left + r.width / 2 - dst.left - dst.width / 2,
          r.top + r.height / 2 - dst.top - dst.height / 2,
        ),
        width: r.width,
      };
    }
    return {
      duration: motion.effect!.getTiming().duration,
      hold: frame(180),
      approach: frame(400),
    };
  });
  expect(path.duration).toBe(travel);
  expect(path.hold.opacity).toBeGreaterThan(0.9);
  expect(path.hold.width).toBeGreaterThan(0);
  expect(path.approach.distance).toBeLessThan(path.hold.distance * 0.5);
  expect(path.approach.width).toBeLessThan(path.hold.width);
}

async function collected(page: Page, value: number) {
  await stageTotal(page, value);
  await expect(page.locator(".judge-add")).toBeHidden();
  await expect(page.locator(".judge-add")).toBeEmpty();
  await expect(page.locator(".judge-medals[data-collecting]")).toHaveCount(0);
}

test("青7のレバーと全停止で、上乗せが飛び込んだ瞬間に合計が更新される", async ({
  page,
}) => {
  await animated(page, blueSeven());
  for (const [n, key] of ["", "2", "1", "3"].entries()) {
    if (key) await page.keyboard.press(key);
    else await advance(page);
    const before = 50 * n;
    const after = before + 50;
    await noTable(page);
    await expect(page.locator(".judge-medals[data-collecting]")).toBeVisible();
    await expect(page.locator(".judge-add > span")).toHaveText("＋50");
    await stageTotal(page, before);
    expect((await saved(page)).amount).toMatchObject({
      value: after,
      step: n + 1,
    });
    await flight(page);
    await page.clock.runFor(travel - 1);
    await stageTotal(page, before);
    await page.clock.runFor(1);
    await collected(page, after);
    await expect(page.locator(".judge-value > span")).toHaveCSS(
      "animation-name",
      "blue-credit",
    );
  }
  await page.clock.runFor(900);
  await collected(page, 200);
});

test("青7は連打で演出待ちを作らず、300枚通過と次の終了Gを二重加算しない", async ({
  page,
}) => {
  await animated(page, blueSeven());
  for (let game = 0; game < 3; game++) {
    await advance(page);
    for (const [n, key] of ["", "2", "1", "3"].entries()) {
      if (key) await page.keyboard.press(key);
      const amount = game * 200 + n * 50;
      await stageTotal(page, amount);
      await expect(page.locator(".judge-add > span")).toHaveText("＋50");
      const s = await saved(page);
      expect(s.amount?.value ?? s.amountResult?.value).toBe(amount + 50);
      await page.clock.runFor(40);
    }
    await expect(page.locator(view)).toHaveAttribute(
      "data-step",
      game === 2 ? "result" : "amount",
    );
  }
  await noTable(page);
  await expect(page.locator(".judge-cue")).toBeHidden();
  await page.clock.runFor(travel - 41);
  await stageTotal(page, 550);
  await page.clock.runFor(1);
  await collected(page, 600);
  await expect(page.locator(".judge-cue")).toBeVisible();
  await expect(page.locator(".judge-cue")).toHaveText("枚数決定！");
  expect(await saved(page)).toMatchObject({
    amount: null,
    amountResult: { value: 600, last: 50 },
    left: 600,
    bonusProgress: { games: 3 },
  });
  await page.reload();
  await collected(page, 600);
  await advance(page);
  await expect(page.locator(view)).toBeHidden();
  await page.clock.runFor(1000);
  expect(await saved(page)).toMatchObject({
    amountResult: null,
    bonusType: "blue",
    spin: { stopped: [] },
  });
});

test("青7は吸収中の再読込とメニューで新合計を保ち、同じ停止の上乗せを再演しない", async ({
  page,
}) => {
  const s = blueSpin();
  await animated(page, s);
  const keys = s.spin!.nav!.map((i) => String(i + 1));
  const stage = page.locator(view);
  await expect(stage).toHaveAttribute("data-beat", "1");
  await collected(page, 305);
  await expect(stage.locator(".judge-medals em")).toHaveText("合計");
  await expect(page.locator("#bonusOrder")).toBeVisible();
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
