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
  play(s, "miss"); // The confirmation game does not light the first lamp.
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
  await expect(page.locator("#drive")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function stopAll(page: Page) {
  for (const digit of "132") await page.keyboard.press(digit);
}
async function fits(page: Page) {
  const issues = await page.locator(".lcd").evaluate(async (lcd) => {
    await document.fonts.ready;
    for (const node of lcd.querySelectorAll("#driveScore,#drive")) {
      for (const a of node.getAnimations({ subtree: true })) {
        if (a.effect?.getTiming().iterations !== Infinity) a.finish();
      }
    }
    const screen = lcd.getBoundingClientRect();
    const box = (id: string) => lcd.querySelector<HTMLElement>(id)!;
    const out: string[] = [];
    const plate = box("#drive");
    const head = plate.getBoundingClientRect();
    if (plate.scrollWidth > plate.clientWidth + 1) out.push("total overflows");
    const number = box(".drive-figure").getBoundingClientRect();
    if (number.right > box(".drive-unit").getBoundingClientRect().left)
      out.push("number overlaps unit");
    const remaining = box("#count");
    if (remaining.scrollWidth > remaining.clientWidth + 1)
      out.push("remaining overflows");
    for (const label of lcd.querySelectorAll(
      ".drive-unit,.drive-tag,.drive-closing",
    )) {
      const style = getComputedStyle(label);
      if (
        style.filter !== "none" ||
        style.textShadow !== "none" ||
        parseFloat(style.fontSize) < 12 ||
        parseFloat(style.webkitTextStrokeWidth) > 0
      )
        out.push(label.className + " unclear");
    }
    if (box("#stage").getBoundingClientRect().right > head.left + 1)
      out.push("stage");
    if (
      remaining.getClientRects().length &&
      remaining.getBoundingClientRect().left < head.right - 1
    )
      out.push("count");
    for (const item of lcd.querySelectorAll(
      ".drive-tag,.drive-figure,.drive-closing,.drive-unit,.drive-plus",
    )) {
      const r = item.getBoundingClientRect();
      if (
        r.left < screen.left ||
        r.right > screen.right ||
        r.top < head.bottom ||
        r.bottom > screen.bottom
      )
        out.push(item.className);
    }
    return out;
  });
  expect(issues).toEqual([]);
}

test("DUAL DRIVE は2Dのまま左右でカメラを振り、第3停止の実額だけを桁別に強くする", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const stage = page.locator("#driveStage");
  const score = page.locator("#driveScore");
  let span = 0;
  for (const [roll, amount, tier] of [
    [0, 50, "beat"],
    [0.4, 100, "accent"],
    [0.89, 300, "red"],
    [0.97, 500, "gold"],
    [0.999, 1000, "crown"],
  ] as const) {
    await load(page, draw(roll));
    await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
    await expect(stage.locator(".drive-duet[data-ready]")).toBeVisible();
    await expect(page.locator(".lcd")).not.toHaveCSS(
      "background-image",
      /stage-duo/,
    );
    await expect(page.locator("#backdrop video")).toHaveCount(0);
    await expect(stage).toHaveAttribute("data-charge", "0");
    await page.keyboard.press("3");
    await expect(stage).toHaveAttribute("data-charge", "1");
    await expect(stage).toHaveAttribute("data-lane", "2");
    await expect(stage).toHaveAttribute("data-strike", "1");
    await page.keyboard.press("1");
    await expect(stage).toHaveAttribute("data-charge", "2");
    await expect(stage).toHaveAttribute("data-lane", "0");
    await expect(stage).toHaveAttribute("data-strike", "2");
    await expect(stage).not.toHaveAttribute("data-flare", "");
    await expect(score).toHaveCount(0);
    await expect(page.locator("#driveTotal")).toHaveText("50 枚");
    await page.keyboard.press("2");
    await expect(score).toHaveAttribute("data-arrival", "");
    await expect(score).toHaveAttribute("data-tier", tier);
    await expect(score.locator(".drive-figure")).toHaveText(String(amount));
    await expect(score.locator(".drive-tag")).toHaveCount(0);
    await expect(page.locator("#segments .clear")).toHaveCount(2);
    if (amount >= 300) {
      await expect(stage).toHaveAttribute("data-flare", "");
      await expect(stage.locator(".drive-flare[data-ready]")).toBeVisible();
    }
    const timing = await score
      .locator(".drive-figure span")
      .evaluateAll((all) =>
        all.map((el) => {
          const style = getComputedStyle(el);
          return {
            name: style.animationName,
            delay: parseFloat(style.animationDelay),
            span: parseFloat(style.animationDuration),
          };
        }),
      );
    expect(timing).toHaveLength(String(amount).length);
    expect(timing[0].span).toBeGreaterThan(span);
    span = timing[0].span;
    for (const [i, digit] of timing.entries()) {
      expect(digit.name).toBe("drive-chord");
      if (i) expect(digit.delay).toBeGreaterThan(timing[i - 1].delay);
    }
    await fits(page);
  }
});

