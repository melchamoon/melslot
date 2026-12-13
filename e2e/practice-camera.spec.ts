import type { Page } from "@playwright/test";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { hintColors } from "../src/engine/practice.ts";
import type { GameState, Hint } from "../src/engine/types.ts";
import { forceDetails, forceNext, toggleAuto } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const take = "#backdrop > .practice-take";
const rail = "#practiceRail span";
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});
async function roll(
  page: Page,
  game: number,
  hint: Hint,
  mode: GameState["moviesMode"] = "all",
  earlierRed = false,
) {
  const s = initial();
  s.moviesMode = mode;
  expect(start(s, "practice8", () => 0.98)).toBe(true);
  expect(
    applyPracticeDetails(s, "practice8", {
      game,
      hint,
      songGame: 0,
      prize: "",
      track: "duo",
      marks: earlierRed && game < 8 ? [3] : [],
      previous: [earlierRed ? 3 : 1, 0, 2, 0, 0, 0, 0, 0],
      route: "skip",
    }),
  ).toBe(true);
  for (const i of [2, 0, 1]) expect(stop(s, i)).toBe(true);
  expect(start(s, "miss", () => 0.98)).toBe(true);
  await page.evaluate(
    (saved) =>
      localStorage.setItem(
        "melslot.v1",
        JSON.stringify({ s: saved, sound: false, levels: {} }),
      ),
    s,
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function throughSecond(page: Page) {
  for (const key of "31") {
    await page.keyboard.press(key);
    await expect(page.locator(take)).toHaveCount(0);
    await expect(page.locator("#practiceResult")).toBeHidden();
  }
}
async function watchPortraits(page: Page) {
  // Only the game requests pictures. Observe real decodes so a loaded
  // CI machine can stop at the exact same frame as a fast one.
  await page.addInitScript(() => {
    const decode: typeof HTMLImageElement.prototype.decode =
      Object.getOwnPropertyDescriptor(
        HTMLImageElement.prototype,
        "decode",
      )!.value;
    let decodes = 0;
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this);
      if (this.src.endsWith("/assets/rehearsal.jpg"))
        document.documentElement.dataset.rehearsals = String(++decodes);
    };
  });
}

async function pauseTake(page: Page) {
  await page.addStyleTag({
    content:
      ".practice-take,.practice-take *{animation-play-state:paused!important}",
  });
}

for (const [game, hint] of [
  ["3", "1"],
  ["11", "2"],
  ["11", "3"],
]) {
  test(`練習${game}Gの${hintColors[Number(hint)]}は第2停止の顔とセリフを隠さない`, async ({
    page,
  }) => {
    await page.evaluate(() => {
      Math.random = () => 0.88;
    });
    await forceDetails(page, "practice8", { game, hint, track: "guitar" });
    await page.click("#lowerPanel");
    for (const key of "123") await page.keyboard.press(key);
    await forceNext(page, "strong");
    await page.click("#lowerPanel");
    for (const key of "12") await page.keyboard.press(key);
    const caption = page.locator(".lyric");
    await expect(caption.locator("[data-speaker]")).toBeVisible();
    const words = await caption.innerText();
    expect(words.length).toBeGreaterThan(0);
    await page.keyboard.press("3");
    const badge = page.locator("#practiceResult");
    await expect(badge).toHaveAttribute("data-color", hintColors[Number(hint)]);
    await expect(badge.locator("b")).toBeVisible();
    await expect(badge.locator("span")).toBeVisible();
    await expect(caption).toHaveText(words);
    await expect(caption.locator("[data-speaker]")).toBeVisible();
    const bounds = await badge.evaluate((label) => {
      const box = (q: string) =>
        document.querySelector(q)!.getBoundingClientRect();
      const header = Math.max(box("#stage").bottom, box("#count").bottom);
      const speech = box(".lyric");
      const face = box(".lyric [data-speaker]");
      const board = box("#practiceBoard");
      const moves = label.getAnimations({ subtree: true });
      const steps = [1, 65, 175, 280, 500].map((at) => {
        for (const move of moves) {
          move.pause();
          move.currentTime = at;
        }
        const score = label.getBoundingClientRect();
        return {
          at,
          headroom: score.top - header,
          gap: Math.min(speech.top, face.top) - score.bottom,
        };
      });
      return { steps, gap: board.top - Math.max(speech.bottom, face.bottom) };
    });
    for (const step of bounds.steps) {
      expect(step.headroom, step.at + "ms 見出し").toBeGreaterThan(0);
      expect(step.gap, step.at + "ms セリフ").toBeGreaterThan(0);
    }
    expect(bounds.gap).toBeGreaterThan(0);
  });
}

