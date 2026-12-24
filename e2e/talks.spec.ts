import type { Locator, Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { parkCall } from "../src/night-park.ts";
import { practiceBeat, talks } from "../src/talks.ts";
import { choose, openDebug, openTalk } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { fixTalks, talkRolls } from "./talks.ts";

const lyric = ".lcd > .lyric";
const shot = ".lcd > #cueShot";
const aside = ".lcd > #aside";
const lever = (page: Page) => page.keyboard.press("Space");
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);

async function open(page: Page, patch: Partial<GameState> = {}) {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.evaluate(
    (s) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false, levels: {} }),
      ),
    {
      ...initial({ place: "diner", remaining: 40, pending: false }),
      games: 9,
      since: 9,
      ...patch,
    },
  );
  await page.reload();
  // The keys already work while the fonts load. A lever pulled before the
  // first paint counts as a restored picture, which never leans in.
  await expect(page.locator("#startupLoading")).toHaveCount(0);
}
async function line(page: Page, actor: string, text: string, art?: string) {
  await expect(page.locator(lyric)).toHaveText(text);
  await expect(page.locator(lyric)).toHaveAttribute("data-actor", actor);
  if (art) await expect(page.locator(shot)).toHaveAttribute("data-art", art);
  else await expect(page.locator(shot)).toHaveCount(0);
}
const quiet = (page: Page) =>
  page.locator(".lcd").evaluate((lcd) => {
    const { length } = lcd.querySelectorAll(
      "#cueShot[data-arrive], #aside[data-arrive]",
    );
    const moving = [
      ...lcd.querySelectorAll("#cueShot, #aside, .lyric"),
    ].flatMap((el) => el.getAnimations({ subtree: true }));
    return length + moving.length;
  });

// The computed style says "paused" before the pause takes hold on a later
// frame, and the pan still advances until then. Read where it comes to rest.
const heldAt = (deck: Locator) =>
  deck.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.ready));
    const { x, y } = el.getBoundingClientRect();
    const lcd = el.parentElement!.getBoundingClientRect();
    return [x - lcd.x, y - lcd.y];
  });
// Firefox settles a paused pan by up to a twentieth of a pixel later on.
async function expectHeld(deck: Locator, place: number[]) {
  const now = await heldAt(deck);
  for (const i of [0, 1]) expect(Math.abs(now[i] - place[i])).toBeLessThan(0.1);
}
// How close a picture has come, the push and the slow lean together.
const closeness = (photo: Locator) =>
  photo.evaluate((el) => {
    const { transform, scale } = getComputedStyle(el);
    return new DOMMatrix(transform).a * Number(scale);
  });

test("ポテト泥棒は本番のレバーで選ばれ、停止ごとに台詞と2枚の絵が進む。どの段階の再読込も同じ画面", async ({
  page,
}) => {
  await fixTalks(page, talkRolls("diner.potato"));
  await open(page);
  await lever(page);
  const steps = [
    ["M", "ナギ、ちょっとあっち見て！", "potato-reach"],
    ["N", "……。", "potato-reach"],
    ["M", "……。", "potato-caught"],
    ["N", "普通に一個ちょうだいって言えば？", "potato-caught"],
  ] as const;
  for (const [n, step] of steps.entries()) {
    if (n) await page.keyboard.press(String(n));
    await line(page, step[0], step[1], step[2]);
    const { talk, ...rest } = { ...(await saved(page)).spin };
    if (n < 3) expect(talk).toEqual({ id: "diner.potato" });
    else expect(rest).toEqual({});
    const { talks: history } = await saved(page);
    expect(history).toEqual({ recent: ["diner.potato"], last: 9 });
    await page.reload();
    await line(page, step[0], step[1], step[2]);
    expect(await quiet(page)).toBe(0);
    expect((await saved(page)).talks).toEqual(history);
  }
  await expect(page.locator(aside)).toBeEmpty();
  await page.keyboard.press("b");
  await line(page, "N", steps[3][1], "potato-caught");
  await lever(page);
  await line(page, "", "");
});

