import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { enterBonus } from "./bonus-entry.ts";
import { toggleAuto } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

test.use({ hasTouch: true, reducedMotion: "no-preference" });

function spinning(mode: GameState["moviesMode"] = "all") {
  const s = initial();
  s.moviesMode = mode;
  expect(start(s, "miss", () => 0.98)).toBe(true);
  return s;
}

function ordered() {
  const s = initial();
  enterBonus(s, "bonus");
  expect(start(s, "common", () => 0.92)).toBe(true);
  for (const i of s.spin!.nav ?? [0, 1, 2]) expect(stop(s, i)).toBe(true);
  expect(start(s, "bell", () => 0.74)).toBe(true);
  expect(s.spin?.nav).toEqual([2, 0, 1]);
  return s;
}

async function setup(page: Page, s: GameState) {
  await page.addInitScript((state) => {
    Math.random = () => 0.98;
    if (!localStorage.getItem("melslot.v2"))
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s: state, sound: false, levels: {} }),
      );
    // Count actual CSS starts, including quick auto stops that may already
    // have released by the next Playwright round trip.
    document.addEventListener("animationstart", (event) => {
      const button = event.target;
      if (!(button instanceof HTMLButtonElement)) return;
      const bank = button.closest<HTMLElement>(".stops");
      if (!bank) return;
      const i = [...bank.children].indexOf(button);
      if (event.animationName === "stop-plunge")
        bank.dataset.caps = (bank.dataset.caps ?? "") + i;
      if (event.animationName === "stop-rim")
        bank.dataset.rims = (bank.dataset.rims ?? "") + i;
    });
  }, s);
  await page.goto("/");
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
}

async function hits(page: Page, order: string | RegExp) {
  const bank = page.locator(".stops");
  for (const key of ["caps", "rims"])
    await expect(bank).toHaveAttribute("data-" + key, order);
}

test("320pxの押し込みで動くのはレンズ。取り付け座とタップ範囲は固定", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await setup(page, spinning());
  const middle = page.locator(".stops button").nth(1);
  const box = await middle.boundingBox();
  if (!box) throw Error("中ボタンが見つかりません");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await middle.boundingBox()).toEqual(box);
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await expect(middle).toBeEnabled();

  const motion = await middle.evaluate((node) => {
    if (!(node instanceof HTMLButtonElement)) throw Error("ボタンがありません");
    const read = () => {
      const lens = getComputedStyle(node, "::after");
      const seat = getComputedStyle(node, "::before");
      const matrix = new DOMMatrix(lens.transform);
      return {
        y: matrix.f,
        depth: matrix.d,
        color: lens.backgroundImage,
        glint: seat.backgroundPosition,
        seat: seat.transform,
        rect: node.getBoundingClientRect().toJSON(),
      };
    };
    const idle = read();
    node.click();
    const parts = node.getAnimations({ subtree: true });
    const frame = (ms: number) => {
      for (const part of parts) {
        part.pause();
        part.currentTime = ms;
      }
      return read();
    };
    return {
      idle,
      duration: parts.map((part) => part.effect?.getTiming().duration),
      down: frame(46),
      glint: frame(106),
      rebound: frame(121),
      rest: frame(176),
    };
  });
  const { idle, down, glint, rebound, rest } = motion;
  expect(motion.duration).toEqual([176, 176]);
  expect(down.color).not.toBe(idle.color);
  expect(down.color).toBe(rest.color);
  expect(down.depth).toBeLessThan(0.95);
  expect(down.y).toBeGreaterThan(idle.y + 1);
  expect(rebound.y).toBeLessThan(idle.y);
  expect(rest.y).toBeCloseTo(idle.y);
  expect(rest.depth).toBeCloseTo(1);
  expect(glint.glint).not.toBe(idle.glint);
  for (const shot of [down, glint, rebound, rest]) {
    expect(shot.rect).toEqual(idle.rect);
    expect(shot.seat).toBe(idle.seat);
  }
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("停止ボタン、リール、数字キーの順に実停止だけが反応。再読込では押し直さない", async ({
  page,
}) => {
  await setup(page, spinning());
  await page.locator(".stops button").nth(2).tap();
  await hits(page, "2");
  await page.keyboard.press("3");
  await page.locator(".reel").first().tap();
  await hits(page, "20");
  await page.reload();
  await expect(page.locator(".stops button:enabled")).toHaveCount(1);
  await expect(page.locator(".stops .stop-hit")).toHaveCount(0);
  await page.keyboard.press("2");
  await hits(page, "1");
  await expect(page.locator(".stops button:disabled")).toHaveCount(3);
  await expect(page.locator(".stops .stop-hit")).toHaveCount(0);
});

