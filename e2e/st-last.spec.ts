import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { finishReveal } from "./award-controls.ts";
import { expect, test } from "./fixtures.ts";

const lights = ".st-concert-house .concert-plane > #stEnding";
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

async function load(page: Page, values: Partial<GameState>) {
  const s: GameState = {
    ...initial(),
    mode: "rush",
    phase: "st",
    games: 80,
    at: 1,
    left: 4,
    points: 125,
    track: "drum",
    moviesMode: "all",
    ...values,
  };
  await page.evaluate((data) => {
    localStorage.setItem(
      "melslot.v1",
      JSON.stringify({ s: data, levels: {}, sound: false }),
    );
  }, s);
  await page.reload();
  await expect(page.locator("#backdrop img:last-child")).toBeVisible();
  // DOM timers govern camera changes. Keep the short CSS reflections
  // inspectable independently of compositor or runner speed.
  await page.addStyleTag({
    content:
      "#stEnding path,#stEnding::after { animation-play-state: paused !important }",
  });
}
async function stopAll(page: Page) {
  for (const key of "321") await page.keyboard.press(key);
}

async function plate(page: Page) {
  return page.locator(lights).evaluate((el) => {
    const room = el.closest(".st-concert-house")!;
    for (const a of room.previousElementSibling!.getAnimations({
      subtree: true,
    })) {
      if (a instanceof CSSAnimation && a.animationName === "st-arrive")
        a.finish();
    }
    for (const a of room.getAnimations({ subtree: true })) {
      if (
        "transitionProperty" in a ||
        (a instanceof CSSAnimation && a.animationName === "concert-expose")
      )
        a.finish();
      else if (a instanceof CSSAnimation && a.animationName.startsWith("st-")) {
        a.pause();
        a.currentTime = 235;
      }
    }
    const stroke = el.querySelector("path");
    const spots = Array.from(
      el.querySelectorAll("i"),
      (node) => getComputedStyle(node).transform,
    );
    return {
      sameMask:
        getComputedStyle(el).maskImage ===
        getComputedStyle(room.querySelector(".concert-rig")!).maskImage,
      crowd: Number(
        getComputedStyle(room.querySelector(".concert-row")!).opacity,
      ),
      spots,
      stroke: stroke ? getComputedStyle(stroke).animationName : "",
      shine: stroke ? Number(getComputedStyle(stroke).opacity) : 0,
    };
  });
}

for (const [phase, track] of [
  ["intro", "drum"],
  ["main", "guitar"],
  ["st", "guitar"],
] as const) {
  test(
    phase + " 残り3回の照明と停止。区間の終わりと次の曲の入りを描き分ける",
    async ({ page }, info) => {
      await load(page, { phase, track });
      const light = page.locator(lights);
      await lever(page);
      await expect(light).toHaveCount(0);
      await stopAll(page);
      await expect(light).toHaveCount(0);
      const audience: number[] = [];
      for (const stage of ["hush", "gather", "last"]) {
        await lever(page);
        await expect(page.locator(".spinning")).toHaveCount(3);
        await expect(light).toHaveAttribute(
          "data-style",
          phase === "main" ? "pass" : "close",
        );
        await expect(light).toHaveAttribute("data-stage", stage);
        await expect(light).toHaveAttribute("data-beat", "lift");
        await expect(light).toHaveAttribute("aria-hidden", "true");
        await expect(light).toHaveCSS("pointer-events", "none");
        await expect(light).toHaveText("");
        const opening = await plate(page);
        audience.push(opening.crowd);
        expect(opening.sameMask).toBe(true);
        expect(opening.spots).toHaveLength(2);
        await page.keyboard.press("2");
        await expect(page.locator(".spinning")).toHaveCount(2);
        const up = await plate(page);
        await page.keyboard.press("3");
        await expect(page.locator(".spinning")).toHaveCount(1);
        const down = await plate(page);
        expect(down.spots).not.toEqual(opening.spots);
        await expect(page.locator("#points b")).toHaveText("125/1000 pt");
        await expect(page.locator(".lcd")).not.toHaveAttribute(
          "data-st-level",
          /.+/,
        );
        if (stage === "last" && phase !== "main") {
          expect(up.stroke).toBe("st-pick-send");
          expect(down.stroke).toBe("st-pick-return");
          expect(down.shine).toBeGreaterThan(0.7);
        } else {
          expect(up.shine + down.shine).toBe(0);
        }
        if (phase === "st" || stage === "last")
          await page.locator(".lcd").screenshot({
            path: info.outputPath(phase + "-" + stage + ".png"),
          });
        await page.keyboard.press("1");
        if (stage !== "last")
          await expect(light).toHaveAttribute("data-beat", "rest");
      }
      if (phase === "main") expect(new Set(audience).size).toBe(1);
      else {
        expect(audience[0]).toBeGreaterThan(audience[1]);
        expect(audience[1]).toBeGreaterThan(audience[2]);
      }
      await lever(page);
      await expect(light).toHaveCount(0);
    },
  );
}

