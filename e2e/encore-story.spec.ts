import {
  bonusLanding,
  bonusUnlock,
  flowerLanding,
  plateEnd,
  lightSpan,
  releaseSpan,
} from "./reveal-times.ts";
import { expectFlowerTravel } from "./flower-travel.ts";
import { finishReveal } from "./award-controls.ts";
import type { Page } from "@playwright/test";
import type { GameState, HoldStory } from "../src/engine/types.ts";
import { mainSet, encoreSet } from "../src/st-reprise.ts";
import { stories } from "../src/st-story.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const art = "#stStory";
const glow = [
  "rgb(41, 156, 255)",
  "rgb(255, 225, 66)",
  "rgb(49, 237, 141)",
  "rgb(255, 53, 78)",
];
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/");
});

function read(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
}
const pull = (page: Page) => page.keyboard.press("Space");

// A set entry shows its title first. The reels turn once it ends.
async function opened(page: Page) {
  if (!(await page.locator("#encoreStart").count())) return;
  await expect(page.locator(".spinning")).toHaveCount(0);
  // The moving ライブRUSH！ card stays 2.2s, longer than the others.
  const card = page.locator("#encoreStart");
  const short =
    (await card.getAttribute("data-phase")) === "st" ||
    (await card.getAttribute("data-still")) !== null;
  await page.clock.fastForward(short ? 1580 : 2200);
  await expect(page.locator(".spinning")).toHaveCount(3);
}
async function stop(page: Page, order = "123") {
  for (const name of order) await page.keyboard.press(name);
}
// The story can celebrate its win, but the next mode is still private.
async function sharedNotice(page: Page) {
  const card = page.locator("#awardArt[data-confirmed][data-kind=judge]");
  await expect(card).toBeVisible();
  await expect(card.locator(":scope > div")).toHaveText("ボーナス確定");
  await expect(card.locator(":scope > div > b")).toBeHidden();
  await expect(page.locator("#stage")).toHaveText("ボーナス");
  await expect(page.locator("#count")).toBeEmpty();
  await expect(page.locator("#judgeView:visible,#drive:visible")).toHaveCount(
    0,
  );
  expect((await read(page)).judge?.kind).toBeUndefined();
}
const sections = [
  ["intro", "初回ST", 20],
  ["main", "前半ST", 50],
  ["st", "アンコールST", 10],
] as const;
type Section = (typeof sections)[number][0];
async function hold(
  page: Page,
  story: HoldStory,
  total: number,
  win: boolean,
  phase: Section = "st",
  peak = total - 1,
) {
  await forceDetails(page, "hold", {
    phase,
    hold: win ? "judge" : "",
    story,
    ...(peak === 5 ? { holdPeak: "5" } : {}),
    holdTotal: String(total),
    holdLeft: String(total),
  });
  await pull(page);
  await stop(page);
  await expect(page.locator(art)).toBeHidden();
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  const initial = await read(page);
  expect(initial.hold).toMatchObject({
    story,
    total,
    left: total,
  });
  expect(!!initial.hold?.right).toBe(win);
  expect(initial.hold?.guaranteed).toBeUndefined();
  return initial;
}
async function rim(page: Page, level: number) {
  const lcd = page.locator(".lcd");
  if (!level) {
    await expect(lcd).not.toHaveAttribute("data-st-level", /.+/);
    await expect(lcd.locator(".st-rim")).toBeHidden();
    return;
  }
  await expect(lcd).toHaveAttribute("data-st-level", String(level));
  const light = lcd.locator(".st-rim");
  await expect(light).toBeVisible();
  const gradient = await page
    .locator(art)
    .evaluate((el) => getComputedStyle(el, "::before").backgroundImage);
  if (level === 5) {
    expect(gradient).toContain("conic-gradient(");
    const colors = gradient.match(/(?:rgb|rgba|color|oklch)\([^)]+\)/g);
    expect(new Set(colors).size).toBeGreaterThanOrEqual(5);
    return;
  }
  expect(gradient).not.toContain("conic-gradient(");
  // Like LIVE JUDGE at 運命の一音, the edge is only blurred inset light.
  await expect
    .poll(() =>
      page.locator(art).evaluate(
        (el, color) => {
          const edgeStyle = getComputedStyle(el, "::before");
          const blurs = Array.from(
            edgeStyle.boxShadow.matchAll(/([\d.]+)px ([\d.]+)px ([\d.]+)px/g),
            (match) => parseFloat(match[3]),
          );
          return {
            line: parseFloat(edgeStyle.borderTopWidth),
            tinted: edgeStyle.boxShadow.includes(color),
            soft: blurs.length >= 2 && blurs.every((blur) => blur > 0),
          };
        },
        glow[level - 1],
      ),
    )
    .toEqual({ line: 0, tinted: true, soft: true });
}
// The breathing loop uses the individual CSS scale. Read the underlying
// camera transform separately so stops cannot hide a backwards jump.
async function zoom(page: Page, settle = false) {
  return page.locator("#stStory > img.ready").evaluate((el, finish) => {
    if (finish) {
      for (const a of el.getAnimations()) {
        if (a instanceof CSSTransition && a.transitionProperty === "transform")
          a.finish();
      }
    }
    const value = getComputedStyle(el).transform;
    return value === "none" ? 1 : new DOMMatrix(value).a;
  }, settle);
}
// Both players' eyes and mouths in st-last-unison.jpg lie between rows
// 210 and 365. Measure the rendered, zoomed frame against the actual captions.
async function checkDuo(page: Page, lower: ".lyric" | "#suspense") {
  const gaps = await page
    .locator("#stStory > img.ready")
    .evaluate((img, selector) => {
      const image = img.getBoundingClientRect();
      const header = document
        .querySelector("#stStory > b")!
        .getBoundingClientRect();
      const caption = document.querySelector(selector)!.getBoundingClientRect();
      return {
        above: image.top + (210 / 648) * image.height - header.bottom,
        below: caption.top - image.top - (365 / 648) * image.height,
      };
    }, lower);
  expect(gaps.above).toBeGreaterThan(0);
  expect(gaps.below).toBeGreaterThan(0);
}

