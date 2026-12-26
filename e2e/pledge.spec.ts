import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import library from "../src/parody/library.json" with { type: "json" };
import { enterBonus, playGame } from "../test/support.ts";
import { livePointLimit } from "../src/engine/live-points.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { loadedTubes, stageReady } from "./sky-stage.ts";
import { readLamps } from "./lamps.ts";
import { enterDaily } from "../src/daily-stage.ts";
import type { GameState } from "../src/engine/types.ts";
import { finishReveal, pauseAwardClock } from "./award-controls.ts";
import { openDebug, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { savedGame, seedSave } from "./save.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

async function open(page: Page, state: Partial<GameState> = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  await observeTakes(page);
  await seedSave(
    page,
    { s: { ...initial(), since: 50, games: 50, ...state }, sound: true },
    0.98,
  );
  // Firefox's load event also waits for the preloaded award we may be holding.
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await readyTakes(page);
}
async function press(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}
// A cut starts on its first rendered frame. Step once per cut, then
// check that the game is actually accepting a lever.
async function finishTurn(page: Page, cuts: string[]) {
  const panel = page.locator("#lowerPanel");
  await expect(panel).toHaveAttribute("data-action", "wait");
  for (let i = 0; i < cuts.length; i++) await page.clock.fastForward(6000);
  await expect(panel).toHaveAttribute("data-action", /^(start|replay)$/);
}
test("パロディの画像待ち・停止・再読み込み・次のレア小役でもびっくりナビを出さない", async ({
  page,
}) => {
  await pauseAwardClock(page);
  const order = page.locator("#bonusOrder");
  const canvas = page.locator("#parody");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const artwork = "**/" + library.notebook.img.class;
  await page.route(artwork, async (route) => {
    await gate;
    await route.continue();
  });
  try {
    // 起動直後の先読みから画像を保留する。
    const requested = page.waitForRequest(artwork);
    await open(page, { daily: enterDaily("night") });
    await forceNext(page, "middleCherry");
    await page.keyboard.press("Space");
    await requested;
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(order).toBeHidden();
    await expect(canvas).toHaveCount(0);
  } finally {
    release();
  }
  await expect(canvas).toBeVisible();
  await expect(order).toBeHidden();
  await press(page, "1");
  await page.reload();
  await expect(canvas).toBeVisible();
  await expect(order).toBeHidden();
  await press(page, "2");
  await expect(order).toBeHidden();
  await press(page, "3");
  await expect(order).toBeHidden();
  await forceNext(page, "cherry");
  await page.keyboard.press("Space");
  await expect(order).toBeHidden();
  await press(page);
  await finishTurn(page, library.notebook.games[1]);
  await forceNext(page, "miss");
  await page.keyboard.press("Space");
  await expect(order).toBeHidden();
});

test("上乗せパロディの押し順ナビと復帰時のMAX", async ({ page }) => {
  const s = loadedTubes();
  playGame(s, "miss", 0.98);
  await pauseAwardClock(page);
  await open(page, s);
  await stageReady(page);
  const order = page.locator("#bonusOrder");
  const roles = ["middleCherry", "melon", "redBell", "miss", "cherry"];
  for (const [turn, role] of roles.entries()) {
    await forceNext(page, role);
    await page.keyboard.press("Space");
    await expect(page.locator("#parody")).toHaveAttribute("data-id", "shop");
    await expect(page.locator("#count")).toBeHidden();
    if (turn === 0) {
      expect((await savedGame(page)).spin?.opens).toBe(true);
      await noOtherEffects(page);
    }
    if (role === "redBell") {
      await expect(order).not.toHaveAttribute("data-rare");
      await expect(order.locator("> span[data-nav]:visible")).toHaveCount(3);
    } else {
      await expect(order).toBeHidden();
    }
    await press(page);
    await finishTurn(page, library.shop.games[turn]);
  }
  await page.reload();
  await expect(page.locator("#parody")).toHaveAttribute("data-turn", "5");
  await page.keyboard.press("Space");
  await expect(page.locator("#shopReturn canvas")).toHaveCount(2);
  await expect(page.locator("#points.full b")).toHaveText("MAX");
  await page.reload();
  await expect(page.locator("#points.full b")).toHaveText("MAX");
  await expect(page.locator("#shopReturn")).toHaveCount(0);
});

test("当選レバーから開始し、停止・再読込では進まず最終Gの次のレバーで逆回転と導光板", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const source = AudioBufferSourceNode.prototype;
    source.start = new Proxy(Reflect.get(source, "start"), {
      apply(play, node: AudioBufferSourceNode, args: number[]) {
        if (node.loop && node.loopStart === 0.1)
          document.documentElement.dataset.parodyMusic = "playing";
        return Reflect.apply(play, node, args);
      },
    });
  });
  await pauseAwardClock(page);
  await open(page, { daily: enterDaily("night") });
  const canvas = page.locator("#parody");
  for (let i = 1; i <= library.notebook.games.length; i++) {
    await forceNext(page, i === 1 ? "middleCherry" : "miss");
    await page.keyboard.press("Space");
    await expect(canvas).toHaveAttribute("data-turn", String(i));
    if (i === 2)
      await expect(page.locator("html")).toHaveAttribute(
        "data-parody-music",
        "playing",
      );
    await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(
      0,
    );
    await press(page, "1");
    if (i === 1) await page.reload();
    await expect(canvas).toHaveAttribute("data-id", "notebook");
    await press(page, "23");
    await expect(canvas).toHaveAttribute("data-turn", String(i));
    expect((await savedGame(page)).parody?.turn).toBe(i);
    if (i > 1) await finishTurn(page, library.notebook.games[i - 1]);
  }
  await page.reload();
  await expect(canvas).toHaveAttribute(
    "data-turn",
    String(library.notebook.games.length),
  );
  await page.keyboard.press("Space");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-outgoing", "");
  await expect(canvas).toHaveCSS("z-index", "4");
  await finishReveal(page, "paused");
  await expect(canvas).toHaveCount(0);
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
});
test("確定絵が逆回転に間に合わなくても、最終カットから通常背景に戻らない", async ({
  page,
}) => {
  const s = initial(enterDaily("night"));
  for (let i = 0; i < library.notebook.games.length; i++) {
    start(s, i ? "miss" : "middleCherry", () => 0.98);
    for (const reel of [0, 1, 2]) stop(s, reel);
  }
  await pauseAwardClock(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/bonus-celebrate.jpg", async (route) => {
    await gate;
    await route.continue();
  });
  const card = page.locator("#awardArt[data-confirmed]");
  try {
    await open(page, s);
    await expect(page.locator("#parody")).toHaveAttribute(
      "data-turn",
      String(library.notebook.games.length),
    );
    await page.keyboard.press("Space");
    await finishReveal(page, "paused");
    await expect(card).toContainText("ボーナス確定");
    await expect(card.locator("> img")).toHaveCount(0);
    await expect(
      card.locator(`> canvas[data-turn="${library.notebook.games.length}"]`),
    ).toBeVisible();
    await expect(card).not.toHaveCSS("background-image", /url\(/);
  } finally {
    release();
  }
  await expect(card.locator("> img")).toHaveAttribute(
    "src",
    /bonus-celebrate\.jpg$/,
  );
  await press(page);
  await page.keyboard.press("Space");
  await expect(page.locator("#awardArt > canvas[data-turn]")).toHaveCount(0);
});

