import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { finishReveal } from "./award-controls.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { entryTitle } from "./reveal-times.ts";

const house = "#backdrop > .st-concert-house";
const start = "#encoreStart .concert-overture";
const lever = (page: Page) => page.keyboard.press("Space");

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});
async function load(page: Page, state: Partial<GameState>) {
  const s: GameState = {
    ...initial(),
    mode: "rush",
    phase: "main",
    games: 80,
    at: 1,
    left: 50,
    points: 125,
    track: "drum",
    ...state,
  };
  await page.evaluate((data) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s: data, levels: {}, sound: false }),
    );
  }, s);
  await page.reload();
  await expect(page.locator("#backdrop img:last-child")).toBeVisible();
}

async function frontRow(
  page: Page,
  phase: "intro" | "main" | "st",
  upper: boolean,
) {
  const row = page.locator(house + " .concert-row");
  await expect(row.locator(":scope > g")).toHaveCount(10);
  await expect(row.locator(":scope > path")).toHaveCount(1);
  await expect(row.locator(".concert-arm:visible")).toHaveCount(
    phase === "intro" ? 5 : 10,
  );
  await expect(row).toHaveCSS(
    "opacity",
    { intro: "0.63", main: "0.86", st: "0.93" }[phase],
  );
  const arms = await row.locator(".concert-arm").evaluateAll((nodes) =>
    nodes.map((node) => {
      const css = getComputedStyle(node);
      return {
        mirror: node.firstElementChild!.getAttribute("transform"),
        visible: getComputedStyle(node.parentElement!).display !== "none",
        color: css.color,
        animation: css.animationName,
        direction: css.animationDirection,
        beats:
          (Number.parseFloat(css.animationDuration) * 1000) /
          Number.parseFloat(css.getPropertyValue("--beat")),
      };
    }),
  );
  const colors = upper
    ? ["rgb(255, 242, 163)", "rgb(255, 160, 72)"]
    : {
        intro: ["rgb(128, 255, 222)", "rgb(255, 180, 120)"],
        main: ["rgb(102, 217, 255)", "rgb(255, 89, 127)"],
        st: ["rgb(140, 202, 255)", "rgb(255, 145, 239)"],
      }[phase];
  for (const [i, arm] of arms.entries()) {
    expect(arm.mirror).toBe(`scale(${i % 2 ? -1 : 1} 1)`);
    expect(arm.visible).toBe(phase !== "intro" || i % 2 === 0);
    expect(arm.color).toBe(colors[i % 2]);
    expect(arm.animation).toBe("concert-wave");
    expect(arm.direction).toBe("normal");
    expect(arm.beats).toBeCloseTo(phase === "intro" ? 6 : 4, 4);
  }
}

// Seek the actual compositor camera and lamp to both ends of their paths.
// A detached lamp plane would visibly slide off the painted instrument.
async function plate(page: Page, shot: string, pair: boolean) {
  const active = page.locator(house);
  await expect(active).toHaveAttribute("data-shot", shot);
  const result = await active.evaluate((room) => {
    const image = room.previousElementSibling!.lastElementChild!;
    const plane = room.querySelector(".concert-plane")!;
    const rig = room.querySelector(".concert-rig")!;
    const lamps = rig.querySelectorAll(".concert-lamp");
    const mask = getComputedStyle(rig).maskImage;
    const overlay = ["#count", "#points b", "#stage", "#skills"];
    const camera = (el: Element) =>
      el.getAnimations().find((a) => {
        const effect = a.effect;
        return (
          effect instanceof KeyframeEffect &&
          effect.getKeyframes().some((key) => key.transform)
        );
      })!;
    const picture = camera(image);
    const track = camera(plane);
    const arm = room.querySelector(".concert-arm")!;
    const armMotion = camera(arm);
    const frames = [0, 0.24, 0.86].map((time) => {
      for (const a of [picture, track, armMotion]) {
        a.pause();
        a.currentTime = Number(a.effect!.getTiming().duration) * time;
      }
      const bounds = (el: Element) => {
        const b = el.getBoundingClientRect();
        return [b.x, b.y, b.width, b.height];
      };
      return {
        picture: bounds(image),
        stage: bounds(plane),
        arm: getComputedStyle(arm).transform,
        hud: overlay.map((selector) =>
          bounds(document.querySelector(selector)!),
        ),
      };
    });
    return {
      frames,
      light: getComputedStyle(lamps[0], "::after").animationName,
      masks: mask.match(/radial-gradient/g)?.length,
      beams: lamps.length,
      paths: rig.querySelectorAll("path").length,
    };
  });
  expect(result.masks).toBe(pair ? 2 : 1);
  expect(result.paths).toBe(pair ? 2 : 1);
  expect(result.beams).toBe(2);
  expect(result.light).toBe("concert-beam");
  const { frames } = result;
  expect(new Set(frames.map((f) => f.arm)).size).toBe(3);
  expect(frames[0].picture).not.toEqual(frames[2].picture);
  for (const frame of frames) {
    expect(frame.stage).toEqual(frame.picture);
    expect(frame.hud).toEqual(frames[0].hud);
  }
}