for (const game of [5, 12]) {
  test(
    (game < 8 ? "スネア" : "ギター") +
      "の手元を残し、赤の初回と再点灯で表情の開き方と寄りを変える",
    async ({ page }) => {
      await watchPortraits(page);
      const shot = page.locator(take);
      const smile = shot.locator(".practice-reaction");
      const board = page.locator("#practiceBoard");
      const lens: number[] = [];
      for (const earlier of [false, true]) {
        await roll(page, game, 3, "all", earlier);
        await expect(page.locator("html")).toHaveAttribute(
          "data-rehearsals",
          "1",
        );
        await pauseTake(page);
        await throughSecond(page);
        const before = await board.boundingBox();
        await page.keyboard.press("2");
        await expect(smile).toHaveAttribute(
          "data-cue",
          earlier ? "repeat" : "first",
        );
        await expect(smile.locator("img")).toHaveAttribute(
          "src",
          /\/assets\/rehearsal[.]jpg$/,
        );
        await expect(shot.locator(".practice-hand .practice-crop")).toHaveCSS(
          "background-image",
          game < 8 ? /\/assets\/practice[.]jpg/ : /\/assets\/frets[.]jpg/,
        );
        await expect(page.locator("#practiceResult")).toContainText(
          "EXCELLENT",
        );
        const pose = await smile.evaluate((node, drum) => {
          const img = node.querySelector("img")!;
          const moves = node.parentElement!.getAnimations({ subtree: true });
          const at = (ms: number) => {
            for (const move of moves) move.currentTime = ms;
            return getComputedStyle(node).clipPath;
          };
          const hand = at(205);
          const expression = at(498);
          const style = getComputedStyle(img);
          const scale = new DOMMatrix(style.transform);
          const [ox, oy] = style.transformOrigin.split(" ").map(parseFloat);
          const frame = node.getBoundingClientRect();
          const badge = document.querySelector("#practiceResult")!;
          for (const move of badge.getAnimations()) move.currentTime = 498;
          const text = badge.getBoundingClientRect();
          const lamps = document
            .querySelector("#practiceBoard")!
            .getBoundingClientRect();
          // Independently measured bounds of the eyes and smile in the
          // single master. Check the actual zoom, pivot and moving backdrop.
          const mouthAndEyes = drum
            ? [
                [25, 39],
                [36, 44],
                [28, 49],
                [32, 54],
              ]
            : [
                [66, 39],
                [77, 44],
                [69, 49],
                [74, 54],
              ];
          const clear = mouthAndEyes.every(([x, y]) => {
            const point = scale.transformPoint(
              new DOMPoint(
                (x / 100) * img.clientWidth - ox,
                (y / 100) * img.clientHeight - oy,
              ),
            );
            const left =
              frame.left +
              ((img.offsetLeft + ox + point.x) * frame.width) /
                node.clientWidth;
            const top =
              frame.top +
              ((img.offsetTop + oy + point.y) * frame.height) /
                node.clientHeight;
            return (
              left > text.right + 8 &&
              left < frame.right - 8 &&
              top > frame.top + 16 &&
              top < lamps.top - 5
            );
          });
          return {
            hand,
            expression,
            clear,
            animation: getComputedStyle(node).animationName,
            opaque:
              getComputedStyle(img).opacity === "1" &&
              getComputedStyle(node).opacity === "1",
            ready: img.complete && img.naturalWidth > 0,
            backing: img.clientWidth / node.clientWidth,
            zoom: Math.hypot(scale.a, scale.b),
            closing: at(1880),
          };
        }, game < 8);
        expect(pose.animation).toBe(
          earlier ? "practice-split-smile" : "practice-open-smile",
        );
        expect(pose.expression).not.toEqual(pose.hand);
        expect(pose.expression).not.toEqual(pose.closing);
        expect(pose.opaque && pose.ready).toBe(true);
        expect(pose.clear).toBe(true);
        // Keep the full close-up without stretching a masked LCD-sized
        // image. At the peak even the tighter repeat must downsample.
        expect(pose.zoom).toBeLessThan(1);
        expect(pose.zoom * pose.backing).toBeCloseTo(earlier ? 1.385 : 1.31, 1);
        expect(await board.boundingBox()).toEqual(before);
        lens.push(pose.zoom);
        await page.keyboard.press("Space");
        await expect(page.locator(".spinning")).toHaveCount(3);
        await expect(smile).toHaveCount(0);
        await expect(page.locator("html")).toHaveAttribute(
          "data-rehearsals",
          "1",
        );
      }
      expect(lens[1]).toBeGreaterThan(lens[0]);
    },
  );
}