test("別オチのひと言は追加操作なしで出て、再読込では動かず、次のレバーですぐに片付く", async ({
  page,
}) => {
  await fixTalks(page, talkRolls("diner.potato", 0.9));
  await open(page);
  await lever(page);
  expect((await saved(page)).spin?.talk).toEqual({
    id: "diner.potato",
    ending: "all",
  });
  for (const key of "123") await page.keyboard.press(key);
  await line(page, "N", "……もう全部食べていいよ。", "potato-caught");
  await expect(page.locator(aside)).toHaveText("やったー！");
  await page.reload();
  await expect(page.locator(aside)).toHaveText("やったー！");
  expect(await quiet(page)).toBe(0);
  await page.keyboard.press("b");
  await lever(page);
  await line(page, "", "");
  await expect(page.locator(aside)).toBeEmpty();
});

test("逆ポテト泥棒と、ライブで拾い直すポテトは、同じ操作で出て再読込でも同じ", async ({
  page,
}) => {
  const turn = talks.get("diner.potato-turn")!;
  await fixTalks(page, talkRolls(turn.id));
  await open(page);
  await lever(page);
  for (const [n, beat] of turn.turns[0].entries()) {
    if (n) await page.keyboard.press(String(n));
    await line(page, beat.speaker, beat.text, beat.art);
    await page.reload();
    await line(page, beat.speaker, beat.text, beat.art);
  }
  // The live calls are rehearsed on a copy of the cabinet.
  const before = await saved(page);
  const call = talks.get("live.fries")!;
  await openTalk(page, call.id);
  await page.click("#stepTalk");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const [n, beat] of call.turns[0].entries()) {
    if (n) await page.keyboard.press(String(n));
    await expect(page.locator(".spinning")).toHaveCount(3 - n);
    await expect(page.locator(lyric)).toHaveText(beat.text);
  }
  expect(await saved(page)).toEqual(before);
});

test("早打ちでは最後の台詞だけを残し、遅れて届いた絵を次のゲームに出さない", async ({
  page,
}) => {
  let deliver!: () => void;
  const pending = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  await page.route("**/assets/talk-potato-*.jpg", async (route) => {
    await pending;
    await route.continue();
  });
  await fixTalks(page, talkRolls("diner.potato"));
  try {
    await open(page);
    await page.evaluate(() => {
      for (const code of ["Space", "Digit3", "Digit2", "Digit1"]) {
        const key = code === "Space" ? " " : code.slice(5);
        for (const type of ["keydown", "keyup"])
          document.dispatchEvent(
            new KeyboardEvent(type, { key, code, bubbles: true }),
          );
      }
    });
    await expect(page.locator(".spinning")).toHaveCount(0);
    await line(page, "N", "普通に一個ちょうだいって言えば？");
    await page.keyboard.press("b");
    await lever(page);
    await line(page, "", "");
  } finally {
    deliver();
  }
  await page.evaluate(async () => {
    for (const name of ["reach", "caught"]) {
      const late = new Image();
      late.src = new URL(
        "assets/talk-potato-" + name + ".jpg",
        document.baseURI,
      ).href;
      await late.decode();
    }
  });
  await line(page, "", "");
});