for (const [phase, left, track, sequence] of [
  ["intro", 20, "drum", ["stage-red", "rush-drum", "rush-band"]],
  ["main", 50, "guitar", ["stage-blue", "rush-guitar", "rush-band"]],
  ["st", 10, "drum", ["drum", "guitar", "duet"]],
] as const) {
  test(
    phase + "の開演と各カメラの照明・前列の手振り。顔と操作表示を残す",
    async ({ page }) => {
      await load(page, { phase, left, track, upper: phase === "main" });
      const room = page.locator(house);
      await expect(room).toHaveAttribute("data-set", phase);
      await expect(room).toHaveCSS("pointer-events", "none");
      await expect(room).toHaveAttribute("aria-hidden", "true");
      await frontRow(page, phase, phase === "main");
      const row = await room.locator(".concert-row").elementHandle();
      await lever(page);
      // The reels wait for the opener.
      await expect(page.locator(".spinning")).toHaveCount(0);
      const opener = page.locator(start);
      await expect(opener).toHaveCount(1);
      expect(await page.locator("#encoreStart").textContent()).toBe(
        phase === "st"
          ? "アンコール開演！"
          : phase === "main"
            ? "超ライブRUSH！"
            : "ライブRUSH！",
      );
      await expect(opener).toHaveCSS("pointer-events", "none");
      await expect(opener).toHaveCSS("mask-image", /linear-gradient/);
      if (phase === "st") {
        await expect(opener.locator(".concert-foil i")).toHaveCount(16);
        await expect(room.locator(".concert-foil i")).toHaveCount(16);
      } else {
        await expect(opener).toHaveCSS("mask-image", /radial-gradient/);
        await expect(opener.locator("path")).toHaveCount(4);
        expect(
          await opener.evaluate(
            (el) => getComputedStyle(el, "::after").animationName,
          ),
        ).toBe(phase === "intro" ? "st-rim" : "st-opening-cross");
      }
      await page.keyboard.press("1");
      await expect(page.locator(".spinning")).toHaveCount(0);
      const title = phase === "st" ? entryTitle.short : entryTitle.long;
      await page.clock.fastForward(title);
      await expect(opener).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await page.keyboard.press("1");
      await expect(page.locator(".spinning")).toHaveCount(2);
      await expect(page.locator("#points b")).toHaveText("25/100");
      for (const [i, shot] of sequence.entries()) {
        if (i)
          await page.clock.fastForward(
            (phase === "st" ? 3400 : 4000) - (i === 1 ? title : 0),
          );
        await plate(page, shot, i === 2);
        expect(await row.evaluate((el) => el.isConnected)).toBe(true);
      }
    },
  );
}

for (const [upper, track] of [
  [false, "drum"],
  [true, "guitar"],
] as const) {
  test(`${upper ? "上位" : "通常"}のアンコールは開演中だけ字幕を隠して見出しを中央に出す`, async ({
    page,
  }) => {
    await load(page, { phase: "st", left: 10, track, upper });
    await frontRow(page, "st", upper);
    await forceNext(page, "replay");
    await lever(page);

    const title = page.locator("#encoreStart > strong");
    const lyric = page.locator(".lcd > .lyric");
    await expect(title).toHaveText("アンコール開演！");
    await expect(title).toHaveCSS("left", "0px");
    await expect(title).toHaveCSS("right", "0px");
    const words = await lyric.textContent();
    expect(words).toBeTruthy();
    await expect(lyric).toBeHidden();
    await expect(page.locator(".spinning")).toHaveCount(0);

    await page.clock.fastForward(entryTitle.short);
    await expect(title).toHaveCount(0);
    await expect(lyric).toBeVisible();
    await expect(lyric).toHaveText(words!);
    await expect(page.locator(".spinning")).toHaveCount(3);
  });
}

test("客席は連続停止とBETで戻らず、メニューでは照明と一緒に休止", async ({
  page,
}) => {
  await load(page, { left: 27 });
  await frontRow(page, "main", false);
  const arm = page.locator(house + " .concert-arm").first();
  const motion = await arm.evaluateHandle((el) => el.getAnimations()[0]);
  for (const key of ["b", "Space", "3", "2", "1", "b"])
    await page.keyboard.press(key);
  await expect(page.locator("#games")).toHaveText("81");
  await page.click("#menu");
  await expect(arm).toHaveCSS("animation-play-state", "paused");
  const live = () =>
    page
      .locator(house)
      .evaluate(
        (el) =>
          el
            .getAnimations({ subtree: true })
            .filter((a) => a.playState === "running").length,
      );
  expect(await live()).toBe(0);
  await page.clock.fastForward(6200);
  await page.click("#ok");
  await expect(arm).toHaveCSS("animation-play-state", "running");
  expect(
    await arm.evaluate((el, a) => el.getAnimations()[0] === a, motion),
  ).toBe(true);
  await expect(page.locator(house)).toHaveAttribute("data-shot", "stage-red");
});

test("デバッグ予約から上位STに入り、再読み込みでも同じ最前列を表示する", async ({
  page,
}) => {
  await forceDetails(page, "top", { phase: "st", left: "6", track: "guitar" });
  await lever(page);
  for (const key of "123") await page.keyboard.press(key);
  await lever(page);
  await frontRow(page, "st", true);
  await page.reload();
  await frontRow(page, "st", true);
});

test("ストーリーと導光板には照明を重ねない", async ({ page }) => {
  await load(page, {
    phase: "st",
    left: 4,
    hold: {
      total: 2,
      left: 2,
      story: "count",
      peak: 1,
      move: 1,
      part: -1,
    },
  });
  await lever(page);
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(page.locator(house)).toBeHidden();
  await finishReveal(page, "paused");
  await expect(page.locator("#stStory")).toBeVisible();
  await expect(page.locator(house)).toBeHidden();
});