test("下部パネル・スペース・レバーの順でもナビの実位置で押し込み、払い出しは即確定", async ({
  page,
}) => {
  await setup(page, ordered());
  const panel = page.locator("#lowerPanel");
  await panel.evaluate((el) => {
    el.addEventListener("click", () => {
      el.dataset.clicks = String(Number(el.dataset.clicks ?? 0) + 1);
    });
  });
  await panel.tap();
  await hits(page, "2");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await page.keyboard.press("Space");
  await expect(panel).toHaveAttribute("data-clicks", "1");
  await expect(page.locator(".spinning")).toHaveCount(1);
  await hits(page, "20");
  await page.tap("#lever");
  await hits(page, "201");
  await expect(page.locator("#pay")).toHaveText("15");
  await expect(page.locator("#lowerPanel")).toHaveCSS("animation-name", "none");
});

for (const id of ["lowerPanel", "lever"]) {
  test(
    id + "をタップ直後のSpaceは短押しも長押しも1停止。Enterは引き続き有効",
    async ({ page }) => {
      await setup(page, spinning());
      const button = page.locator("#" + id);
      await button.evaluate((node) => {
        document.addEventListener("keyup", (event) => {
          if (event.target === node && event.code === "Space")
            node.dataset.releases =
              (node.dataset.releases ?? "") + Number(event.defaultPrevented);
        });
      });
      const progress = () =>
        page.evaluate(() => {
          const s: GameState = JSON.parse(
            localStorage.getItem("melslot.v2")!,
          ).s;
          return { games: s.games, stopped: s.spin?.stopped ?? null };
        });
      for (const [n, delay] of [0, 125].entries()) {
        if (n) await page.keyboard.press("Enter");
        await button.tap();
        // Touch focus is platform-dependent. Exercise the focused native key
        // on every engine, even if the tap did not move the keyboard focus.
        await button.focus();
        await page.keyboard.press("Space", { delay });
        expect(await progress()).toEqual({ games: n, stopped: [0, 1] });
        await expect(button).toHaveAttribute(
          "data-releases",
          "1".repeat(n + 1),
        );
        await page.keyboard.press("Enter");
        expect(await progress()).toEqual({ games: n + 1, stopped: null });
      }
    },
  );
}

test("音量タップ直後のSpaceは1停止だけ。音の切替と設定画面のキー操作を維持", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setup(page, spinning());
  const sound = page.locator("#sound");
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await sound.evaluate((node) => {
    node.addEventListener("click", () => {
      node.dataset.clicks = String(Number(node.dataset.clicks ?? 0) + 1);
    });
  });
  const saved = () =>
    page.evaluate(() => {
      const save: { sound: boolean; s: GameState } = JSON.parse(
        localStorage.getItem("melslot.v2")!,
      );
      return { sound: save.sound, stopped: save.s.spin?.stopped };
    });
  for (const [n, enabled] of [true, false].entries()) {
    await sound.tap();
    await sound.focus();
    await page.keyboard.press("Space");
    await expect(sound).toHaveAttribute("aria-pressed", String(enabled));
    await expect(sound).toHaveAttribute("data-clicks", String(n + 1));
    expect(await saved()).toEqual({
      sound: enabled,
      stopped: n ? [0, 1] : [0],
    });
  }
  await page.keyboard.press("Enter");
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await expect(sound).toHaveAttribute("data-clicks", "3");
  await page.click("#menu");
  const manual = page.locator("#manualBet");
  await expect(manual).not.toBeChecked();
  await manual.press("Space");
  await expect(manual).toBeChecked();
  expect(await saved()).toEqual({ sound: true, stopped: [0, 1] });
});

test("オートでもナビ順の3個に同じクリック感を残す", async ({ page }) => {
  await setup(page, ordered());
  await toggleAuto(page);
  await hits(page, /^201/);
});

for (const mode of ["major", "off", "reduce"] as const) {
  test(
    mode + "では色と停止だけが変わり、押し込みや反射は再生しない",
    async ({ page }) => {
      if (mode === "reduce")
        await page.emulateMedia({ reducedMotion: "reduce" });
      await setup(page, spinning(mode === "reduce" ? "all" : mode));
      const state = await page
        .locator(".stops button")
        .first()
        .evaluate((el) => {
          if (!(el instanceof HTMLButtonElement))
            throw Error("左ボタンがありません");
          const cap = () => getComputedStyle(el, "::after").backgroundImage;
          const before = cap();
          el.click();
          return {
            changed: before !== cap(),
            moving: el.getAnimations({ subtree: true }).length,
            disabled: el.disabled,
          };
        });
      expect(state).toEqual({ changed: true, moving: 0, disabled: true });
      await expect(page.locator(".spinning")).toHaveCount(2);
    },
  );
}