test("1停止後に別カメラ。持ち替えと再読込で同じ弦を再び光らせない", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const decode: typeof HTMLImageElement.prototype.decode =
      Object.getOwnPropertyDescriptor(
        HTMLImageElement.prototype,
        "decode",
      )!.value;
    const shots = new Set<string>();
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this);
      if (/\/assets\/st-(?:drum|guitar|duet)[.]jpg$/.test(this.src)) {
        shots.add(this.src);
        document.documentElement.dataset.readyAngles = String(shots.size);
      }
    };
  });
  await load(page, { left: 1 });
  await expect(page.locator("html")).toHaveAttribute("data-ready-angles", "3");
  await lever(page);
  const light = page.locator(lights);
  await page.keyboard.press("3");
  await expect(light).toHaveAttribute("data-stroke", "up");
  await page.clock.fastForward(3400);
  await expect(page.locator(".concert-plane")).toHaveAttribute(
    "data-shot",
    "guitar",
  );
  await page.clock.fastForward(3400);
  await expect(page.locator(".concert-plane")).toHaveAttribute(
    "data-shot",
    "duet",
  );
  await expect(light).not.toHaveAttribute("data-stroke", /.+/);
  await expect(light).toHaveAttribute("data-beat", "pick");
  await page.keyboard.press("2");
  await expect(light).toHaveAttribute("data-stroke", "down");
  expect((await plate(page)).sameMask).toBe(true);
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("st-duet.png") });
  await page.click("#menu");
  await page.click("#ok");
  await expect(light).not.toHaveAttribute("data-stroke", /.+/);
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(1);
  await expect(light).toHaveAttribute("data-beat", "strike");
  await expect(light).not.toHaveAttribute("data-stroke", /.+/);
  await page.keyboard.press("1");
  await expect(page.locator("#games")).toHaveText("81");
});

test("終盤でもストーリー、最終停止の問い、次レバーの当落1Gが優先", async ({
  page,
}) => {
  await load(page, {
    left: 2,
    hold: {
      total: 2,
      left: 2,
      part: -1,
      prize: "",
      pending: true,
      story: "unison",
    },
  });
  const light = page.locator(lights);
  await lever(page);
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(light).toBeHidden();
  await finishReveal(page, "paused");
  await expect(page.locator("#stStory")).toBeVisible();
  await expect(light).toBeHidden();
  await stopAll(page);
  await lever(page);
  await stopAll(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(light).toBeHidden();
  await lever(page);
  await expect(page.locator("#failure")).toBeVisible();
  await expect(light).toBeHidden();
  await stopAll(page);
  await expect(page.locator("#failure")).toBeVisible();
  await expect(light).toBeHidden();
});

test("主要演出のみ・映像オフ・動き抑制では動く照明なし。操作は同じ", async ({
  page,
}) => {
  for (const mode of ["major", "off", "all"] as const) {
    if (mode === "all") await page.emulateMedia({ reducedMotion: "reduce" });
    await load(page, { moviesMode: mode, left: 1 });
    await lever(page);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await stopAll(page);
    await expect(page.locator("#games")).toHaveText("81");
    await expect(page.locator(lights)).toHaveCount(0);
  }
});
