import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import type { ParkTone } from "../src/engine/park.ts";
import { placeTalk, startTalk } from "../src/debug/talk-stage.ts";
import { type Expression, type Player, moods } from "../src/expression.ts";
import { closingReply, keepReply } from "../src/play-lines.ts";
import { talks } from "../src/talks.ts";
import { fixTalkDraw } from "../test/support.ts";
import { test, expect } from "./fixtures.ts";

const box = ".lcd > .lyric";
const face = box + " [data-expression]";

function park(tone: ParkTone, line: number) {
  const s = initial();
  expect(
    start(s, "park", () => (line + 0.5) / 8, {
      gate: 101,
      left: 16,
      destination: "normal",
      tone,
    }),
  ).toBe(true);
  return s;
}
function invitation(n: number) {
  // On a holiday the shared invitations come without their pictures.
  const daily = { place: "night", remaining: 40, pending: false } as const;
  const s = { ...initial(daily), games: 120, since: 50 };
  const pick = fixTalkDraw((n + 0.5) / 12);
  expect(start(s, "miss", () => 0.98)).toBe(true);
  pick.restore();
  return s;
}
// The first scripted line that asks for this face, played up to its stop.
function acted(player: Player, mood: Expression) {
  for (const { id, pool, turns } of talks.values()) {
    if (!pool.startsWith("daily.")) continue;
    const at = turns[0].findIndex(
      (beat) => beat.speaker === player && beat.mood === mood,
    );
    if (at < 0) continue;
    const s = initial();
    placeTalk(s, id);
    expect(startTalk(s, { id }, () => 0.98)).toBe(true);
    for (let reel = 0; reel < Math.min(at, 2); reel++) stop(s, reel);
    if (at < 3) return s;
    const reply = closingReply(s);
    stop(s, 2);
    keepReply(s, reply);
    return s;
  }
  throw new Error("No line shows " + player + " " + mood);
}
async function load(page: Page, s: GameState) {
  await page.evaluate((state) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s: state, levels: {}, sound: false }),
    );
  }, s);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(face)).toBeVisible();
}

test("二人の12表情を各シートから切り出し、320幅の窓にも収める", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const rows: [Expression, "M" | "N" | "MN", GameState][] = [
    ["talk", "M", park("normal", 0)],
    ["talk", "N", park("normal", 1)],
    ["joy", "MN", park("special", 1)],
  ];
  for (const mood of moods)
    if (mood !== "talk")
      for (const name of ["M", "N"] as const)
        rows.push([mood, name, acted(name, mood)]);
  for (const [mood, name, state] of rows) {
    const cell = moods.indexOf(mood);
    const x = ((cell % 4) + 0.5) / 4;
    const y = (Math.floor(cell / 4) + 0.5) / 3;
    await load(page, state);
    const faces = page.locator(face);
    await expect(faces).toHaveAttribute("data-expression", mood);
    await expect(faces).toHaveAttribute("data-speaker", name);
    await expect(faces.locator("[data-sheet]")).toHaveCount(name.length);
    for (const actor of name) {
      const icon = faces.locator('[data-player="' + actor + '"] img');
      await expect(icon).toHaveAttribute(
        "alt",
        actor === "M" ? "めるちゃも" : "ナギ",
      );
      await expect(icon).toHaveAttribute(
        "src",
        new RegExp("faces-" + actor.toLowerCase() + "[.]jpg$"),
      );
      const crop = await icon.evaluate(async (el: HTMLImageElement) => {
        await el.decode();
        const lcd = el.closest(".lcd")!.getBoundingClientRect();
        const frame = el.parentElement!.getBoundingClientRect();
        const img = el.getBoundingClientRect();
        return {
          zoom: img.width / (2 * frame.width),
          x: (frame.left + frame.width / 2 - img.left) / img.width,
          y: (frame.top + frame.height / 2 - img.top) / img.height,
          inside:
            frame.left >= lcd.left &&
            frame.top >= lcd.top &&
            frame.right <= lcd.right &&
            frame.bottom <= lcd.bottom,
        };
      });
      expect(crop.zoom).toBeCloseTo(2.46, 2);
      expect(crop.x).toBeCloseTo(x, 2);
      expect(crop.y).toBeCloseTo(y, 2);
      expect(crop.inside).toBe(true);
    }
    await page
      .locator(".lcd")
      .screenshot({ path: info.outputPath(name + "-" + mood + ".png") });
  }
});

