import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import type { Outing } from "../src/outing.ts";
import { forceNext, moveTo, openDebug, openTalk } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { pictureLoaded } from "./pictures.ts";
import { fixTalks } from "./talks.ts";

const layer = "#backdrop > .outing-view";
const waiting = { art: "street", next: ["window", "bench"], remaining: 0 };
const lever = (page: Page) => page.keyboard.press("Space");
async function stop(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);

async function load(
  page: Page,
  outing?: object,
  {
    remaining = 40,
    ...values
  }: Partial<GameState> & { remaining?: number } = {},
) {
  const s = {
    ...initial(),
    since: 160,
    at: 1,
    games: 160,
    // Nobody speaks for the next two games.
    talks: { recent: [], last: 160 },
    daily: { place: "outing", remaining, pending: false, outing },
    ...values,
  };
  await page.evaluate((state) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s: state, sound: false, levels: {} }),
    );
  }, s);
  // Some tests hold a picture back, which would also hold the load event.
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#games")).toHaveText("160");
}
// Jump a paused dissolve to a point in time, or to its end.
async function seek(page: Page, ms: number) {
  await page
    .locator(layer)
    .last()
    .evaluate((node, t) => {
      const [fade] = node.getAnimations();
      fade.currentTime = t;
    }, ms);
}
async function expectSettled(page: Page, art: Outing["art"], file: string) {
  await expect(page.locator("main")).toHaveAttribute("data-outing", art);
  await expect(page.locator("#backdrop")).toHaveCSS(
    "background-image",
    new RegExp(`/${file}[.]jpg`),
  );
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});

test("旧セーブは街歩きで再開し、B・Cは再読込で直接表示する", async ({
  page,
}) => {
  await load(page);
  await expectSettled(page, "street", "daily-outing");
  await expect(page.locator(layer)).toHaveCount(0);
  for (const art of ["street", "window", "bench"] as const) {
    const outing = {
      art,
      next: ["street", "window", "bench"].filter((id) => id !== art),
      remaining: 5,
    };
    await load(page, outing);
    expect((await saved(page)).daily.outing).toEqual(outing);
    await expectSettled(
      page,
      art,
      art === "street" ? "daily-outing" : "daily-outing-" + art,
    );
    await expect(page.locator(layer)).toHaveCount(0);
  }
});

test("新規入場は3枚のどれからでも始まり、場所の転換の下で直接見せる", async ({
  page,
}) => {
  for (const [index, art] of (
    ["street", "window", "bench"] as const
  ).entries()) {
    await load(page, undefined, {
      daily: { place: "night", remaining: 0, pending: true },
    });
    await page.evaluate((first) => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (values) => {
        if (values instanceof Uint32Array && values.length === 2) {
          values.set([2 ** 32 - 1, 2 ** 31]);
          return values;
        }
        if (values instanceof Uint32Array && values.length === 3) {
          values.set([((first + 0.5) / 3) * 2 ** 32, 0, 2 ** 31]);
          return values;
        }
        return random(values);
      };
    }, index);
    await lever(page);
    await expect(page.locator("#stage")).toHaveText("休日のおでかけ");
    await expectSettled(
      page,
      art,
      art === "street" ? "daily-outing" : "daily-outing-" + art,
    );
    await expect(page.locator(layer)).toHaveCount(0);
    expect((await saved(page)).daily.outing).toMatchObject({
      art,
      remaining: 12,
    });
  }
});