async function reverse(page: Page) {
  const frame = page.locator(".frame[data-chance]");
  await expect(frame).toHaveAttribute("data-reveal", "align");
  const plate = page.locator(".light-guide");
  await expect(plate).toHaveAttribute("data-tone", "silver");
  const spin = await read(page);
  await expectFlowerTravel(page);
  await stop(page, "1");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.clock.fastForward(flowerLanding - 1);
  await expect(frame).toHaveAttribute("data-reveal", "align");
  await expect(page.locator(".hit-lit")).toHaveCount(0);
  await page.clock.fastForward(1);
  await expect(plate).toHaveAttribute("data-tone", "silver");
  await expect(frame).toHaveAttribute("data-reveal", "session");
  await expect(frame).toHaveAttribute("data-glow", "silver");
  await expect(
    page.locator('.reel .cell.hit-lit:nth-child(2)[data-symbol="7"]'),
  ).toHaveCount(3);
  await expect(
    page.locator(
      '[data-tone="rainbow"], [data-glow="rainbow"], #awardArt:visible',
    ),
  ).toHaveCount(0);
  const reels = page.locator(".reel");
  for (const i of [0, 2]) {
    const sides = await reels
      .nth(i)
      .locator(".cell")
      .evaluateAll((cells) =>
        cells.slice(0, 3).map((cell) => cell.getAttribute("data-symbol")),
      );
    expect(sides).toEqual(["0", "7", "0"]);
  }
  await page.clock.runFor(plateEnd - flowerLanding - 1);
  await expect(plate).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(plate).toHaveCount(0);
  await page.keyboard.press("Space");
  await page.clock.runFor(flowerLanding + lightSpan - plateEnd - 1);
  await expect(frame).toHaveAttribute("data-reveal", "session");
  await page.clock.runFor(1);
  await expect(frame).toHaveAttribute("data-reveal", "release");
  await page.clock.runFor(releaseSpan - 1);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(plate).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(plate).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(frame).toHaveCount(0);
  expect(await read(page)).toEqual(spin);
}