async function noOtherEffects(page: Page) {
  await expect(
    page.locator(
      ".lcd > .title-card, .scene-cut, #failure, .performance, .challenge-stage",
    ),
  ).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  const played = (await playLog(page)).map(({ key }) => key);
  for (const key of [
    "stEntry",
    "bonusStart",
    "failure",
    "guitarEntry",
    "rareNav",
  ])
    expect(played).not.toContain(key);
}

test("MAXで保留した中段チェリーはボーナス終了後のレバーでRUSH開演を挟まず甘党神拳を始める", async ({
  page,
}) => {
  const s = enterBonus(initial(), "bonus");
  s.points = livePointLimit;
  playGame(s, "middleCherry", 0.98);
  while (s.mode === "bonus") playGame(s, "bell", 0.98);
  expect(s.cherryStock).toBe(1);
  expect(s.bonusResult?.kind).toBe("bonus");
  await pauseAwardClock(page);
  await open(page, s);
  await page.keyboard.press("b");
  expect((await savedGame(page)).resultBet).toBe(true);
  await page.keyboard.press("Space");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "shinken", {
    timeout: 12000,
  });
  await noOtherEffects(page);
  const released = await savedGame(page);
  expect(released.cherryStock).toBeUndefined();
  expect(released.spin).toMatchObject({ role: "miss", forced: false });
  await press(page, "1");
  await page.reload();
  await expect(page.locator("#parody")).toHaveAttribute("data-turn", "1", {
    timeout: 12000,
  });
  await expect(page.locator("#encoreStart")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("セッション突入で保留した中段チェリーは通常のパート演出と重ねない", async ({
  page,
}) => {
  const s = initial();
  playGame(s, "cz", 0.98);
  playGame(s, "middleCherry", 0.98);
  expect(s.cherryStock).toBe(1);
  await pauseAwardClock(page);
  await open(page, s);
  await page.keyboard.press("Space");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "finale");
  await noOtherEffects(page);
});

test("楽曲チャレンジ開始と同じレバーでは曲名と突入音を出さない", async ({
  page,
}) => {
  const s = initial();
  expect(start(s, "songGuitar", () => 0.98)).toBe(true);
  const before = beforeSettlement(s);
  for (const reel of [0, 1, 2]) stop(s, reel);
  holdScene(s, before);
  expect(s.scene).toBeDefined();
  await pauseAwardClock(page);
  await open(page, s);
  await forceNext(page, "middleCherry");
  await page.keyboard.press("Space");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "finale");
  await noOtherEffects(page);
});