test("静かなレバーで旧絵の上に1.5秒で重ね、停止・BET・再読込で乱れない", async ({
  page,
}) => {
  await load(page, waiting);
  await pictureLoaded(page, "daily-outing-window");
  const deck = page.locator("#backdrop");
  const pan = await deck.evaluateHandle((node) => node.getAnimations()[0]);
  await lever(page);
  const view = page.locator(layer);
  await expect(view).toHaveAttribute("data-art", "window");
  expect((await saved(page)).daily.outing).toEqual({
    art: "window",
    next: ["bench"],
    remaining: 12,
  });
  const look = await view.evaluate((node) => {
    const [fade] = node.getAnimations();
    fade.pause();
    const frames = [0, 750, 1499].map((t) => {
      fade.currentTime = t;
      return Number(getComputedStyle(node).opacity);
    });
    const lcd = document.querySelector(".lcd")!;
    const box = node.getBoundingClientRect();
    const edge = lcd.getBoundingClientRect();
    return {
      frames,
      duration: fade.effect!.getComputedTiming().duration,
      covers: box.left <= edge.left && box.right >= edge.right,
      base: getComputedStyle(lcd).backgroundImage,
      cuts: lcd.querySelectorAll(".scene-cut").length,
      title: document.querySelector("#stage")!.getAnimations().length,
    };
  });
  expect(look.duration).toBe(1500);
  expect(look.frames[0]).toBe(0);
  expect(look.frames[1]).toBeGreaterThan(0.3);
  expect(look.frames[2]).toBeGreaterThan(0.99);
  expect(look.covers).toBe(true);
  // The old picture stays complete underneath until the end.
  expect(look.base).toMatch(/daily-outing[.]jpg/);
  expect(look.cuts).toBe(0);
  await stop(page);
  await lever(page);
  await expect(view).toHaveCount(1);
  expect(await view.evaluate((n) => n.getAnimations()[0].playState)).toBe(
    "paused",
  );
  await view.evaluate((node) => node.getAnimations()[0].finish());
  await expectSettled(page, "window", "daily-outing-window");
  // The camera never started over.
  expect(
    await deck.evaluate((n, a) => n.getAnimations().includes(a), pan),
  ).toBe(true);
  await stop(page, "1");
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expectSettled(page, "window", "daily-outing-window");
  await expect(view).toHaveCount(0);
});

test("絵が替わるときはカメラが跳ばず、次の絵の軌道へ3秒でなめらかに移る", async ({
  page,
}) => {
  await load(page, waiting);
  await pictureLoaded(page, "daily-outing-window");
  const deck = page.locator("#backdrop");
  // Hold the camera away from the centre, where the two paths differ most.
  const place = (held: boolean) =>
    deck.evaluate((node, hold) => {
      if (hold)
        for (const move of node.getAnimations()) {
          move.pause();
          move.currentTime = 11000;
        }
      const box = node.getBoundingClientRect();
      return [box.x, box.y];
    }, held);
  const before = await place(true);
  await lever(page);
  await expect(page.locator(layer)).toHaveAttribute("data-art", "window");
  const seekPath = (ms: number) =>
    page.locator(".lcd").evaluate((lcd, t) => {
      const eases = lcd
        .getAnimations()
        .filter((a) => a instanceof CSSTransition);
      for (const ease of eases) {
        ease.pause();
        ease.currentTime = t;
      }
      return eases.length;
    }, ms);
  expect(await seekPath(0)).toBe(5);
  const [x, y] = await place(false);
  expect(x).toBeCloseTo(before[0], 1);
  expect(y).toBeCloseTo(before[1], 1);
  await seekPath(1500);
  const middle = await place(false);
  await seekPath(2999);
  const after = await place(false);
  expect(after).not.toEqual(before);
  for (const i of [0, 1]) {
    const low = Math.min(before[i], after[i]);
    const high = Math.max(before[i], after[i]);
    expect(middle[i]).toBeGreaterThan(low);
    expect(middle[i]).toBeLessThan(high);
  }
});

test("転換の途中で次の絵が来ても、前の完了通知で新しい絵を消さない", async ({
  page,
}) => {
  await load(page, waiting);
  await pictureLoaded(page, "daily-outing-window");
  await pictureLoaded(page, "daily-outing-bench");
  await lever(page);
  await expect(page.locator(layer)).toHaveCount(1);
  await page.locator(layer).evaluate((node) => node.getAnimations()[0].pause());
  await stop(page);
  await openDebug(page, "place");
  await page.click("#turnOuting");
  await lever(page);
  await expect(page.locator(layer)).toHaveCount(2);
  await page
    .locator(layer)
    .last()
    .evaluate((node) => node.getAnimations()[0].pause());
  await page
    .locator(layer)
    .first()
    .evaluate((node) => node.getAnimations()[0].finish());
  await expect(page.locator("main")).toHaveAttribute("data-outing", "window");
  await expect(page.locator(layer)).toHaveCount(2);
  await page
    .locator(layer)
    .last()
    .evaluate((node) => node.getAnimations()[0].finish());
  await expectSettled(page, "bench", "daily-outing-bench");
  await expect(page.locator(layer)).toHaveCount(1);
});

