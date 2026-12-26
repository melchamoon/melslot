import { afterSkillIntro } from "./save.ts";
import { finishReveal } from "./award-controls.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { fixTalks, inviteWords, talkRolls } from "./talks.ts";

const caption = ".lcd > .lyric";
const room = 'main[data-location="training-room"]';
const entering = '.scene-cut[data-cut="training-room"]';
const title = "秘密の特訓場";
const [first, reply, declined] = inviteWords;
const pull = (page: Page) => page.keyboard.press("Space");
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
async function finish(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}
async function load(page: Page, overrides: Partial<GameState> = {}) {
  const state = {
    ...initial(),
    skills: afterSkillIntro(),
    games: 1000 + (overrides.since ?? 0),
    at: 1,
    ...overrides,
  };
  await page.evaluate(
    (s) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false, levels: {} }),
      ),
    state,
  );
  await page.reload();
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60000);
  await page.goto("/");
});

async function conversation(page: Page, line: RegExp) {
  const lyric = page.locator(caption);
  await expect(lyric).toHaveText(line);
  await expect(lyric.locator("img")).toBeVisible();
  await expect(page.locator(room + ", #boost, " + entering)).toHaveCount(0);
  await expect(page.locator("#trainingRoom")).toBeHidden();
  await expect(page.locator(".lcd")).not.toContainText(/高確|特訓場|音楽室/);
  await expect(page.locator("#stage")).not.toHaveText(title);
  return lyric.getAttribute("data-actor");
}
async function inRoom(page: Page) {
  await expect(page.locator(room)).toHaveCount(1);
  await expect(page.locator("#stage")).toHaveText(title);
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /training-room[.]jpg/,
  );
  await expect(page.locator("#trainingRoom")).toBeVisible();
  await expect(page.locator(".lcd")).not.toContainText(/高確|残り/);
}

test("51・151・301・501・701回転目は当該レバーで会話。次に返事、3回転目で特訓場か見送りを明かす", async ({
  page,
}) => {
  for (const game of [51, 151, 301, 501, 701]) {
    await load(page, { since: game - 2 });
    await pull(page);
    await expect(page.locator("#count")).toHaveText(game - 1 + " G");
    expect((await saved(page)).spin?.boostView).toBe("");
    await finish(page);
    await pull(page);
    await expect(page.locator("#count")).toHaveText(game + " G");
    const speaker = await conversation(page, first);
    const draw = (await saved(page)).spin!;
    expect(draw.role).toBe("miss");
    expect(draw.boostView).toBe("first");
    const won = game === 301;
    expect(draw.boost ?? 0).toBe(won ? 32 : 0);
    await finish(page);
    await expect(page.locator("#count")).toHaveText(game + " G");
    await conversation(page, first);
    await pull(page);
    await expect(page.locator("#count")).toHaveText(game + 1 + " G");
    expect(await conversation(page, reply)).not.toBe(speaker);
    await finish(page);
    await conversation(page, reply);
    await pull(page);
    await expect(page.locator("#count")).toHaveText(game + 2 + " G");
    if (won) await inRoom(page);
    else expect(await conversation(page, declined)).toBe(speaker);
  }
});

test("レア役は当該回転で掛け合いを開始。初回・返事中に練習を引けば特訓場を経由しない", async ({
  page,
}) => {
  for (const role of ["cherry", "melon", "chance", "strong"]) {
    await load(page);
    await forceNext(page, role);
    await pull(page);
    await conversation(page, first);
    const draw = (await saved(page)).spin!;
    expect(draw.role).toBe(role);
    await finish(page);
    if (role === "strong") {
      expect(draw.boost).toBe(32);
      expect(draw.cue).toBeTruthy();
      await pull(page);
      await expect(page.locator("#practiceBoard")).toBeVisible();
      await expect(page.locator("#trainingRoom")).toBeHidden();
    } else {
      expect(draw.boost).toBeUndefined();
      await pull(page);
      await conversation(page, reply);
      await finish(page);
      await pull(page);
      await conversation(page, declined);
    }
  }
  await load(page, { since: 300 });
  await pull(page);
  await finish(page);
  expect((await saved(page)).boost).toBe(32);
  await forceNext(page, "strong");
  await pull(page);
  await conversation(page, reply);
  await finish(page);
  expect((await saved(page)).boost).toBe(0);
  await pull(page);
  await expect(page.locator("#practiceBoard")).toBeVisible();
  await expect(page.locator(room + ", " + entering)).toHaveCount(0);
});