test("セッション失敗告知のレバーで中段チェリーを引いたら復元後も失敗画面を出さない", async ({
  page,
}) => {
  const s = initial(enterDaily("night"));
  playGame(s, "cz", 0.98);
  while (s.mode === "cz") playGame(s, "miss", 0.98);
  expect(s.verdict).toEqual({ won: false, kind: "cz" });
  await pauseAwardClock(page);
  await open(page, s);
  await forceNext(page, "middleCherry");
  await page.keyboard.press("Space");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "notebook");
  await noOtherEffects(page);
  await page.reload();
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "notebook");
  await expect(page.locator("#failure")).toHaveCount(0);
});

test("デバッグで選んだ甘党神拳を再生", async ({ page }) => {
  await pauseAwardClock(page);
  await open(page);
  await openDebug(page, "parody");
  await expect(page.locator("[data-parody]")).toHaveCount(16);
  await page.click('[data-parody="shinken"]');
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusOrder")).toBeHidden();
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "shinken", {
    timeout: 12000,
  });
  await noOtherEffects(page);
  const canvas = page.locator("#parody");
  for (let turn = 1; turn <= 10; turn++) {
    if (turn !== 1) await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(canvas).toHaveAttribute("data-turn", String(turn));
    await press(page);
    await expect(page.locator(".spinning")).toHaveCount(0);
    await expect(canvas).toHaveAttribute("data-turn", String(turn));
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning,.light-guide")).toHaveCount(0);
    await finishTurn(page, library.shinken.games[turn - 1]);
  }
  await page.click("#lowerPanel");
  await expect(page.locator(".light-guide")).toBeVisible();
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-outgoing", "");
  await expect(canvas).toHaveCSS("z-index", "4");
  await finishReveal(page, "paused");
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
  await expect(page.locator("#stStory")).toBeHidden();
  await press(page);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
});

for (const award of ["judge", "legend"] as const)
  test(
    "当選先が違っても、ボーナス確定からLIVE JUDGEまで同じ画面で進む " + award,
    async ({ page }) => {
      const s = initial(enterDaily("night"));
      playGame(s, "middleCherry", award === "legend" ? 0.01 : 0.98);
      while (s.pledge && s.pledge.left > 1) playGame(s, "miss", 0.98);
      expect(s.pledge).toEqual({ left: 1, award });
      await open(page, s);
      await forceNext(page, "miss");
      await page.keyboard.press("Space");
      await expect(page.locator(".spinning")).toHaveCount(3);
      await press(page);
      await expect(page.locator("#lowerPanel")).toHaveAttribute(
        "data-action",
        /^(start|replay)$/,
        { timeout: 12000 },
      );
      await forceNext(page, "miss");
      await page.keyboard.press("Space");
      // The card comes out only after the reverse spin.
      await finishReveal(page);
      const card = page.locator("#awardArt[data-confirmed]");
      await expect(card.locator("strong")).toHaveText("ボーナス確定");
      await expect(card.locator("img")).toHaveAttribute(
        "src",
        /bonus-celebrate\.jpg$/,
      );
      await expect(page.locator("#stage")).toHaveText("ボーナス");
      await expect(page.locator("#count")).toHaveText("");
      await expect(page.locator(".frame")).not.toHaveAttribute("data-reveal");
      await press(page);
      await page.keyboard.press("Space");
      await expect(page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "ready",
      );
      await expect(page.locator(".spinning")).toHaveCount(0);
      await expect(page.locator("#stage")).toHaveText("LIVE JUDGE");
      await expect(page.locator("#count")).toHaveText("");
    },
  );

