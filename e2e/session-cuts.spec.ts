import type { Locator, Page } from "@playwright/test";
import { forceDetails, forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";

test.use({ viewport: { width: 320, height: 568 } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes)
        for (const node of addedNodes)
          if (node instanceof HTMLElement && node.hasAttribute("data-wagakki"))
            document.body.dataset.instrument = "hit";
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/");
});

async function enter(page: Page, kind: string, actor: string, depth = "3") {
  await forceDetails(page, kind, {
    result: depth === "3" ? "now" : "miss",
    game: "4",
    lock: depth,
    actor,
    color: "blue",
  });
  await page.click("#lowerPanel");
}

// Map the actual artwork's mouth position through the CSS crop, after the
// short landing. Check the text stays below it and inside a small handset.
async function framing(lock: Locator, paper: boolean) {
  const cut = await lock.evaluate(
    async (el, mouthY) => {
      await document.fonts.ready;
      for (const animation of el.getAnimations({ subtree: true })) {
        if (animation.effect?.getTiming().iterations !== Infinity)
          animation.finish();
      }
      const frame = el.getBoundingClientRect();
      const caption = el.querySelector("small")!.getBoundingClientRect();
      const heading = el.querySelector("b")!;
      const title = heading.getBoundingClientRect();
      // The production minifier folds independent transforms. Check the
      // actual text centres at rest and throughout the FREEZE landing.
      const boxes = [caption, title];
      if (el.matches('[data-shot="together"]')) {
        const motion = heading
          .getAnimations()
          .find(
            (a) =>
              a instanceof CSSAnimation && a.animationName === "lock-finish",
          )!;
        const duration = Number(motion.effect!.getTiming().duration);
        for (const fraction of [0, 0.24, 0.48, 0.78]) {
          motion.currentTime = fraction * duration;
          boxes.push(heading.getBoundingClientRect());
        }
        motion.finish();
      }
      const anchor = el.matches('[data-shot="solo"]')
        ? el.matches('[data-lead="left"]')
          ? 0.72
          : 0.28
        : 0.5;
      const centre = frame.left + frame.width * anchor;
      const style = getComputedStyle(el.querySelector(".session-pane")!);
      const player = getComputedStyle(el.querySelector("small em")!);
      const line = getComputedStyle(el.querySelector("small")!);
      const size = parseFloat(style.backgroundSize) / 100;
      const y = parseFloat(style.backgroundPositionY) / 100;
      const mouth = frame.top + frame.height * (mouthY * size - y * (size - 1));
      return {
        size,
        source: style.backgroundImage,
        separate: player.color !== line.color && Number(line.fontWeight) < 800,
        readable: parseFloat(line.fontSize) > frame.width * 0.038,
        below: title.top > mouth && caption.top > title.bottom,
        offset: Math.max(
          ...boxes.map((box) => Math.abs(box.left + box.width / 2 - centre)),
        ),
        inside: boxes.every(
          (box) =>
            box.top >= frame.top &&
            box.left >= frame.left &&
            box.right <= frame.right &&
            box.bottom <= frame.bottom,
        ),
        hudAbove:
          Number(getComputedStyle(document.querySelector("#stage")!).zIndex) >
          Number(getComputedStyle(el).zIndex),
      };
    },
    paper ? 0.425 : 0.518,
  );
  expect(cut).toMatchObject({
    below: true,
    inside: true,
    hudAbove: true,
    readable: true,
    separate: true,
  });
  expect(cut.offset).toBeLessThan(1);
  expect(cut.source).toContain(paper ? "wagakki.jpg" : "session.jpg");
  return cut.size;
}

for (const [kind, room, actor, side] of [
  ["cz", "studio", "M", "right"],
  ["high", "high", "N", "left"],
  ["extra", "paper", "M", "left"],
] as const) {
  test(
    room +
      "の寄り、切り返し、合奏で顔と上部表示を隠さず第3停止まで当落を伏せる",
    async ({ page }) => {
      await enter(page, kind, actor);
      const lock = page.locator("#lock");
      const paper = room === "paper";
      await expect(lock).toHaveAttribute("data-session", room);
      await expect(lock).toHaveAttribute("data-lead", side);
      await expect(lock.locator(":scope > span")).toBeHidden();
      await expect(page.locator("#phrase")).toHaveCount(0);
      await expect(page.locator("#count")).toBeVisible();
      await expect(page.locator("#count")).toHaveText(
        paper ? "残り 7 G" : "残り 5 G",
      );
      const sizes = [];
      for (const [shot, key, count, motion] of [
        ["solo", "2", 1, "session-tight"],
        ["reply", "1", 2, "session-answer"],
        ["together", "3", 1, "session-wide"],
      ] as const) {
        await expect(lock).toHaveAttribute("data-shot", shot);
        await expect(lock).not.toContainText(/当選|成功|確定|失敗/);
        await expect(lock.locator(".session-camera")).toHaveCount(1);
        await expect(lock.locator(".session-pane")).toHaveCount(count);
        await expect(lock.locator(".session-pane").first()).toHaveCSS(
          "animation-name",
          motion,
        );
        await expect(
          lock.locator(paper ? ".session-brush" : ".session-strings"),
        ).toHaveCount(1);
        await expect(lock.locator("b")).toHaveText(
          ["LOCK 1", "LOCK 2", "FREEZE!!"][sizes.length],
        );
        await expect(lock).toHaveAttribute(
          "data-lock-color",
          sizes.length < 2 ? "blue" : "red",
        );
        sizes.push(await framing(lock, paper));
        await page.keyboard.press(key);
      }
      expect(sizes[0]).toBeGreaterThan(sizes[1]);
      expect(sizes[1]).toBeGreaterThan(sizes[2]);
      await expect(page.locator("#suspense")).toHaveText(
        paper ? "響き合うか…!?" : "音は重なるか…!?",
      );
      await expect(page.locator(".session-camera,.light-guide")).toHaveCount(0);
      await expect(page.locator("body")).not.toHaveAttribute("data-instrument");
      await expect(page.locator(".session-air")).toHaveAttribute(
        "data-room",
        room,
      );
      if (paper) {
        await forceNext(page, "miss");
        await page.click("#lowerPanel");
        await expect(
          page.locator('#awardArt[data-kind="upper"]'),
        ).toBeVisible();
        await expect(page.locator(".session-air,.session-camera")).toHaveCount(
          0,
        );
      }
    },
  );
}