test("BET・途中停止・再読込では会話を送らず、入場は3回転目のレバーだけ。祝福画に照明を残さない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await load(page, {});
  await forceDetails(page, "boost", { boostPhase: "first", boost: "17" });
  await page.reload();
  await page.keyboard.press("b");
  await expect(page.locator(caption)).not.toHaveText(first);
  await pull(page);
  await conversation(page, first);
  await finish(page, "13");
  await page.reload();
  await conversation(page, first);
  await finish(page, "2");
  await page.keyboard.press("b");
  await conversation(page, first);
  await pull(page);
  await conversation(page, reply);
  await finish(page);
  await page.reload();
  await page.keyboard.press("b");
  await conversation(page, reply);
  expect((await saved(page)).boost).toBe(17);
  await pull(page);
  await inRoom(page);
  await expect(page.locator(entering)).toHaveCount(1);
  await finish(page, "1");
  await expect(page.locator(entering)).toHaveCount(0);
  await page.reload();
  await inRoom(page);
  await expect(page.locator(entering)).toHaveCount(0);
  await finish(page, "23");
  expect((await saved(page)).boost).toBe(16);
  await forceNext(page, "judge");
  await page.keyboard.press("b");
  await pull(page);
  await finish(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#trainingRoom")).toBeHidden();
  await pull(page);
  await pull(page);
  await expect(page.locator(".light-guide[data-tone=rainbow]")).toBeVisible();
  await finishReveal(page, "paused");
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await expect(page.locator("#trainingRoom")).toBeHidden();
  await expect(page.locator(room)).toHaveCount(0);
});

test("自然突入では会話2回を除き16～32回転を消化。最後の第3停止を保ち次のレバーで通常へ", async ({
  page,
}) => {
  for (const [since, length, draw] of [
    [50, 16, 0.249],
    [300, 32, 0.98],
  ] as const) {
    await load(page, { since });
    await page.evaluate((n) => {
      Math.random = () => n;
    }, draw);
    for (const word of [first, reply]) {
      await pull(page);
      await conversation(page, word);
      await finish(page);
      expect((await saved(page)).boost).toBe(length);
    }
    for (let remaining = length; remaining > 0; remaining--) {
      await pull(page);
      await expect(page.locator("#stage")).toHaveText(title);
      await finish(page);
      expect((await saved(page)).boost).toBe(remaining - 1);
    }
    await inRoom(page);
    await page.reload();
    await inRoom(page);
    await pull(page);
    await expect(page.locator(room)).toHaveCount(0);
    await expect(page.locator("#trainingRoom")).toBeHidden();
    await expect(page.locator('.scene-cut[data-cut="place"]')).toHaveCount(1);
    await expect(page.locator("#stage")).not.toHaveText(title);
    await expect(page.locator(".spinning")).toHaveCount(3);
  }
});

test("特訓場の残り回数を復元し、返事からの指定も1回転だけ滞在できる", async ({
  page,
}) => {
  await load(page, { since: 37, boost: 6, boostView: "stage" });
  await page.reload();
  await inRoom(page);
  await expect(page.locator(entering)).toHaveCount(0);
  await pull(page);
  await finish(page);
  expect((await saved(page)).boost).toBe(5);
  await inRoom(page);
  await expect(page.locator(entering)).toHaveCount(0);
  await load(page);
  await forceDetails(page, "boost", { boostPhase: "second", boost: "1" });
  await pull(page);
  await conversation(page, reply);
  await finish(page);
  await page.reload();
  await conversation(page, reply);
  await pull(page);
  await inRoom(page);
  await finish(page);
  expect((await saved(page)).boost).toBe(0);
  await pull(page);
  await expect(page.locator(room)).toHaveCount(0);
});