test("デバッグの会話再生は台の保存内容を変えず、停止ごとの確認・通常速度・予約が同じ台詞になる", async ({
  page,
}) => {
  await open(page, { games: 40, since: 40 });
  await page.clock.install();
  const words = "ナギ、ちょっとあっち見て";
  const before = await saved(page);
  await openTalk(page, words);
  await expect(page.locator("#talkLines li")).toHaveCount(4);
  await choose(page, "talkEnding", "all");
  await expect(page.locator("#talkLines")).toContainText("やったー！");
  await page.click("#stepTalk");
  await page.clock.runFor(1200);
  await line(page, "M", "ナギ、ちょっとあっち見て！", "potato-reach");
  for (const key of "123") await page.keyboard.press(key);
  await line(page, "N", "……もう全部食べていいよ。", "potato-caught");
  expect(await saved(page)).toEqual(before);
  if (!(await page.locator("#debugPanel").isVisible())) await openDebug(page);
  await page.click("#endPreview");
  await line(page, "", "");
  await expect(page.locator("#count")).toHaveText("40 G");
  await openTalk(page, words);
  await choose(page, "talkEnding", "all");
  // The playback ends by itself. Hold the clock on its last line, so that it is
  // still there to stop.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.click("#playTalk");
  for (const text of [
    "ナギ、ちょっとあっち見て！",
    "……。",
    "……。",
    "……もう全部食べていいよ。",
  ]) {
    await page.clock.runFor(1100);
    await expect(page.locator(lyric)).toHaveText(text);
  }
  expect(await saved(page)).toEqual(before);
  await openDebug(page);
  await page.click("#endPreview");
  await page.clock.resume();
  await openTalk(page, words);
  await choose(page, "talkEnding", "all");
  await page.click("#reserveTalk");
  await lever(page);
  await line(page, "M", "ナギ、ちょっとあっち見て！", "potato-reach");
  for (const key of "123") await page.keyboard.press(key);
  await line(page, "N", "……もう全部食べていいよ。", "potato-caught");
  // A reserved talk stays out of the player's own history.
  expect((await saved(page)).talks?.recent ?? []).not.toContain("diner.potato");
});

test("デバッグで練習へ進む会話も選べ、第3停止の返事と絵を保ったまま次のレバーで練習が始まる", async ({
  page,
}) => {
  await open(page, { games: 40, since: 40 });
  const before = await saved(page);
  const lines = page.locator("#talkLines li");
  for (const [id, route, turn] of [
    ["diner.fries", "practice", 0],
    ["diner.rare.receipt", "practice2", 1],
    ["studio.cat", "practice", 0],
    ["daily.key.nagi", "practice", 0],
  ] as const) {
    const call = practiceBeat(id, turn)!;
    await openTalk(page, id);
    await choose(page, "talkEnding", route);
    await expect(lines).toHaveCount(4);
    await expect(lines.last()).toContainText(call.text);
    if (call.art) await expect(lines.last()).toContainText(`［${call.art}］`);
    await page.click("#stepTalk");
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const key of "123") await page.keyboard.press(key);
    await line(page, call.speaker, call.text, call.art);
    expect(await saved(page)).toEqual(before);
    await openDebug(page);
    await page.click("#endPreview");
    await line(page, "", "");
  }
  const call = practiceBeat("daily.key.nagi")!;
  await openTalk(page, "daily.key.nagi");
  await choose(page, "talkEnding", "practice");
  await page.click("#reserveTalk");
  await lever(page);
  for (const key of "123") await page.keyboard.press(key);
  await line(page, call.speaker, call.text, call.art);
  await page.reload();
  await line(page, call.speaker, call.text, call.art);
  expect(await quiet(page)).toBe(0);
  await expect(page.locator("#practiceBoard")).toBeHidden();
  await lever(page);
  await line(page, "", "");
  await expect(page.locator("#practiceBoard")).toBeVisible();
});

