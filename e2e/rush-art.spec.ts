import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { acceptAward } from "./award-controls.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const deck = "#backdrop > .rush-scenes";
const encore = "#backdrop > .st-scenes";
const pull = (page: Page) => page.keyboard.press("Space");

// A set entry shows its title first. The reels turn once it ends.
async function opened(page: Page) {
  if (!(await page.locator("#encoreStart").count())) return;
  await expect(page.locator(".spinning")).toHaveCount(0);
  // The moving ライブRUSH！ card pulses for 2s more than the others.
  const card = page.locator("#encoreStart");
  const short =
    (await card.getAttribute("data-phase")) === "st" ||
    (await card.getAttribute("data-still")) !== null;
  await page.clock.fastForward(short ? 1580 : 3060);
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function stop(page: Page) {
  for (const key of "132") await page.keyboard.press(key);
}
async function load(page: Page, overrides: Partial<GameState>) {
  const s = initial();
  s.mode = "rush";
  s.phase = "main";
  s.track = "drum";
  s.games = 80;
  s.at = 1;
  s.left = 50;
  await page.evaluate(
    (state) =>
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s: state, sound: false, levels: {} }),
      ),
    { ...s, ...overrides },
  );
  await page.reload({ waitUntil: "domcontentloaded" });
}

test.beforeEach(async ({ page }) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});

async function shot(page: Page, name: string) {
  const stage = page.locator(deck);
  await expect(stage).toHaveAttribute("data-shot", name);
  const pic = stage.locator("img:last-child");
  await expect(pic).toHaveAttribute("src", new RegExp("/" + name + "[.]jpg$"));
  await expect(pic).toBeVisible();
  expect(
    await pic.evaluate(
      (img) =>
        img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0,
    ),
  ).toBe(true);
  return pic;
}

test("初回と通常・上位前半は4秒ごとに担当→ソロ→合奏。2枚目以降も動き、映像と重ならない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [phase, upper] of [
    ["intro", false],
    ["main", false],
    ["main", true],
  ] as const) {
    for (const track of ["drum", "guitar"] as const) {
      await load(page, {
        phase,
        upper,
        track,
        left: phase === "intro" ? 20 : 50,
      });
      const lead = track === "drum" ? "stage-red" : "stage-blue";
      await shot(page, lead);
      await expect(page.locator(deck)).toHaveAttribute("data-state", "running");
      for (const name of ["rush-" + track, "rush-band", lead]) {
        const old = await page.locator(deck).getAttribute("data-shot");
        await page.clock.fastForward(3999);
        await expect(page.locator(deck)).toHaveAttribute("data-shot", old!);
        await page.clock.fastForward(1);
        const current = await shot(page, name);
        const effects = await current.evaluate((el) =>
          el.getAnimations().flatMap((a) => {
            const effect = a.effect;
            if (!(effect instanceof KeyframeEffect)) return [];
            const frames = effect.getKeyframes();
            if (frames.some((frame) => "opacity" in frame))
              return [String(effect.getTiming().duration)];
            return new Set(frames.map((frame) => frame.transform)).size > 1
              ? ["move"]
              : [];
          }),
        );
        expect(effects).toEqual(expect.arrayContaining(["move", "700"]));
      }
      await expect(page.locator(encore + ", #backdrop video")).toHaveCount(0);
      await expect(page.locator("#games")).toHaveText("80");
    }
  }
});

test("上位前半の3停止と手動BETで写真を巻き戻さず、後半の有効レバーでアンコールへ渡す", async ({
  page,
}) => {
  await load(page, { upper: true, track: "guitar", left: 1, manualBet: true });
  await shot(page, "stage-blue");
  await page.clock.fastForward(4000);
  const solo = await shot(page, "rush-guitar");
  const original = await solo.elementHandle();
  await page.clock.fastForward(1500);
  for (const key of ["Space", "Space", "1", "2", "3", "Space"]) {
    await page.keyboard.press(key);
    expect(await solo.evaluate((el, old) => el === old, original)).toBe(true);
    await expect(page.locator(encore)).toHaveCount(0);
  }
  await expect(page.locator("#games")).toHaveText("81");
  await page.clock.fastForward(2500);
  await shot(page, "rush-band");
  await pull(page);
  await expect(page.locator(deck)).toHaveCount(0);
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /stage-blue[.]jpg/,
  );
  await expect(page.locator(encore)).toHaveAttribute("data-shot", "guitar");
  await expect(page.locator("#stage")).toHaveText("アンコール");
  await expect(page.locator("#encoreStart")).toHaveCount(1);
  await opened(page);
});

test("演出オフと動き抑制では時計やBETでは替えず、4・7G目のレバーだけで静かに切り替える", async ({
  page,
}) => {
  for (const reduced of [false, true]) {
    await page.emulateMedia({
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    await load(page, {
      phase: reduced ? "main" : "intro",
      upper: reduced,
      left: reduced ? 48 : 18,
      manualBet: true,
      moviesMode: reduced ? "all" : "off",
    });
    const pictures = page.locator(deck);
    await expect(pictures).toHaveAttribute("data-state", "still");
    for (const [i, name] of [
      "stage-red",
      "rush-drum",
      "rush-drum",
      "rush-drum",
      "rush-band",
    ].entries()) {
      if (i === 0) await shot(page, name);
      await pull(page);
      await page.clock.fastForward(12500);
      await shot(page, i === 1 ? "stage-red" : i === 4 ? "rush-drum" : name);
      await pull(page);
      const pic = await shot(page, name);
      await expect(pic).toHaveCSS("animation-name", "none");
      await expect(pictures.locator("img")).toHaveCount(1);
      await stop(page);
      await shot(page, name);
      if (i === 1) {
        await page.reload();
        await shot(page, name);
      }
    }
    await expect(page.locator("#games")).toHaveText("85");
  }
});

test("ソロの読み込みが遅く合奏絵が欠けても舞台を残し、当選画へ移った後に古い写真を戻さない", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const late = /rush-drum[.]jpg$/;
  const request = page.waitForRequest(late);
  await page.route(/rush-band[.]jpg$/, (r) => r.abort());
  await page.route(late, async (r) => {
    await pending;
    await r.continue();
  });
  try {
    await load(page, { moviesMode: "major" });
    await request;
    await shot(page, "stage-red");
    await page.clock.fastForward(8500);
    await shot(page, "stage-red");
    await expect(page.locator(deck + " img")).toHaveCount(1);
    await forceNext(page, "legend");
    await pull(page);
    await opened(page);
    await stop(page);
    await expect(page.locator("#suspense")).toBeVisible();
    await shot(page, "stage-red");
    await acceptAward(page, "paused");
    await expect(page.locator(deck)).toHaveCount(0);
  } finally {
    release();
  }
  await page.waitForLoadState();
  await page.clock.fastForward(9000);
  await expect(page.locator(deck)).toHaveCount(0);
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
});