for (const [phase, caption, left] of sections) {
  for (const [story, total, won, peak] of [
    ["count", 5, false, 4],
    ["answer", 2, true, 1],
    ["unison", 3, false, 2],
    ["unison", 6, true, 5],
  ] as const) {
    const script = stories[story];
    test(
      caption +
        "の" +
        script.rank +
        "・" +
        script.title +
        "の" +
        total +
        "G。初回だけ逆回転し、次レバーで" +
        (won ? "確定" : "失敗"),
      async ({ page }) => {
        const first = await hold(page, story, total, won, phase, peak);
        expect(first).toMatchObject({ phase, left });
        let previousLevel = 0;
        let previousZoom = 0;
        let closingArt = "";
        // While waiting for the next lever, the focus lines push in 1.1x.
        const checkFraming = async (settled = false, focus = 1) =>
          expect(await zoom(page, settled)).toBeCloseTo(
            previousZoom * focus,
            3,
          );
        await expect(page.locator("#hold")).toHaveCount(0);
        await expect(page.locator(".lcd")).not.toContainText("HOLD");
        const stage = page.locator(art);
        const speech = page.locator(".lyric");
        for (let n = 1; n <= total; n++) {
          await pull(page);
          if (n === 1) {
            await expect(stage).toBeHidden();
            await reverse(page);
          }
          await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
          await expect(page.locator(".spinning")).toHaveCount(3);
          await expect(stage).toHaveAttribute("data-story", story);
          const final = n === total;
          await expect(stage).toHaveAttribute(
            "data-step",
            final ? "final" : String(n),
          );
          await expect(stage.locator(":scope > b")).toHaveText(
            final ? "ラスト一音" : script.title,
          );
          await expect(stage).not.toContainText(
            /STチャンス|期待度|チャンスアップ|[0-9０-９%％★☆]/,
          );
          await expect(
            stage.locator(
              ".st-call,.st-rate,.st-progress,.st-steps,.st-task,progress,meter,[role=progressbar]",
            ),
          ).toHaveCount(0);
          await expect(stage.locator(".st-v")).toBeHidden();
          const picture = stage.locator(":scope > img.ready");
          const openingImage = new RegExp("/assets/st-" + story + "[.]jpg$");
          if (final) {
            await expect(picture).toHaveAttribute(
              "src",
              new RegExp("/assets/st-last-" + story + "[.]jpg$"),
            );
            closingArt = await picture.evaluate((node) =>
              node instanceof HTMLImageElement ? node.src : "",
            );
            expect(closingArt).toMatch(/[/]assets[/].+[.]jpg$/);
            await expect(stage.locator(".st-moment")).toHaveCount(0);
          } else await expect(picture).toHaveAttribute("src", openingImage);
          await expect
            .poll(() =>
              picture.evaluate(
                (img) =>
                  img instanceof HTMLImageElement && img.naturalWidth > 0,
              ),
            )
            .toBe(true);
          await expect(
            page.locator(phase === "st" ? ".st-scenes" : ".rush-scenes"),
          ).toHaveAttribute("data-state", "paused");
          const level = final ? peak : n;
          await rim(page, level);
          const framing = await zoom(page, true);
          if (level > previousLevel)
            expect(framing).toBeGreaterThan(previousZoom);
          else expect(framing).toBeCloseTo(previousZoom, 3);
          previousLevel = level;
          previousZoom = framing;
          const [lead, ...intro] = final ? script.final : script.build[n - 1];
          const lines = phase === "st" ? encoreSet : mainSet;
          const [line, answer] =
            phase === "intro" ? intro : lines.drum[story][final ? 5 : n - 1];
          await expect(speech).toContainText(line);
          await expect(speech.locator("b")).toHaveAttribute(
            "data-speaker",
            lead,
          );
          if (final && story === "unison") await checkDuo(page, ".lyric");
          for (const key of "12") {
            await stop(page, key);
            await checkFraming();
          }
          await expect(speech).toContainText(answer);
          if (final && story === "unison") await checkDuo(page, ".lyric");
          await expect(speech.locator("b")).toHaveAttribute(
            "data-speaker",
            lead === "M" ? "N" : "M",
          );
          await expect(
            page.locator(
              "#awardArt:visible,#failure:visible,#suspense:visible",
            ),
          ).toHaveCount(0);
          if (n === 3 && total >= 5) {
            await page.reload();
            await expect(stage).toHaveAttribute("data-step", "3");
            await expect(page.locator(".spinning")).toHaveCount(1);
            await expect(speech).toContainText(answer);
            await rim(page, 3);
            await checkFraming(true);
          }
          await stop(page, "3");
          await checkFraming();
          const s = await read(page);
          expect(s).toMatchObject({
            games: first.games + n,
            totalIn: first.totalIn + n * 3,
            totalOut: first.totalOut,
          });
          if (!final) {
            expect(s).toMatchObject({ phase, left });
            expect(s.hold).toMatchObject({ story, total, left: total - n });
            await expect(stage).toHaveAttribute("data-step", String(n));
          }
        }
        await expect(stage).toHaveAttribute("data-step", "suspense");
        await expect(page.locator("#suspense")).toContainText(script.question);
        if (story === "unison") await checkDuo(page, "#suspense");
        await rim(page, peak);
        await expect(stage.locator(":scope > b")).toHaveText("ラスト一音");
        await expect(page.locator(".st-moment,.st-last-cut")).toHaveCount(0);
        await expect(
          page.locator("#awardArt:visible,#failure:visible"),
        ).toHaveCount(0);
        await page.reload();
        await expect(stage).toHaveAttribute("data-step", "suspense");
        await rim(page, peak);
        await checkFraming(true, 1.1);
        if (story === "unison") await checkDuo(page, "#suspense");
        expect(
          await stage
            .locator(":scope > img.ready")
            .evaluate((el) => (el instanceof HTMLImageElement ? el.src : "")),
        ).toBe(closingArt);
        await pull(page);
        if (won) {
          await expect(page.locator(".light-guide")).toHaveAttribute(
            "data-tone",
            "rainbow",
          );
          await page.clock.fastForward(bonusLanding);
          await expect(page.locator(".frame")).toHaveAttribute(
            "data-glow",
            "rainbow",
          );
          await expect(page.locator(".light-guide")).toBeVisible();
          await page.clock.runFor(plateEnd - bonusLanding);
          await expect(page.locator(".light-guide")).toHaveCount(0);
          await expect(page.locator("#awardArt")).toBeHidden();
          await page.clock.runFor(bonusUnlock - plateEnd);
          await sharedNotice(page);
          await expect(stage.locator(".st-win")).toContainText(script.win);
        } else {
          await expect(
            page.locator(".frame[data-reveal],.light-guide"),
          ).toHaveCount(0);
          await expect(page.locator("#failure")).toContainText(script.miss);
          await expect(page.locator("#failure")).toHaveAttribute(
            "data-story",
            story,
          );
        }
        await rim(page, 0);
        await expect(page.locator(".spinning")).toHaveCount(3);
        const outcome = won
          ? stage.locator(".st-win")
          : page.locator("#failure");
        await stop(page, "1");
        await expect(page.locator(".spinning")).toHaveCount(2);
        await expect(outcome).toBeVisible();
        await stop(page, "32");
        await expect(outcome).toBeVisible();
        const held = await read(page);
        await page.reload();
        await expect(outcome).toContainText(won ? script.win : script.miss);
        await expect(outcome).toBeVisible();
        await expect(
          page.locator(".light-guide,.frame[data-reveal]"),
        ).toHaveCount(0);
        expect((await read(page)).games).toBe(held.games);
        if (won) await sharedNotice(page);
        await pull(page);
        await expect(outcome).toBeHidden();
        if (won) {
          await expect(page.locator("#awardArt")).toBeHidden();
          const judge = page.locator("#judgeView[data-step=live]");
          await expect(judge).toBeVisible();
          await expect(judge.locator(".judge-title")).toHaveText("LIVE JUDGE");
          expect((await read(page)).judge?.kind).toBeUndefined();
        }
        await expect(page.locator(".spinning")).toHaveCount(3);
        await stop(page, "3");
        await expect(page.locator(".spinning")).toHaveCount(2);
      },
    );
  }

  test(
    caption +
      "のV対応の強セッション目は第3停止で金V、逆回転は次レバーの初回だけ",
    async ({ page }) => {
      await forceDetails(page, "at", { phase });
      await pull(page);
      await opened(page);
      await stop(page);
      await page.reload();
      await forceNext(page, "strong");
      // A fraction of .9 inside the V cell selects the rainbow, a 6G story.
      await page.evaluate(() => {
        Math.random = () => 0.99999;
      });
      await pull(page);
      await opened(page);
      await page.evaluate(() => {
        Math.random = () => 0.98;
      });
      await stop(page, "12");
      const stamp = page.locator("#stStory[data-step=v] .st-v");
      await expect(stamp).toBeHidden();
      await stop(page, "3");
      await expect(stamp).toBeVisible();
      await expect(stamp).toContainText("V確定");
      await rim(page, 0);
      const held = await read(page);
      expect(held.hold).toMatchObject({ story: "unison", guaranteed: true });
      expect(held.verdict).toBeNull();
      await page.reload();
      await expect(stamp).toBeVisible();
      await pull(page);
      await expect(stamp).toBeVisible();
      await reverse(page);
      await expect(
        page.locator("#stStory[data-step='1'][data-v] > b"),
      ).toHaveText(stories.unison.title);
      await expect(page.locator("#stStory .st-rate")).toHaveCount(0);
      await rim(page, 1);
      expect(held.hold).toMatchObject({ total: 6, left: 6, peak: 5 });
      for (let turn = 2; turn <= 6; turn++) {
        await stop(page);
        await pull(page);
        await expect(page.locator(".frame[data-chance]")).toHaveCount(0);
        await expect(page.locator(".spinning")).toHaveCount(3);
        await expect(page.locator(art)).toHaveAttribute(
          "data-step",
          turn === 6 ? "final" : String(turn),
        );
        await expect(page.locator(art)).toHaveAttribute("data-v", "");
        await rim(page, Math.min(turn, 5));
      }
      await stop(page);
      await expect(page.locator("#suspense")).toBeVisible();
      await rim(page, 5);
      expect((await read(page)).verdict).toMatchObject({
        won: true,
        kind: "judge",
      });
    },
  );
}
for (const action of [
  "軽量で連打",
  "逆回転中に再読込",
  "演出オフ",
  "動き抑制",
]) {
  test(
    "ST4Gの初回に" + action + "。MAX BETとレバー1回分の抽選を保持",
    async ({ page }) => {
      const before = await hold(page, "answer", 4, false);
      if (action === "動き抑制")
        await page.emulateMedia({ reducedMotion: "reduce" });
      await page.click("#menu");
      await page.check("#manualBet");
      if (action === "軽量で連打")
        await page.selectOption("#moviesMode", "major");
      if (action === "演出オフ") await page.selectOption("#moviesMode", "off");
      await page.click("#ok");
      await pull(page);
      const paid = await read(page);
      expect(paid.coins).toBe(before.coins - 3);
      expect(paid.spin).toBeNull();
      await expect(page.locator(art)).toBeHidden();
      await expect(page.locator(".frame[data-chance]")).toHaveCount(0);
      await pull(page);
      const accepted = await read(page);
      if (action === "逆回転中に再読込" || action === "軽量で連打") {
        await expect(page.locator(".frame[data-chance]")).toHaveCount(1);
        if (action === "逆回転中に再読込") await page.reload();
        else {
          await pull(page);
          await expect(
            page.locator(".light-guide[data-light][data-tone=silver]"),
          ).toHaveCount(1);
          await finishReveal(page, "paused");
        }
      }
      await expect(
        page.locator(".frame[data-reveal],.light-guide"),
      ).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(3);
      await expect(page.locator(art)).toHaveAttribute("data-step", "1");
      await rim(page, 1);
      const resumed = await read(page);
      expect(resumed.spin).toEqual(accepted.spin);
      expect(resumed.coins).toBe(paid.coins);
      await stop(page);
      expect(await read(page)).toMatchObject({
        games: before.games + 1,
        totalIn: before.totalIn + 3,
        totalOut: before.totalOut,
        hold: { story: "answer", left: 3, total: 4 },
      });
    },
  );
}