test("設定の開閉と途中復元で同じ寄りを再生せず、次の停止だけでロックを解く", async ({
  page,
}) => {
  await enter(page, "extra", "N", "2");
  const lock = page.locator("#lock");
  await expect(lock).toHaveAttribute("data-lead", "right");
  await page.keyboard.press("3");
  await expect(lock).toHaveAttribute("data-shot", "reply");
  const before = await lock
    .locator(".session-camera")
    .evaluateHandle((node) => node);
  await page.click("#menu");
  expect(
    await page
      .locator(".session-air")
      .evaluate((el) => getComputedStyle(el, "::after").animationPlayState),
  ).toBe("paused");
  await page.click("#ok");
  expect(
    await lock.evaluate(
      (el, camera) => el.firstElementChild === camera,
      before,
    ),
  ).toBe(true);
  await page.reload();
  await expect(lock).toHaveAttribute("data-shot", "reply");
  await expect(lock).not.toHaveAttribute("data-take");
  await expect(lock.locator(".session-pane").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(lock.locator("b")).toHaveText("LOCK 2");
  await page.keyboard.press("2");
  await expect(lock).toBeHidden();
  await expect(page.locator(".session-camera")).toHaveCount(0);
  await page.keyboard.press("1");
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator("body")).not.toHaveAttribute("data-instrument");
});

test("主要演出・動き抑制は静止カット、演出オフはカットなしで全停止可能", async ({
  page,
}) => {
  for (const mode of ["major", "off", "all"]) {
    if (mode === "all") await page.emulateMedia({ reducedMotion: "reduce" });
    await page.click("#menu");
    await page.selectOption("#moviesMode", mode);
    await page.click("#ok");
    await enter(page, "high", "M", "2");
    if (mode === "off") {
      await expect(page.locator("#lock")).toBeHidden();
      await expect(page.locator(".session-air,.session-camera")).toHaveCount(0);
    } else {
      await expect(page.locator(".session-pane")).toHaveCSS(
        "animation-name",
        "none",
      );
      await expect(page.locator("#lock b strong")).toHaveText("1");
      await expect(page.locator("#lock")).not.toHaveAttribute("data-take");
    }
    for (const key of "312") await page.keyboard.press(key);
    await expect(page.locator(".spinning,.session-camera")).toHaveCount(0);
  }
});

test("読み込みが遅くても即座に全停止でき、遅れた絵は煽りにロックを戻さない", async ({
  page,
}) => {
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  const image = /\/assets\/wagakki[.]jpg$/;
  const request = page.waitForRequest(image);
  const finished = page.waitForEvent("requestfinished", (r) =>
    image.test(r.url()),
  );
  await page.route(image, async (route) => {
    await delayed;
    await route.continue();
  });
  try {
    await enter(page, "extra", "N");
    await request;
    await expect(page.locator("#lock small")).toContainText("三味線");
    for (const key of "213") await page.keyboard.press(key);
    await expect(page.locator("#suspense")).toHaveText("響き合うか…!?");
    await expect(page.locator(".spinning,.session-camera")).toHaveCount(0);
  } finally {
    release();
  }
  await finished;
  await expect(page.locator("#suspense")).toHaveText("響き合うか…!?");
  await expect(page.locator(".session-camera,.light-guide")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-instrument");
});

test("同じ奏者と現在色なら短い予告で当否や次の段階を見分けられない", async ({
  page,
}) => {
  const pictures: string[] = [];
  for (const result of ["miss", "now"]) {
    await forceDetails(page, "cz", {
      result,
      game: "5",
      lock: "2",
      actor: "N",
      role: "bell",
      color: "green",
    });
    await page.click("#lowerPanel");
    for (const key of "31") {
      const lock = page.locator("#lock");
      await expect(lock).toBeVisible();
      pictures.push(await lock.evaluate((el) => el.outerHTML));
      await page.keyboard.press(key);
    }
    await expect(page.locator(".session-camera")).toHaveCount(0);
    await page.keyboard.press("2");
    await expect(page.locator("#suspense")).toHaveCount(1);
    if (result === "miss") await expect(page.locator("#suspense")).toBeHidden();
    else await expect(page.locator("#suspense")).toBeVisible();
  }
  expect(pictures.slice(0, 2)).toEqual(pictures.slice(2));
});
