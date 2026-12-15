import { finishReveal } from "./award-controls.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const caption = ".lcd > .lyric";
const room = 'main[data-location="green-room"]';
const entering = '.scene-cut[data-cut="green-room"]';
const title = "楽屋";
const first =
  /もうすぐ出番かな|あの拍手|ライトがこっちに|今の音、聞こえた|廊下で|足音がこっち|あたしのリフ|手、冷た|私の手|一本しかない|私の名前|誰か呼んだ|滑りそう|心臓|曲より速い|どうやって出す/;
const reply =
  /私たちのイントロ|前の曲|スティック、持った|あの幕の向こう|裏拍だね|窓が震えてる|返ってくる|あったかい|落とした|髪に挟んでた|聴いてみて|じゃあ、こっち|お守り|私の足で|顔、上げて|目が合った/;
const declined =
  /音合わせ|アンコールがある|リハだって|出番待ち|呼ばれるまで|まだ時間ある|空耳|出番まで|少し落ち着いた/;
const pull = (page: Page) => page.keyboard.press("Space");
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v2")!).s);
async function finish(page: Page, keys = "312") {
  for (const key of keys) await page.keyboard.press(key);
}
async function load(page: Page, overrides: Partial<GameState> = {}) {
  const state = {
    ...initial(),
    games: 1000 + (overrides.since ?? 0),
    ...overrides,
  };
  await page.evaluate(
    (s) =>
      localStorage.setItem(
        "melslot.v2",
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
  await expect(page.locator("#greenRoom")).toBeHidden();
  await expect(page.locator(".lcd")).not.toContainText(/高確|楽屋ステージ/);
  await expect(page.locator("#stage")).not.toHaveText(title);
  return lyric.getAttribute("data-actor");
}
async function inRoom(page: Page) {
  await expect(page.locator(room)).toHaveCount(1);
  await expect(page.locator("#stage")).toHaveText(title);
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /green-room[.]jpg/,
  );
  await expect(page.locator("#greenRoom")).toBeVisible();
  await expect(page.locator(".lcd")).not.toContainText(/高確|残り/);
}

test("51・151・301・501・701回転目は当該レバーで会話。次に返事、3回転目で楽屋か見送りを明かす", async ({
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

test("レア役は当該回転で掛け合いを開始。初回・返事中に練習を引けば楽屋を経由しない", async ({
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
      await expect(page.locator("#greenRoom")).toBeHidden();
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
  await expect(page.locator("#greenRoom")).toBeHidden();
  await pull(page);
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await expect(page.locator("#greenRoom")).toBeHidden();
  await pull(page);
  await expect(page.locator(".light-guide[data-tone=rainbow]")).toBeVisible();
  await finishReveal(page, "paused");
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator("#greenRoom")).toBeHidden();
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
    await expect(page.locator("#greenRoom")).toBeHidden();
    await expect(page.locator('.scene-cut[data-cut="place"]')).toHaveCount(1);
    await expect(page.locator("#stage")).not.toHaveText(title);
    await expect(page.locator(".spinning")).toHaveCount(3);
  }
});

test("旧保存の楽屋は残り回数から、非告知なら非表示で復元。返事からの指定も1回転だけ滞在できる", async ({
  page,
}) => {
  for (const secret of [false, true]) {
    await load(page, { since: 37, boost: 6, secret });
    await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem("melslot.v2")!);
      delete save.s.boostView;
      localStorage.setItem("melslot.v2", JSON.stringify(save));
    });
    await page.reload();
    if (!secret) await inRoom(page);
    else await expect(page.locator(room)).toHaveCount(0);
    await expect(page.locator(entering)).toHaveCount(0);
    await pull(page);
    await finish(page);
    expect((await saved(page)).boost).toBe(5);
    await expect(page.locator(room)).toHaveCount(secret ? 0 : 1);
    await expect(page.locator(entering)).toHaveCount(0);
  }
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