test("前半の赤→練習続行→後半の赤で同じ画像を1度だけ読み込み、奏者を交代する", async ({
  page,
}) => {
  await watchPortraits(page);
  await roll(page, 7, 3);
  await expect(page.locator("html")).toHaveAttribute("data-rehearsals", "1");
  await pauseTake(page);
  await throughSecond(page);
  await page.keyboard.press("2");
  const shot = page.locator(take);
  const reaction = shot.locator(".practice-reaction");
  await expect(shot).toHaveAttribute("data-player", "drum");
  await expect(reaction).toHaveAttribute("data-cue", "first");
  const photo = await reaction.locator("img").elementHandle();
  await page.keyboard.press("Space");
  await expect(shot).toHaveCount(0);
  await expect(page.locator("#practiceResult")).toHaveAttribute(
    "data-color",
    "skip",
  );
  for (const key of "123") await page.keyboard.press(key);
  await expect(shot).toHaveCount(0);
  // On this course the next natural hint is red above 0.994.
  await page.evaluate(() => {
    Math.random = () => 0.997;
  });
  await page.keyboard.press("Space");
  await throughSecond(page);
  await page.keyboard.press("2");
  await expect(shot).toHaveAttribute("data-player", "guitar");
  await expect(reaction).toHaveAttribute("data-cue", "repeat");
  expect(
    await reaction.locator("img").evaluate((img, same) => img === same, photo),
  ).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("data-rehearsals", "1");
  await expect(page.locator("#practicePrevious span").nth(6)).toHaveAttribute(
    "data-color",
    "red",
  );
  await expect(page.locator(rail).first()).toHaveAttribute("data-color", "red");
});

test("白・青・緑でも練習専用の1枚を先読みし、赤が点くまで表情は出さない", async ({
  page,
}) => {
  await watchPortraits(page);
  for (const hint of [0, 1, 2] as const) {
    await roll(page, 4, hint, "all", true);
    await expect(page.locator("html")).toHaveAttribute("data-rehearsals", "1");
    await pauseTake(page);
    await throughSecond(page);
    await page.keyboard.press("2");
    await expect(page.locator(rail).nth(3)).toHaveAttribute(
      "data-color",
      hintColors[hint],
    );
    await expect(page.locator(".practice-reaction")).toHaveCount(0);
  }
});