test("メルノートは第3停止後も外装が光り、最後の効果音と間を待ってから次のレバーを受け付ける", async ({
  page,
}) => {
  await pauseAwardClock(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, { daily: enterDaily("night") });
  await forceNext(page, "middleCherry");
  await page.keyboard.press("Space");
  const canvas = page.locator("#parody");
  await expect(canvas).toHaveAttribute("data-turn", "1");
  const lamps = await page.evaluate(readLamps);
  expect(lamps.left).toMatchObject({
    tint: "rgb(255, 154, 36)",
    name: "lamp-wave",
    level: "1",
  });
  expect(lamps.topLeft).toEqual(lamps.left);
  expect(lamps.ring.name).toBe("lamp-spin");
  expect(lamps.base).toEqual(lamps.ring);
  expect(lamps.ring.duration).toBeCloseTo(120 / 164);
  await press(page);
  expect(await page.evaluate(readLamps)).toEqual(lamps);
  // The falling sound lasts 1600 ms, followed by 300 ms of rest.
  for (const ms of [1200, 650]) {
    await page.clock.fastForward(ms);
    await page.keyboard.press("Space");
    await page.click("#lever");
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      "wait",
    );
    await expect(canvas).toHaveAttribute("data-turn", "1");
  }
  await page.clock.fastForward(80);
  await expect(page.locator("#lever")).toHaveAttribute("data-action", "start");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(canvas).toHaveAttribute("data-turn", "2");
  await page.reload();
  expect(await page.evaluate(readLamps)).toEqual(lamps);
});

test("狂戦士の決済は喫茶店の1G目を保ち、2G目からボーナス音量で鳴る", async ({
  page,
}) => {
  await pauseAwardClock(page);
  await page.addInitScript(() => {
    const source = AudioBufferSourceNode.prototype;
    source.connect = new Proxy(Reflect.get(source, "connect"), {
      apply(connect, node: AudioBufferSourceNode, args: [AudioNode]) {
        const [target] = args;
        if (node.loop && node.loopStart === 0.1 && target instanceof GainNode)
          document.documentElement.dataset.parodyGain =
            target.gain.value.toFixed(2);
        return Reflect.apply(connect, node, args);
      },
    });
  });
  await open(page, { daily: enterDaily("records") });
  await forceNext(page, "middleCherry");
  await page.keyboard.press("Space");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "cardduel");
  await expect(page.locator("html")).toHaveAttribute(
    "data-parody-gain",
    "1.00",
  );
  await press(page);
  await finishTurn(page, library.cardduel.games[0]);
  await page.keyboard.press("Space");
  await expect(page.locator("html")).toHaveAttribute(
    "data-parody-gain",
    "1.66",
  );
});

test("プレミア演出スキップは初期OFFで、ONを復元すると第3停止直後のレバーで次の場面に進む", async ({
  page,
}) => {
  await pauseAwardClock(page);
  await open(page, { daily: enterDaily("night") });
  await page.click("#menu");
  const skip = page.getByLabel("プレミア演出スキップ");
  await expect(skip).not.toBeChecked();
  await skip.check();
  await page.reload();
  await page.click("#menu");
  await expect(skip).toBeChecked();
  await page.click("#ok");
  await forceNext(page, "middleCherry");
  await page.keyboard.press("Space");
  const canvas = page.locator("#parody");
  await expect(canvas).toHaveAttribute("data-turn", "1");
  await press(page);
  await expect(canvas).toHaveAttribute("data-turn", "1");
  await page.click("#lever");
  await expect(canvas).toHaveAttribute("data-turn", "2");
});