test("メニューの間は転換も止まり、閉じた続きから終わる", async ({ page }) => {
  await load(page, waiting);
  await pictureLoaded(page, "daily-outing-window");
  await lever(page);
  const view = page.locator(layer);
  await expect(view).toHaveCount(1);
  await page.click("#menu");
  await expect(view).toHaveCSS("animation-play-state", "paused");
  await seek(page, 700);
  await page.click("#ok");
  await expect(view).toHaveCSS("animation-play-state", "running");
  await expectSettled(page, "window", "daily-outing-window");
});

test("画像の遅れで停止後に割り込まず、次の静かなレバーで替える", async ({
  page,
}) => {
  let deliver!: () => void;
  const held = new Promise<void>((resolve) => (deliver = resolve));
  await page.route("**/daily-outing-window.jpg", async (route) => {
    await held;
    await route.continue();
  });
  await load(page, waiting);
  await lever(page);
  expect((await saved(page)).daily.outing?.art).toBe("window");
  await stop(page, "1");
  deliver();
  await pictureLoaded(page, "daily-outing-window");
  await stop(page, "23");
  await expect(page.locator(layer)).toHaveCount(0);
  await expectSettled(page, "street", "daily-outing");
  await lever(page);
  await expect(page.locator(layer)).toHaveAttribute("data-art", "window");
});