test("初回のシートが遅れて届いても第1停止の今の顔だけを差し替える。更新や再読込で再演しない", async ({
  page,
}) => {
  await page.goto("/");
  let resume!: () => void;
  const wait = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/assets/faces-m.jpg", async (route) => {
    await wait;
    await route.continue();
  });
  try {
    await load(page, park("red", 0));
    const actor = page.locator(face);
    await expect(actor).toHaveAttribute("data-expression", "focus");
    await expect(actor.locator("img")).toHaveAttribute(
      "src",
      /st-unison[.]jpg/,
    );
    await page.keyboard.press("1");
    await expect(actor).toHaveAttribute("data-expression", "talk");
    const current = await actor.elementHandle();
    const line = await page.locator(box).innerText();
    resume();
    await expect(actor.locator("img[data-sheet]")).toHaveCount(1);
    await expect(page.locator(box)).toHaveText(line);
    expect(await current.evaluate((el) => el.isConnected)).toBe(true);
    await page.keyboard.press("3");
    await expect(actor).toHaveAttribute("data-speaker", "N");
    const reply = await page.locator(box).innerText();
    await page.reload();
    await expect(page.locator(box)).toHaveText(reply);
    expect(
      await actor.evaluate((el) => el.getAnimations({ subtree: true }).length),
    ).toBe(0);
    await page.keyboard.press("2");
    await expect(page.locator(box)).toHaveText(reply);
  } finally {
    resume();
  }
});
test("顔シートが開けないときはウィンクを繰り返さず、既存の4表情から選ぶ", async ({
  page,
}) => {
  await page.route("**/assets/faces-*.jpg", (route) => route.abort());
  await page.goto("/");
  for (const [state, files] of [
    [park("normal", 1), ["session-entry"]],
    [park("red", 0), ["st-unison"]],
    [invitation(2), ["st-count"]],
    [invitation(3), ["rehearsal"]],
    [park("special", 1), ["cabinet", "cabinet"]],
  ] as const) {
    await load(page, state);
    const images = page.locator(face + " img");
    await expect(images).toHaveCount(files.length);
    for (const [i, file] of files.entries()) {
      await expect(images.nth(i)).toHaveAttribute(
        "src",
        new RegExp(file + "[.]jpg$"),
      );
      await images.nth(i).evaluate((img: HTMLImageElement) => img.decode());
    }
  }
});

declare global {
  interface Window {
    gestures: string[];
  }
}

// Observe real WAAPI calls rather than depending on a test runner catching
// the few frames during which both an entrance and a response are visible.
function observeGestures() {
  window.gestures = [];
  const root = Element.prototype;
  root.animate = new Proxy(Reflect.get(root, "animate"), {
    apply(fn, element: Element, args: Parameters<Element["animate"]>) {
      const animation: Animation = Reflect.apply(fn, element, args);
      if (animation.id === "speech-enter") window.gestures.push("entrance");
      if (animation.id === "speech-reaction") {
        const mood = element
          .closest("[data-expression]")
          ?.getAttribute("data-expression");
        const role = element.parentElement?.getAttribute("data-player");
        const frames = args[0];
        const turns =
          frames && !Array.isArray(frames) ? frames.transform : undefined;
        const turn = Array.isArray(turns) ? turns[1] : "";
        window.gestures.push([role, mood, turn].join("/"));
      }
      return animation;
    },
  });
}

test("話し続ける間は枠を保ち、心情の変化で内側だけを傾ける、寄せる、跳ねる", async ({
  page,
}) => {
  await page.addInitScript(observeGestures);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const events = () => page.evaluate(() => window.gestures);
  const image = page.locator(face + " img");
  const actor = page.locator(face);
  await load(page, invitation(0));
  const first = await image.elementHandle();
  for (const key of "123") {
    await page.keyboard.press(key);
    await expect(page.locator(box)).toHaveText("今日、ちょっと寄れる？");
    expect(await first.evaluate((el) => el.isConnected)).toBe(true);
    expect(await events()).toEqual([]);
  }
  await load(page, park("red", 6));
  const before = await image.elementHandle();
  await page.keyboard.press("1");
  await expect(actor).toHaveAttribute("data-expression", "joy");
  expect(await before.evaluate((el) => el.isConnected)).toBe(true);
  expect(await events()).toEqual([expect.stringMatching(/^M\/joy\/rotate/)]);
  await page.click("#menu");
  await page.click("#ok");
  await page.keyboard.press("2");
  await expect(actor).toHaveAttribute("data-expression", "focus");
  await page.keyboard.press("3");
  expect(await events()).toEqual([
    expect.stringMatching(/^M\/joy\/rotate/),
    expect.stringMatching(/^N\/focus\/.*scale/),
    "entrance",
  ]);
  await load(page, park("red", 7));
  for (const key of "123") await page.keyboard.press(key);
  expect(await events()).toEqual([
    expect.stringMatching(/^M\/surprise\/translateY\(-/),
    "entrance",
  ]);
  await load(page, park("special", 1));
  const pair = await actor.elementHandle();
  for (const key of "123") await page.keyboard.press(key);
  expect(await pair.evaluate((el) => el.isConnected)).toBe(true);
  expect(await events()).toEqual([
    expect.stringMatching(/^M\/focus\/.*scale/),
    expect.stringMatching(/^N\/focus\/.*scale/),
  ]);
});