test("全台詞と短いひと言が320・390pxの液晶と吹き出しに1行で収まる", async ({
  page,
}, info) => {
  await fixTalks(page, talkRolls("diner.potato", 0.9));
  await open(page);
  await lever(page);
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator(aside)).toHaveText("やったー！");
  // The bubble slides in from past its margin. Measure it where it rests.
  await page.locator(lyric + ", " + aside).evaluateAll((boxes) => {
    for (const box of boxes)
      for (const slide of box.getAnimations({ subtree: true })) slide.finish();
  });
  const beats = [...talks.values()].flatMap(({ id, turns, endings }) => [
    ...turns.flat(),
    ...endings.map(({ beat }) => beat),
    // The third stop can lead to practice instead.
    ...turns.map((_, turn) => practiceBeat(id, turn)!),
  ]);
  for (const tone of ["normal", "red"] as const)
    for (let n = 0; n < 8; n++)
      beats.push(parkCall({ quiet: false, tone, line: n, turn: 1 }));
  const lines = [...new Set(beats.map(({ text }) => text))];
  const pictured = beats.flatMap(({ art, text }) =>
    art && text ? [[art, text] as const] : [],
  );
  const asides = [...new Set(beats.flatMap(({ aside: a }) => a?.text ?? []))];
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate(() => document.fonts.ready);
    const wrong = await page.evaluate(
      ([talkLines, quick]) => {
        const lcd = document.querySelector<HTMLElement>(".lcd")!;
        const frame = lcd.getBoundingClientRect();
        const bad: string[] = [];
        for (const [selector, texts] of [
          [".lcd > .lyric", talkLines],
          [".lcd > #aside", quick],
        ] as const) {
          const box = lcd.querySelector<HTMLElement>(selector)!;
          const words = box.lastChild;
          if (!(words instanceof Text)) return ["no text: " + selector];
          const range = document.createRange();
          for (const text of texts) {
            words.data = text;
            const outer = box.getBoundingClientRect();
            const icon = box
              .querySelector("[data-speaker]")!
              .getBoundingClientRect();
            range.selectNodeContents(words);
            const inner = range.getBoundingClientRect();
            const rows = new Set(
              [...range.getClientRects()].map(({ top }) => Math.round(top)),
            );
            if (
              (selector === ".lcd > #aside"
                ? icon.left < outer.right || icon.right > frame.right
                : icon.right > outer.left || icon.left < frame.left) ||
              outer.left < frame.left ||
              outer.right > frame.right ||
              outer.bottom > frame.bottom ||
              inner.left < outer.left ||
              inner.right > outer.right + 0.5 ||
              rows.size > 1
            )
              bad.push(rows.size + " " + text);
          }
        }
        return bad;
      },
      [lines, asides] as const,
    );
    expect(wrong, String(width)).toEqual([]);
    // Pictures and backgrounds that move the bubble keep it on one line too.
    const moved = await page.evaluate(
      ([cuts, talkLines]) => {
        const lcd = document.querySelector<HTMLElement>(".lcd")!;
        const main = document.querySelector("main")!;
        const box = lcd.querySelector<HTMLElement>(".lyric")!;
        const words = box.lastChild;
        if (!(words instanceof Text)) return ["no text: .lyric"];
        const { lineArt } = lcd.dataset;
        const { outingNext } = main.dataset;
        const said = words.data;
        const frame = lcd.getBoundingClientRect();
        const range = document.createRange();
        const bad: string[] = [];
        const check = (place: string, text: string) => {
          words.data = text;
          range.selectNodeContents(words);
          const rows = new Set(
            [...range.getClientRects()].map(({ top }) => Math.round(top)),
          );
          const face = box
            .querySelector("[data-speaker]")!
            .getBoundingClientRect();
          const bubble = box.getBoundingClientRect();
          const right = ["instruments-price", "duo-picks", "drinks"].includes(
            place,
          );
          if (
            rows.size > 1 ||
            Math.min(face.left, bubble.left) < frame.left ||
            Math.max(face.right, bubble.right) > frame.right ||
            (right ? face.left < bubble.right : face.right > bubble.left)
          )
            bad.push([place, rows.size, text].join(" "));
        };
        for (const [name, text] of cuts) {
          lcd.dataset.lineArt = name;
          check(name, text);
        }
        delete lcd.dataset.lineArt;
        for (const view of ["locker", "prizes", "drinks", "turntable"]) {
          main.dataset.outingNext = view;
          for (const text of talkLines) check(view, text);
        }
        if (outingNext) main.dataset.outingNext = outingNext;
        else delete main.dataset.outingNext;
        if (lineArt) lcd.dataset.lineArt = lineArt;
        words.data = said;
        return bad;
      },
      [pictured, lines] as const,
    );
    expect(moved, String(width)).toEqual([]);
    await page
      .locator(".lcd")
      .screenshot({ path: info.outputPath("longest-" + width + ".png") });
  }
});