test("読めない絵では今の絵を保ち、最初の絵なら街歩きに戻す。何度も取り直さない", async ({
  page,
}) => {
  let tries = 0;
  await page.route("**/daily-outing-window.jpg", async (route) => {
    tries++;
    await route.abort();
  });
  await load(page, waiting);
  for (let i = 0; i < 3; i++) {
    await lever(page);
    await stop(page);
  }
  await expect(page.locator("#games")).toHaveText("163");
  await expectSettled(page, "street", "daily-outing");
  await expect(page.locator(layer)).toHaveCount(0);
  expect(tries).toBeLessThanOrEqual(3);
  await load(page, { art: "window", next: ["bench"], remaining: 2 });
  await expectSettled(page, "street", "daily-outing");
  await lever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("場所を離れたら、遅れて届いた絵も転換の途中の絵も残さない", async ({
  page,
}) => {
  let deliver!: () => void;
  const held = new Promise<void>((resolve) => (deliver = resolve));
  await page.route("**/daily-outing-window.jpg", async (route) => {
    await held;
    await route.continue();
  });
  await load(page, waiting);
  await lever(page);
  await stop(page);
  await moveTo(page, "river", { art: "0" });
  await expect(page.locator("#stage")).toHaveText("河川敷");
  deliver();
  await pictureLoaded(page, "daily-outing-window");
  await expect(page.locator(layer)).toHaveCount(0);
  await expect(page.locator("main")).toHaveAttribute("data-outing", "grass");
  await expect(page.locator("#backdrop")).toHaveCSS(
    "background-image",
    /daily-river[.]jpg/,
  );
});

test("デバッグで絵を指定し、状態を見て、会話の後の静かなレバーで切り替える", async ({
  page,
}) => {
  await moveTo(page, "training-room");
  await openDebug(page, "place");
  await expect(page.locator("#outingStatus")).toHaveText(
    "秘密の特訓場にいます",
  );
  await expect(page.locator("#turnOuting")).toBeDisabled();
  for (const [art, title] of [
    ["window", "雑貨屋"],
    ["bench", "公園でクレープ"],
    ["street", "街歩き"],
  ] as const) {
    await moveTo(page, "outing", {
      art: String(["street", "window", "bench"].indexOf(art)),
    });
    await expect(page.locator("#outingStatus")).toContainText(
      `現在の絵：${title}（残り12G）`,
    );
    await expect(page.locator("main")).toHaveAttribute("data-outing", art);
    await openDebug(page, "place");
    await expect(page.locator('[data-visit="outing"]')).toHaveAttribute(
      "aria-current",
      "location",
    );
  }
  await page.click("#turnOuting");
  await expect(page.locator("#outingStatus")).toContainText("切替待ち");
  // The rare role speaks first. Its call and answer keep the picture.
  await forceNext(page, "cherry");
  for (let i = 0; i < 3; i++) {
    await lever(page);
    expect((await saved(page)).daily.outing).toMatchObject({
      art: "street",
      remaining: 0,
    });
    await expect(page.locator(`${layer}:not([data-art="street"])`)).toHaveCount(
      0,
    );
    await expect(page.locator("main")).toHaveAttribute("data-outing", "street");
    await stop(page);
  }
});

test("切替待ちでも専用の絵と会話を優先し、読み終えた後の静かなレバーで替える", async ({
  page,
}) => {
  await load(page, waiting);
  await pictureLoaded(page, "daily-outing-window");
  const before = await saved(page);
  await openTalk(page, "完璧に撮れた");
  await page.click("#stepTalk");
  const shot = page.locator("#cueShot");
  await expect(shot).toHaveAttribute("data-art", "outing-selfie-1");
  await stop(page);
  await openDebug(page);
  await page.click("#endPreview");
  // Leaving the rehearsal is not a new visit.
  expect(await saved(page)).toEqual(before);
  await expectSettled(page, "street", "daily-outing");
  await expect(page.locator(layer)).toHaveCount(0);
  await openTalk(page, "完璧に撮れた");
  await page.click("#reserveTalk");
  await lever(page);
  await expect(shot).toHaveAttribute("data-art", "outing-selfie-1");
  await stop(page);
  await expect(shot).toHaveAttribute("data-art", "outing-selfie-2");
  await expect(page.locator(layer)).toHaveCount(0);
  expect((await saved(page)).daily.outing).toEqual(waiting);
  // The next lever clears the drawing. The street may change from there.
  await expect
    .poll(async () => {
      await lever(page);
      await stop(page);
      return (await saved(page)).daily.outing?.art;
    })
    .toBe("window");
  await expect(shot).toHaveCount(0);
  await expectSettled(page, "window", "daily-outing-window");
});

test("残り5G以下では、指定しても滞在の終わりまで絵を保つ", async ({ page }) => {
  await load(page, { ...waiting, remaining: 4 }, { remaining: 5 });
  await openDebug(page, "place");
  await page.click("#turnOuting");
  await expect(page.locator("#outingStatus")).toContainText(
    "場所を離れるまで維持",
  );
  await lever(page);
  await stop(page);
  expect((await saved(page)).daily).toMatchObject({
    remaining: 4,
    outing: { art: "street", remaining: 0 },
  });
  await expect(page.locator(layer)).toHaveCount(0);
});

test("専用絵の復帰と背景更新が重なれば雑貨屋へ一度で戻す", async ({ page }) => {
  await fixTalks(page, [0.98]);
  await load(page, waiting);
  await pictureLoaded(page, "daily-outing-window");
  await openTalk(page, "outing.mannequin");
  await page.click("#reserveTalk");
  await lever(page);
  await expect(page.locator("#cueShot")).toHaveAttribute(
    "data-art",
    "outing-mannequin",
  );
  await page
    .locator("#cueShot")
    .evaluate((el) =>
      el.getAnimations({ subtree: true }).forEach((a) => a.finish()),
    );
  await stop(page);
  await lever(page);
  await expectSettled(page, "window", "daily-outing-window");
  await expect(page.locator(layer)).toHaveCount(0);
  await expect(page.locator("#backdrop")).toHaveCSS(
    "animation-play-state",
    "running, running",
  );
});

test("替わる途中に出た会話の吹き出しは、替わり終えても動かない", async ({
  page,
}) => {
  await load(page, undefined, {
    daily: {
      place: "diner",
      remaining: 40,
      pending: false,
      outing: { art: "seat", next: ["drinks"], remaining: 0 },
    },
  });
  await pictureLoaded(page, "daily-diner-drinks");
  await lever(page);
  const view = page.locator(layer);
  await expect(view).toHaveAttribute("data-art", "drinks");
  await view.evaluate((node) => node.getAnimations()[0].pause());
  // Stand in for a line of the next game, reached before the fade is over.
  await page.locator(".lcd > .lyric").evaluate((box) => {
    box.innerHTML = '<b data-speaker="M"></b>氷、入れすぎた。';
  });
  const place = () =>
    page.locator(".lcd > .lyric").evaluate((box) => {
      const { left, right, maxWidth, fontSize } = getComputedStyle(box);
      return { left, right, maxWidth, fontSize };
    });
  await page.evaluate(() => document.fonts.ready);
  const before = await place();
  await view.evaluate((node) => node.getAnimations()[0].finish());
  await expectSettled(page, "drinks", "daily-diner-drinks");
  expect(await place()).toEqual(before);
});