test("読み込みが遅い赤も従来の絵で演奏。途中で届いても割り込まず、次の回転と復元に残さない", async ({
  page,
}) => {
  await watchPortraits(page);
  let resume!: () => void;
  const waiting = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const begun = page.waitForRequest("**/assets/rehearsal.jpg");
  await page.route("**/assets/rehearsal.jpg", async (route) => {
    await waiting;
    await route.continue();
  });
  try {
    await roll(page, 12, 3);
    await begun;
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-rehearsals",
      /.+/,
    );
    await pauseTake(page);
    await throughSecond(page);
    await page.keyboard.press("2");
    const shot = page.locator(take);
    await expect(shot.locator(".practice-face")).toHaveCSS(
      "background-image",
      /\/assets\/frets[.]jpg/,
    );
    await expect(shot.locator(".practice-hand")).toHaveCount(1);
    await expect(page.locator(".practice-reaction")).toHaveCount(0);
    resume();
    await expect(page.locator("html")).toHaveAttribute("data-rehearsals", "1");
    await expect(shot).toHaveCount(1);
    await expect(page.locator(".practice-reaction")).toHaveCount(0);
    await page.reload();
    await expect(page.locator(rail).nth(3)).toHaveAttribute(
      "data-color",
      "red",
    );
    await expect(shot).toHaveCount(0);
    await page.keyboard.press("Space");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(shot).toHaveCount(0);
  } finally {
    resume();
  }
});
test("表情の画像が壊れていても元の手元とエクセレントを保ち、次の回転を受け付ける", async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.route("**/assets/rehearsal.jpg", (route) =>
    route.fulfill({ contentType: "image/jpeg", body: "invalid" }),
  );
  const request = page.waitForResponse("**/assets/rehearsal.jpg");
  await roll(page, 4, 3);
  await (await request).finished();
  await pauseTake(page);
  await throughSecond(page);
  await page.keyboard.press("2");
  await expect(page.locator(".practice-reaction")).toHaveCount(0);
  await expect(page.locator(".practice-hand .practice-crop")).toHaveCSS(
    "background-image",
    /\/assets\/practice[.]jpg/,
  );
  await expect(page.locator("#practiceResult")).toContainText("エクセレント");
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(take)).toHaveCount(0);
  expect(errors).toEqual([]);
});
for (const game of [7, 15]) {
  test(
    (game === 7 ? "ドラム" : "ギター") +
      "の第3停止で青は小さな寄り、緑は打点、赤は両手。表示はレールの奥だけ",
    async ({ page }) => {
      let lastScale = 1;
      for (const hint of [1, 2, 3] as const) {
        await roll(page, game, hint);
        // Hold only the short-lived shot; the cabinet, reels and score keep running.
        await pauseTake(page);
        const board = page.locator("#practiceBoard");
        const box = await board.boundingBox();
        await throughSecond(page);
        await page.keyboard.press("2");
        const shot = page.locator(take);
        const color = hintColors[hint];
        await expect(shot).toHaveAttribute("data-color", color);
        await expect(shot).toHaveAttribute(
          "data-player",
          game === 7 ? "drum" : "guitar",
        );
        await expect(shot).toHaveCSS("pointer-events", "none");
        await expect(shot).toHaveText("");
        await expect(shot.locator(".practice-instrument")).toHaveCount(
          hint > 1 ? 1 : 0,
        );
        await expect(shot.locator(".practice-hand")).toHaveCount(
          hint === 3 ? 1 : 0,
        );
        await expect(shot.locator(".practice-pad")).toHaveCount(
          game === 7 && hint === 2 ? 1 : 0,
        );
        await expect(page.locator("#practiceResult")).toHaveAttribute(
          "data-color",
          color,
        );
        await expect(page.locator(rail).nth(6)).toHaveAttribute(
          "data-color",
          color,
        );
        await expect(page.locator(rail).nth(7)).toHaveAttribute(
          "data-marker",
          game === 7 ? "question" : "session",
        );
        await expect(page.locator("#backdrop")).toHaveCSS("z-index", "-1");
        expect(await board.boundingBox()).toEqual(box);
        const actual = await shot.evaluate((el) => {
          const face = el.querySelector(".practice-face")!;
          const pull = face
            .getAnimations()
            .find(
              (a) =>
                a instanceof CSSAnimation &&
                a.animationName === "practice-push",
            )!;
          const ms = Number(pull.effect!.getComputedTiming().duration);
          pull.currentTime = ms * 0.32;
          const css = getComputedStyle(face);
          const lens = new DOMMatrix(css.transform);
          return {
            image: css.backgroundImage,
            scale: Math.hypot(lens.a, lens.b),
          };
        });
        expect(actual.image).toContain(
          game === 7 ? "/assets/practice.jpg" : "/assets/frets.jpg",
        );
        expect(actual.scale).toBeGreaterThan(lastScale);
        lastScale = actual.scale;
        await page.keyboard.press("Space");
        await expect(shot).toHaveCount(0);
        await expect(page.locator(".spinning")).toHaveCount(3);
        if (game === 7)
          await expect(page.locator("#practiceResult")).toHaveAttribute(
            "data-color",
            "skip",
          );
        else
          await expect(page.locator(rail).nth(7)).toHaveAttribute(
            "data-color",
            "white",
          );
      }
    },
  );
}
test("オートでの第3停止は色と札だけ。手動に戻しても同じマスを再演しない", async ({
  page,
}) => {
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await roll(page, 5, 3);
  await throughSecond(page);
  await toggleAuto(page);
  await page.clock.runFor(180);
  await expect(page.locator("main")).toHaveAttribute("data-calm", "");
  await expect(page.locator(rail).nth(4)).toHaveAttribute("data-color", "red");
  await expect(page.locator("#practiceResult")).toHaveAttribute(
    "data-color",
    "red",
  );
  await expect(page.locator(take)).toHaveCount(0);
  await toggleAuto(page);
  await expect(page.locator("main")).not.toHaveAttribute("data-calm", "");
  await expect(page.locator(take)).toHaveCount(0);
});
test("白マス・軽量・演出オフ・動き低減で寄らず、通常は同じ教室に戻り、再読込で演出なし", async ({
  page,
}) => {
  for (const mode of ["white", "major", "off", "reduce", "all"] as const) {
    await page.emulateMedia({
      reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
    });
    await roll(
      page,
      12,
      mode === "white" ? 0 : 3,
      mode === "major" || mode === "off" ? mode : "all",
    );
    await throughSecond(page);
    await page.keyboard.press("2");
    await expect(page.locator(rail).nth(3)).toHaveAttribute(
      "data-color",
      mode === "white" ? "white" : "red",
    );
    const shot = page.locator(take);
    if (mode === "all") {
      await expect(shot).toBeVisible();
      await expect(shot).toHaveCount(0);
      await expect(page.locator("#practiceResult")).toBeVisible();
      await page.reload();
      await expect(page.locator("#practiceResult")).toHaveAttribute(
        "data-color",
        "red",
      );
    }
    await expect(shot).toHaveCount(0);
  }
});
test("次の操作で残像を片付ける。設定や復帰では同じチャンスアップを再生しない", async ({
  page,
}) => {
  for (const next of ["menu", "reload", "lever"] as const) {
    await roll(page, 4, 3);
    for (const key of "231") await page.keyboard.press(key);
    const shot = page.locator(take);
    await expect(shot).toBeVisible();
    if (next === "menu") {
      await page.click("#menu");
      await expect(shot).toHaveCount(0);
      await page.click("#ok");
    } else if (next === "reload") await page.reload();
    else {
      await page.keyboard.press("Space");
      await page.keyboard.press("1");
      await expect(page.locator(".spinning")).toHaveCount(2);
    }
    await expect(shot).toHaveCount(0);
    await expect(page.locator(rail).nth(3)).toHaveAttribute(
      "data-color",
      "red",
    );
  }
});