const outing = {
  place: "outing",
  remaining: 40,
  pending: false,
  outing: { art: "bench", next: [], remaining: 10 },
} satisfies GameState["daily"];

for (const [roll, ending, photo] of [
  [0, "通常", 2],
  [0.7, "keep", 2],
  [0.99, "together", 3],
] as const) {
  test(`休日の自撮りは第2停止で撮り直し、${ending}の写真をBETと復元でも保つ`, async ({
    page,
  }) => {
    await fixTalks(page, talkRolls("outing.selfie", roll, "bench"));
    await open(page, { daily: outing });
    await lever(page);
    const frame = page.locator(shot);
    await expect(frame).toHaveAttribute("data-art", "outing-selfie-1");
    const push = await frame
      .locator("img")
      .evaluateHandle((el) => el.getAnimations()[0]);
    await page.keyboard.press("1");
    expect(
      await frame
        .locator("img")
        .evaluate((el, a) => el.getAnimations().includes(a), push),
    ).toBe(true);
    await frame.locator("img").evaluate((el) => {
      for (const a of el.getAnimations()) a.pause();
    });
    const reached = await closeness(frame.locator("img"));
    await page.keyboard.press("2");
    await expect(frame).toHaveAttribute("data-art", "outing-selfie-2");
    // No second push. It takes over at the same distance and leans on.
    await expect(frame.locator("img")).toHaveCSS("animation-name", "lean-on");
    const [from, to] = await frame.locator("img").evaluate((el) => {
      const [lean] = el.getAnimations();
      const time = lean.currentTime;
      lean.pause();
      const scales = [0, 12600].map((t) => {
        lean.currentTime = t;
        const { transform, scale } = getComputedStyle(el);
        return new DOMMatrix(transform).a * Number(scale);
      });
      lean.currentTime = time;
      lean.play();
      return scales;
    });
    expect(from).toBeCloseTo(Math.max(1.08, reached), 3);
    expect(to).toBeGreaterThan(from);
    await page.keyboard.press("3");
    const art = "outing-selfie-" + photo;
    await expect(frame).toHaveAttribute("data-art", art);
    await page.keyboard.press("b");
    await expect(frame).toHaveAttribute("data-art", art);
    await page.reload();
    await expect(frame).toHaveAttribute("data-art", art);
    expect(await quiet(page)).toBe(0);
    await expect(frame.locator("img")).toHaveCSS(
      "transform",
      "matrix(1.08, 0, 0, 1.08, 0, 0)",
    );
    // Restored at the end of the lean, without playing it again.
    await expect(frame.locator("img")).toHaveCSS("scale", "1.055");
    await expect(page.locator("#backdrop")).toHaveCSS(
      "animation-play-state",
      "paused",
    );
  });
}