test("プレミア演出スキップONではオートも演出完了前に次のゲームを始める", async ({
  page,
}) => {
  await pauseAwardClock(page);
  await open(page, { daily: enterDaily("records"), skipParody: true });
  await forceNext(page, "middleCherry");
  await page.keyboard.press("Space");
  const canvas = page.locator("#parody");
  await expect(canvas).toHaveAttribute("data-turn", "1");
  await openDebug(page, "run");
  await page.click("#auto");
  await page.clock.runFor(950);
  await expect(canvas).toHaveAttribute("data-turn", "2");
});

test("オートも演出を飛ばさず、完了後に次のゲームを始める", async ({ page }) => {
  await pauseAwardClock(page);
  await open(page, { daily: enterDaily("records") });
  await forceNext(page, "middleCherry");
  await page.keyboard.press("Space");
  const canvas = page.locator("#parody");
  await expect(canvas).toHaveAttribute("data-id", "cardduel");
  await openDebug(page, "run");
  await page.click("#auto");
  await page.clock.runFor(1100);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(canvas).toHaveAttribute("data-turn", "1");
  await page.clock.fastForward(1250);
  await page.clock.runFor(50);
  await expect(canvas).toHaveAttribute("data-turn", "2");
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("パロディ選択後はレバーを待ち、回転後も停止操作を待つ", async ({
  page,
}) => {
  await page.clock.install();
  await open(page);
  await openDebug(page, "parody");
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.click('[data-parody="notebook"]');
  await page.clock.runFor(3500);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#parody")).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.clock.runFor(1500);
  await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 1000 });
  await expect(page.locator("#parody")).toHaveAttribute("data-turn", "1");
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("狂戦士の決済の1G目は通常の会話枠で第3停止にナギが答える", async ({
  page,
}) => {
  await open(page, { daily: enterDaily("records", "turntable") });
  await forceNext(page, "middleCherry");
  await page.keyboard.press("Space");
  const line = page.locator(".lcd > .lyric");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "cardduel");
  const checkDialogue = async () => {
    await expect(page.locator("#bonusOrder")).toBeHidden();
    await expect(line).toHaveCSS("z-index", "21");
    const [bottom, fontSize] = await line.evaluate((el) => {
      const style = getComputedStyle(el);
      const unit = el.parentElement!.clientWidth / 100;
      return [
        parseFloat(style.bottom) / unit,
        parseFloat(style.fontSize) / unit,
      ];
    });
    expect(bottom).toBeCloseTo(4.4, 1);
    expect(fontSize).toBeCloseTo(3.95, 1);
  };
  await checkDialogue();
  await expect(line.locator('[data-speaker="M"]')).toBeVisible();
  await press(page, "12");
  await page.reload();
  await expect(line).toHaveText("この子、欲しい〜！");
  await checkDialogue();
  await press(page, "3");
  await expect(line.locator('[data-speaker="N"]')).toBeVisible();
  await expect(line).toHaveText("もう財布からっぽじゃない");
  await checkDialogue();
  await page.reload();
  await expect(line).toHaveText("もう財布からっぽじゃない");
  await checkDialogue();
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    /^(start|replay)$/,
  );
  await page.keyboard.press("Space");
  await expect(page.locator("#parody")).toHaveAttribute("data-turn", "2");
  await expect(line).toBeEmpty();
});

test("もう一膳のプレビューで500枚加算", async ({ page }) => {
  await pauseAwardClock(page);
  await open(page);
  await openDebug(page, "parody");
  await page.click('[data-parody="mai"]');
  for (const cuts of library.shop.games) {
    await page.keyboard.press("Space");
    await expect(page.locator("#parody")).toBeVisible();
    await press(page);
    await finishTurn(page, cuts);
  }
  await page.keyboard.press("Space");
  await expect(page.locator("#shopReturn canvas")).toHaveCount(2);
  const left = page.locator("#count .medal-digits");
  const before = Number(await left.textContent());
  await expect(page.locator("#shopReturn")).toHaveCount(0);
  await expect(left).toHaveText(String(before + 500));
});