test("見送りの3G目は日常の背景と曲名のまま。直前の2Gは突入と同じ絵で、鍵の会話も両方へ進める", async ({
  page,
}) => {
  const looks: string[][] = [];
  for (const phase of ["first", "miss"]) {
    await load(page, {
      daily: { place: "diner", remaining: 40, pending: false },
    });
    await forceDetails(page, "boost", {
      boostPhase: phase,
      boostTalk: "daily.key.borrowed",
      ...(phase === "first" ? { boost: "2" } : {}),
    });
    const look: string[] = [];
    for (const words of [
      "こっそり鍵借りちゃった。",
      "ふふっ。行く気まんまんだね。",
    ]) {
      await pull(page);
      await expect(page.locator(caption)).toHaveText(words);
      await expect(page.locator(caption).locator("img")).toHaveAttribute(
        "data-sheet",
        "",
      );
      look.push(
        await page.locator("main").evaluate((main) => {
          // The attributes of a face are in another order when its sheet
          // arrived after the line. Only what they say matters here.
          const describe = (el: Element): unknown[] => [
            el.tagName,
            [...el.attributes].map((a) => a.name + "=" + a.value).sort(),
            [...el.childNodes].map((node) =>
              node instanceof Element ? describe(node) : node.textContent,
            ),
          ];
          const lcd = main.querySelector(".lcd")!;
          return [
            main.dataset.location,
            main.dataset.music,
            getComputedStyle(lcd).backgroundImage,
            lcd.querySelector("#stage")!.textContent,
            JSON.stringify(describe(lcd.querySelector(".lyric")!)),
          ].join("\n");
        }),
      );
      await finish(page);
      await page.reload();
      await expect(page.locator(caption)).toHaveText(words);
    }
    looks.push(look);
    await pull(page);
    if (phase === "first") {
      await inRoom(page);
      await expect(page.locator(entering)).toHaveCount(1);
    } else {
      await expect(page.locator(caption)).toHaveText(
        "ちょっと寄り道してこっか。",
      );
      await expect(page.locator("main")).toHaveAttribute(
        "data-location",
        "diner",
      );
      await expect(page.locator(".scene-cut")).toHaveCount(0);
      await expect(page.locator("#trainingRoom")).toBeHidden();
      expect((await saved(page)).daily).toMatchObject({
        place: "diner",
        remaining: 40,
      });
    }
  }
  expect(looks[0]).toEqual(looks[1]);
});

test("特訓場の題字は狭い画面でも左上の名札と顔に重ならず、消えた後も枠を残す", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await load(page);
  await forceDetails(page, "boost", { boostPhase: "stage", boost: "4" });
  await pull(page);
  await expect(page.locator(entering)).toHaveAttribute("data-wipe", "window");
  await expect(page.locator(entering)).not.toHaveAttribute("data-waiting", "");
  const lcd = page.locator(".lcd");
  const memo = lcd.locator(".memo-title");
  await expect(memo.locator("canvas")).toHaveCount(3);
  // Fully open, between the two moves of the leaves.
  const layout = await lcd.evaluate((view) => {
    for (const motion of view.getAnimations({ subtree: true })) {
      motion.pause();
      motion.currentTime = 1100;
    }
    const all = view.getBoundingClientRect();
    const place = (selector: string) =>
      [...view.querySelectorAll(selector)].map((el) => {
        const box = el.getBoundingClientRect();
        return {
          left: (box.left - all.left) / all.width,
          right: (box.right - all.left) / all.width,
          top: (box.top - all.top) / all.height,
          bottom: (box.bottom - all.top) / all.height,
        };
      });
    return { leaves: place(".memo-title canvas"), label: place("#stage")[0] };
  });
  await lcd.screenshot({ path: info.outputPath("entry.png") });
  await expect(page.locator("#stage")).toHaveCSS("opacity", "1");
  expect(layout.label.left).toBeLessThan(0.05);
  for (const leaf of layout.leaves) {
    expect(leaf.left).toBeGreaterThan(0);
    expect(leaf.right).toBeLessThan(1);
    // Both faces are above the middle of the picture.
    expect(leaf.top).toBeGreaterThan(0.5);
    expect(leaf.bottom).toBeLessThan(1);
  }
  await finish(page, "1");
  await expect(page.locator(entering)).toHaveCount(0);
  await expect(memo).toHaveCount(0);
  await inRoom(page);
});

test("特訓場からの誘いはスティックを掲げた絵で止まり、復元で開き直さず次のレバーで練習へ", async ({
  page,
}, info) => {
  await fixTalks(page, talkRolls("studio.rare.fill"));
  await load(page, { since: 37, boost: 9, boostView: "stage" });
  await forceNext(page, "strong");
  await pull(page);
  await finish(page, "13");
  const shot = page.locator(".lcd > #cueShot");
  await expect(shot).toHaveCount(0);
  await expect(page.locator(caption)).toHaveText("へへ、昨日の夜に考えた！");
  await finish(page, "2");
  await expect(page.locator(caption)).toHaveText("それ、合わせてみよう！");
  await expect(shot).toHaveAttribute("data-kind", "count");
  await expect(shot).toHaveAttribute("data-arrive", "");
  await expect(page.locator("#stage")).toHaveText(title);
  await page.locator(".lcd").screenshot({ path: info.outputPath("count.png") });
  await page.keyboard.press("b");
  await page.reload();
  await expect(shot).toHaveAttribute("data-kind", "count");
  await expect(shot).not.toHaveAttribute("data-arrive", "");
  await pull(page);
  await expect(page.locator("#practiceBoard")).toBeVisible();
  await expect(shot).toHaveCount(0);
  await expect(page.locator('.scene-cut[data-cut="practice"]')).toHaveCount(1);
});