test("延長中の同じランプと金の4桁を維持。復帰・メニューで再演せず、次のナビを覆わない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await load(page, draw(0.999, "strong"));
  const score = page.locator("#driveScore");
  const lights = page.locator("#segments .clear");
  await expect(lights).toHaveCount(1);
  await stopAll(page);
  await expect(score.locator(".drive-tag")).toHaveText("延長！");
  await expect(score.locator(".drive-figure")).toHaveText("1000");
  await expect(page.locator("#driveTotal")).toHaveText("1,050 枚");
  await expect(page.locator("#drive")).toHaveAttribute("data-hit", "hold");
  await expect(lights).toHaveCount(1);
  await fits(page);
  await page.click("#menu");
  await page.click("#ok");
  await expect(score).not.toHaveAttribute("data-arrival", "");
  await page.reload();
  await expect(score.locator(".drive-figure")).toHaveText("1000");
  await expect(score).not.toHaveAttribute("data-arrival", "");
  await forceNext(page, "bell");
  await page.keyboard.press("Space");
  await expect(score).toHaveCount(0);
  await expect(page.locator("#bonusOrder")).toBeHidden();
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
  await expect(page.locator("#driveStage")).not.toHaveAttribute(
    "data-flare",
    "",
  );
});

test("7灯目の加算と合計を分け、次レバーでDUAL BONUSへ。目標額と上乗せは実払出と区別する", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await load(page, draw(0.999, "miss", 6));
  await stopAll(page);
  const score = page.locator("#driveScore");
  await expect(page.locator("#segments .clear")).toHaveCount(7);
  await expect(score.locator("img")).toHaveCount(0);
  await page.keyboard.press("b");
  await expect(score.locator(".drive-closing")).toHaveText("＋1000枚");
  await expect(score.locator(".drive-tag")).toHaveText("合計");
  await expect(score.locator(".drive-figure")).toHaveText("1,300");
  await expect(score.locator(".drive-closing img").first()).toHaveAttribute(
    "src",
    /drive-prism-plus\.webp$/,
  );
  await expect(page.locator("#pay")).toHaveText("0");
  await fits(page);
  await page.reload();
  await expect(score.locator(".drive-figure")).toHaveText("1,300");
  await expect(score.locator(".drive-figure img")).toHaveCount(4);
  await expect(score).not.toHaveAttribute("data-arrival", "");
  await expect(page.locator("#driveStage")).not.toHaveAttribute(
    "data-motion",
    "",
  );
  await forceNext(page, "strong");
  await page.keyboard.press("Space");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await expect(page.locator("#drive small")).toHaveText("目標");
  await expect(page.locator('.scene-cut[data-cut="return"]')).toBeHidden();
  await expect(score).toHaveCount(0);
  await expect(page.locator("#driveStage")).toHaveCount(0);
  await stopAll(page);
  await expect(score.locator(".drive-tag")).toHaveText("上乗せ");
  await expect(score.locator(".drive-figure")).toHaveText(/^(100|300)$/);
  await expect(page.locator("#driveTotal")).toHaveText(/1,[46]00 枚/);
  await fits(page);
});

test("5桁の合計と残り枚数も、7灯と右端の間に収まる", async ({ page }) => {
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
  const figure = page.locator(".drive-figure");
  await expect(figure).toHaveText("10,300");
  const glyphs = figure.locator("img");
  await expect(glyphs).toHaveCount(5);
  expect(
    await glyphs.evaluateAll((images: HTMLImageElement[]) =>
      images.map((image) => image.src.split("/").at(-1)),
    ),
  ).toEqual(Array.from("10300", (digit) => `drive-prism-${digit}.webp`));
  await fits(page);
  await forceNext(page, "strong");
  await page.keyboard.press("Space");
  await stopAll(page);
  await expect(page.locator("#driveTotal")).toHaveText(/^10,[46]00 枚$/);
  await expect(page.locator("#count")).toHaveText(/残り\s*10[35]99\s*枚/);
  await fits(page);
});

test("リザルトの虹色素材が欠けても合計と最後の加算を文字で表示する", async ({
  page,
}) => {
  await page.route("**/assets/drive-prism-3.webp", (route) => route.abort());
  await page.goto("/");
  await load(page, draw(0.999, "miss", 6));
  await stopAll(page);
  await page.keyboard.press("b");
  const score = page.locator("#driveScore");
  await expect(score.locator(".drive-figure")).toHaveText("1,300");
  await expect(score.locator(".drive-closing")).toHaveText("＋1000枚");
  await expect(score.locator("img")).toHaveCount(0);
  await expect(score.locator(".drive-figure span").first()).not.toHaveCSS(
    "font-size",
    "0px",
  );
});

test("動きを減らす設定、絵の取得失敗でも同じ加算額を読み取れる", async ({
  page,
}) => {
  await page.route("**/assets/drive-*.jpg", (r) => r.abort());
  await page.goto("/");
  await page.emulateMedia({
    reducedMotion: "reduce",
  });
  const s = draw(0.89);
  await load(page, s);
  await stopAll(page);
  await expect(page.locator("#driveStage")).not.toHaveAttribute(
    "data-motion",
    "",
  );
  await expect(page.locator("#driveScore")).not.toHaveAttribute(
    "data-arrival",
    "",
  );
  await expect(page.locator(".drive-figure")).toHaveText("300");
  await expect(page.locator(".drive-figure span").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.locator(".lcd")).not.toHaveCSS(
    "background-image",
    /stage-duo/,
  );
  await expect(page.locator("#driveTotal")).toHaveText("350 枚");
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

test("DUAL DRIVEの7灯目からDUAL BONUSに入り、停止・次ゲーム・途中復帰でも共演映像が動く", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await load(page, draw(0, "miss", 6));
  await stopAll(page);
  await expect(page.locator("#segments .clear")).toHaveCount(7);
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