test("休日の寄りを途中で止めて戻し、同じ横移動を再開する", async ({ page }) => {
  await fixTalks(page, talkRolls("outing.sunglasses", 0, "bench"));
  await open(page, { daily: outing });
  const deck = page.locator("#backdrop");
  const pan = await deck.evaluateHandle((el) => el.getAnimations()[0]);
  await lever(page);
  const photo = page.locator(shot + " > img");
  await expect(deck).toHaveCSS("animation-play-state", "paused");
  const place = await heldAt(deck);
  const scales = await photo.evaluate((el) => {
    const moves = el.getAnimations();
    for (const a of moves) a.pause();
    return [0, 90, 240, 580, 6000, 12600, 300].map((t) => {
      for (const a of moves) a.currentTime = t;
      const { transform, scale } = getComputedStyle(el);
      return new DOMMatrix(transform).a * Number(scale);
    });
  });
  expect(scales[0]).toBe(1);
  expect(scales[1]).toBeGreaterThan(scales[0]);
  expect(scales[2]).toBeGreaterThan(scales[1]);
  expect(scales[3]).toBeGreaterThan(scales[2]);
  // The slow lean goes on after the push has settled.
  expect(scales[4]).toBeGreaterThan(scales[3] + 0.02);
  expect(scales[5]).toBeGreaterThan(scales[4]);
  for (const key of "123") await page.keyboard.press(key);
  // The picture dissolves in 210ms, which a busy page can spend before the
  // next read arrives. Hold it in the very task that lets it go.
  await page.locator(".lcd").evaluate((lcd) => {
    new MutationObserver((_, watch) => {
      const frame = lcd.querySelector(".cue-shot-leaving");
      if (!frame) return;
      frame.getAnimations()[0].pause();
      watch.disconnect();
    }).observe(lcd, { attributeFilter: ["class"], subtree: true });
  });
  await lever(page);
  const leaving = page.locator(".cue-shot-leaving");
  const held = await leaving.evaluate((el) => {
    const [a] = el.getAnimations();
    return [0, 100, 200].map((t) => {
      a.currentTime = t;
      const { transform, scale } = getComputedStyle(el.querySelector("img")!);
      return new DOMMatrix(transform).a * Number(scale);
    });
  });
  for (const scale of held) expect(scale).toBeCloseTo(scales[6], 4);
  await expectHeld(deck, place);
  await leaving.evaluate((el) => el.getAnimations()[0].finish());
  await expect(deck).toHaveCSS("animation-play-state", "running, running");
  expect(
    await deck.evaluate((el, a) => el.getAnimations().includes(a), pan),
  ).toBe(true);
});

test("次の写真が欠けても前の写真を残し、次のゲームで横移動を解放する", async ({
  page,
}) => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  await page.route("**/talk-outing-selfie-2.jpg", async (route) => {
    await promise;
    await route.abort();
  });
  await fixTalks(page, talkRolls("outing.selfie", 0, "bench"));
  await open(page, { daily: outing });
  await lever(page);
  await expect(page.locator(shot)).toHaveAttribute(
    "data-art",
    "outing-selfie-1",
  );
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  await expect(page.locator(".cue-shot-under")).toHaveAttribute(
    "data-art",
    "outing-selfie-1",
  );
  await expect(page.locator("#backdrop")).toHaveCSS(
    "animation-play-state",
    "paused",
  );
  const failure = page.waitForEvent("requestfailed", (req) =>
    req.url().endsWith("talk-outing-selfie-2.jpg"),
  );
  resolve();
  await failure;
  await page.keyboard.press("3");
  await expect(page.locator(".cue-shot-under")).toHaveAttribute(
    "data-art",
    "outing-selfie-1",
  );
  await lever(page);
  await expect(page.locator("[data-outing-shot]")).toHaveCount(0);
  await expect(page.locator("#backdrop")).toHaveCSS(
    "animation-play-state",
    "running, running",
  );
});

test("帽子の別オチでもメニューとタブ復帰で背景の位置を保つ", async ({
  page,
}) => {
  await fixTalks(page, talkRolls("outing.hat-shop", 0.99, "bench"));
  await open(page, { daily: outing });
  await lever(page);
  const deck = page.locator("#backdrop");
  const frame = page.locator(shot);
  await expect(frame).toHaveAttribute("data-art", "outing-hats");
  await expect(deck).toHaveCSS("animation-play-state", "paused");
  const place = await heldAt(deck);
  await page.click("#menu");
  await expect(frame.locator("img")).toHaveCSS(
    "animation-play-state",
    "paused",
  );
  await page.click("#ok");
  for (const hidden of [true, false]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await expect(deck).toHaveCSS("animation-play-state", "paused");
    await expectHeld(deck, place);
  }
  for (const key of "123") await page.keyboard.press(key);
  await line(page, "N", "……二つなら、いいかな。", "outing-hats");
});
