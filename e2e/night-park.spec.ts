import { afterSkillIntro } from "./save.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { parkDisplay } from "../src/engine/park.ts";
import type { GameState } from "../src/engine/types.ts";
import { parkCall } from "../src/night-park.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

const location = 'main[data-location="night-park"]';
const title = "夜の公園";
const speech = ".lcd > .lyric[data-park]";
const sign = '.title-card[data-title="park"]';
const cut = '.scene-cut[data-cut="night-park"]';
const loop = "#backdrop > video.parkLoop";
const lever = (page: Page) => page.keyboard.press("Space");
/** Enters with the lever and lets the name of the place pass. */
async function arrive(page: Page) {
  await lever(page);
  await expect(page.locator(sign)).toHaveCount(1);
  await page.clock.runFor(2000);
}
const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
// The way on belongs to the exchange that is still on screen.
const invitation = async (page: Page) =>
  parkCall(parkDisplay(await saved(page))!).text;
async function stop(page: Page, keys = "123") {
  for (const key of keys) await page.keyboard.press(key);
}

async function from(page: Page, since: number) {
  const s: GameState = {
    ...initial(),
    since,
    skills: afterSkillIntro(),
    games: since + 800,
    liveEnded: true,
  };
  await page.evaluate(
    (state) =>
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: state, sound: false, levels: {} }),
      ),
    s,
  );
  await page.reload();
}

async function park(
  page: Page,
  game: number,
  voice: "sign" | "talk" | "quiet" | "invite" = "talk",
) {
  await expect(page.locator(location)).toHaveCount(1);
  await expect(page.locator("#stage")).toHaveText(title);
  await expect(page.locator("#count")).toHaveText(game + " G");
  if (voice === "invite") {
    const words = page.locator(".lcd > .lyric");
    await expect(words).toHaveText(await invitation(page));
    await expect(words.locator("img")).toBeVisible();
    await expect(words).toHaveCSS("color", "rgb(181, 30, 43)");
    await expect(page.locator(speech)).toHaveCount(0);
  } else if (voice === "quiet") {
    await expect(page.locator(".lcd > .lyric")).toBeEmpty();
    await expect(page.locator(speech)).toHaveCount(0);
  } else {
    // The first voice waits until the name of the place has left.
    const waits = voice === "sign";
    await expect(page.locator(sign)).toHaveCount(waits ? 1 : 0);
    await expect(page.locator(speech)).toHaveCount(1);
    await expect(page.locator(speech)).toBeVisible({ visible: !waits });
  }
  await expect(page.locator("#practiceBoard")).toBeHidden();
  await expect(page.locator("#trainingRoom")).toBeHidden();
  await expect(page.locator(".lcd")).not.toContainText(
    /当選|落選|高確|前兆|残り|練習確定/,
  );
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

test("リセット後の1回転目は日常のまま。公園の絵も曲名も出さない", async ({
  page,
}) => {
  await expect(page.locator("#stage")).toHaveText("放課後");
  await lever(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#count")).toHaveText("1 G");
  expect((await saved(page)).spin?.park).toMatchObject({ hidden: true });
  await expect(page.locator(location + ", " + speech)).toHaveCount(0);
  await expect(page.locator("#stage")).toHaveText("放課後");
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(location)).toHaveCount(0);
  await stop(page);
  await expect(page.locator(location)).toHaveCount(0);
});

test("ライブ後の1回転目と101・251・401・601回転目の当該レバーで公園と3リールを同時に開始", async ({
  page,
}) => {
  for (const game of [1, 101, 251, 401, 601]) {
    await from(page, Math.max(0, game - 2));
    if (game !== 1) {
      await lever(page);
      await expect(page.locator("#count")).toHaveText(game - 1 + " G");
      await stop(page);
    }
    await expect(page.locator(location)).toHaveCount(0);
    await lever(page);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await park(page, game, "sign");
    await expect(page.locator(".lcd")).toHaveCSS(
      "background-image",
      /night-park[.]jpg/,
    );
    // The loop is a locked camera.
    await expect(page.locator("#backdrop")).toHaveCSS("animation-name", "none");
    await expect(page.locator(loop)).toHaveCount(1);
    await expect(page.locator(cut)).toHaveCount(1);
    const before = await saved(page);
    expect(before.since).toBe(game - 1);
    expect(before.spin).toMatchObject({
      forced: false,
      role: "miss",
      park: { gate: game, left: 32, total: 32, cue: null },
    });
    await stop(page, "2");
    await expect(page.locator(cut)).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(2);
    await park(page, game);
    const text = await page.locator(speech).innerText();
    await stop(page, "13");
    await expect(page.locator(speech)).toHaveText(text);
    expect((await saved(page)).park).toMatchObject({ gate: game, left: 31 });
  }
});

test("背景の談笑は無音で繰り返す。停止と次のレバーでは続きを流し、メニューで止め、公園を出たら外す", async ({
  page,
}) => {
  const film = page.locator(loop);
  const time = () => film.evaluate((v: HTMLVideoElement) => v.currentTime);
  const rolling = async () => {
    await expect(film).toHaveJSProperty("paused", false);
    const shown = await time();
    await expect.poll(time).not.toBe(shown);
  };
  await from(page, 100);
  await expect(film).toHaveCount(0);
  await arrive(page);
  await park(page, 101);
  await expect(film).toHaveAttribute("src", /night-park-loop[.]mp4$/);
  await expect(film).toHaveAttribute("aria-hidden", "true");
  await expect(film).toHaveJSProperty("muted", true);
  await expect(film).toHaveJSProperty("loop", true);
  await expect(film).toHaveCSS("pointer-events", "none");
  await rolling();
  const player = await film.elementHandle();
  await stop(page);
  await lever(page);
  await stop(page, "2");
  expect(await player?.evaluate((v) => v.isConnected)).toBe(true);
  await expect(film).toHaveCount(1);
  await rolling();
  await page.click("#menu");
  await expect(film).toHaveJSProperty("paused", true);
  await page.click("#ok");
  await rolling();
  await page.reload();
  await expect(film).toHaveCount(1);
  await rolling();
  await stop(page, "13");

  await from(page, 100);
  await forceDetails(page, "park", {
    gate: "101",
    left: "1",
    destination: "normal",
    tone: "normal",
  });
  await page.reload();
  await lever(page);
  await expect(film).toHaveCount(1);
  await stop(page);
  await lever(page);
  await expect(page.locator(location)).toHaveCount(0);
  await expect(film).toHaveCount(0);
});

test("談笑の映像を読めないときは、公園の静止画のまま遊べる", async ({
  page,
}) => {
  await page.route("**/assets/night-park-loop.mp4", (route) => route.abort());
  await from(page, 100);
  await arrive(page);
  await park(page, 101);
  await expect(page.locator(loop)).toHaveCount(0);
  await expect(page.locator(".lcd")).toHaveCSS(
    "background-image",
    /night-park[.]jpg/,
  );
  await stop(page);
  await lever(page);
  await park(page, 102, "quiet");
  await expect(page.locator(loop)).toHaveCount(0);
});

test("公園の初回抽選を保持し、16回転で練習へ、32回転で通常へ。最終停止と再読込では舞台を保つ", async ({
  page,
}) => {
  for (const length of [16, 32]) {
    await from(page, 0);
    await page.evaluate(
      (n) => {
        Math.random = () => n;
      },
      length === 16 ? 0.18 : 0.98,
    );
    await arrive(page);
    const draw = (await saved(page)).spin!.park!;
    expect(draw.total).toBe(length);
    if (length === 16)
      expect(draw.cue).toMatchObject({
        left: 8,
        course: { target: 8, marks: [] },
      });
    else expect(draw.cue).toBeNull();
    // Reverse the luck after entry using ordinary misses. The reserved
    // practice course must survive the entire walk, including a reload.
    await page.evaluate(
      (n) => {
        Math.random = () => n;
      },
      length === 16 ? 0.98 : 0.3,
    );
    const speaking: number[] = [];
    for (let turn = 1; turn <= length; turn++) {
      if (turn > 1) await lever(page);
      await expect(page.locator("#stage")).toHaveText(title);
      const current = (await saved(page)).spin!.park!;
      expect(current.left).toBe(length + 1 - turn);
      expect(current.cue).toEqual(draw.cue);
      if (current.gap === 0) {
        speaking.push(turn);
        await expect(page.locator(speech)).toBeVisible();
      } else {
        await expect(page.locator(speech)).toHaveCount(0);
        await expect(page.locator(".lcd > .lyric")).toBeEmpty();
      }
      await stop(page);
      const result = await saved(page);
      expect(result.park?.left).toBe(length - turn);
      expect(result.cue).toEqual(turn === length ? draw.cue : null);
      if (turn === 2 || turn === 7) {
        await page.reload();
        await park(page, turn, current.gap ? "quiet" : "talk");
        expect((await saved(page)).park).toEqual(result.park);
      }
    }
    expect(speaking[0]).toBe(1);
    expect(speaking.slice(-2)).toEqual([length - 1, length]);
    for (let i = 1; i < speaking.length; i++) {
      const interval = speaking[i] - speaking[i - 1];
      expect(interval).toBeLessThanOrEqual(3);
      if (speaking[i] < length - 1) expect(interval).toBeGreaterThanOrEqual(2);
    }
    await park(page, length, draw.cue ? "invite" : "talk");
    await page.reload();
    await park(page, length, draw.cue ? "invite" : "talk");
    await lever(page);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(page.locator(location + ", " + speech)).toHaveCount(0);
    await expect(page.locator("#stage")).not.toHaveText(title);
    if (draw.cue) {
      await expect(page.locator("#practiceBoard")).toBeVisible();
      await expect(page.locator("#count")).toHaveText("1 / 8 G");
    } else {
      await expect(page.locator("#practiceBoard")).toBeHidden();
      await expect(page.locator("#count")).toHaveText(length + 1 + " G");
    }
  }
});

test("小画面で公園の声を読み分け、練習へ誘うのは第3停止のみ。最後の一言はBET・再読込で保持", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [tone, destination, color] of [
    ["normal", "practice", "rgb(20, 36, 63)"],
    ["red", "cz", "rgb(181, 30, 43)"],
    ["special", "normal", "rgb(181, 30, 43)"],
    ["special", "high", "rgb(181, 30, 43)"],
  ] as const) {
    await from(page, 26);
    await forceDetails(page, "park", {
      gate: "101",
      left: "1",
      destination,
      tone,
    });
    await page.reload();
    await expect(page.locator("#queued")).toContainText("夜の公園");
    await page.keyboard.press("b");
    await expect(page.locator(location)).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(0);
    await arrive(page);
    await park(page, 116);
    const lyric = page.locator(speech);
    await expect(lyric).toHaveAttribute("data-park", tone);
    await expect(lyric).toHaveCSS("color", color);
    if (tone !== "normal")
      await expect(lyric).toHaveCSS("box-shadow", /rgb\(241, 58, 72\)/);
    await expect(lyric.locator("[data-speaker] img")).toHaveCount(
      tone === "special" ? 2 : 1,
    );
    if (tone === "special") {
      await expect(lyric).toHaveCSS("box-shadow", /rgb\(249, 145, 66\)/);
      await expect(lyric.locator('[data-speaker="MN"]')).toBeVisible();
      await expect(lyric).toHaveText(
        /せーの、あの曲をもう一度！|今なら、ふたりでつながる！/,
      );
    }
    const inside = await lyric.evaluate((el) => {
      const lcd = el.closest(".lcd")!.getBoundingClientRect();
      return [el, ...el.querySelectorAll("[data-speaker] span")].every(
        (node) => {
          const box = node.getBoundingClientRect();
          return (
            box.left >= lcd.left &&
            box.right <= lcd.right &&
            box.top >= lcd.top &&
            box.bottom <= lcd.bottom
          );
        },
      );
    });
    expect(inside).toBe(true);
    const call = await lyric.innerText();
    const speaker = await lyric.getAttribute("data-actor");
    const pending = (await saved(page)).spin?.park;
    expect(pending?.cue?.prize).toBe(
      destination === "normal"
        ? undefined
        : destination === "practice"
          ? ""
          : destination,
    );
    await stop(page, "13");
    const text = await lyric.innerText();
    if (tone === "normal") expect(text).toBe(call);
    else expect(text).not.toBe(call);
    if (tone === "red")
      await expect(lyric).not.toHaveAttribute("data-actor", speaker!);
    if (tone === "special") await expect(lyric.locator("img")).toHaveCount(2);
    await expect(lyric).toHaveCSS("color", color);
    await page.reload();
    await park(page, 116);
    await expect(page.locator(".spinning")).toHaveCount(1);
    await expect(lyric).toHaveText(text);
    expect((await saved(page)).spin?.park).toEqual(pending);
    const previous = await lyric.getAttribute("data-actor");
    const voice = destination === "normal" ? "talk" : "invite";
    const last = page.locator(".lcd > .lyric");
    const actor = voice === "talk" ? previous! : previous === "M" ? "N" : "M";
    await stop(page, "2");
    const words = voice === "invite" ? await invitation(page) : text;
    await park(page, 116, voice);
    await expect(last).toHaveText(words);
    await expect(last).toHaveAttribute("data-actor", actor);
    await expect(page.locator(cut)).toHaveCount(0);
    await page.keyboard.press("b");
    await expect(last).toHaveText(words);
    await page.reload();
    await park(page, 116, voice);
    await expect(last).toHaveText(words);
    await expect(last).toHaveAttribute("data-actor", actor);
    expect((await saved(page)).park?.left).toBe(0);
    await lever(page);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(page.locator(location + ", " + speech)).toHaveCount(0);
    await expect(page.locator("#practiceBoard")).toBeVisible({
      visible: destination !== "normal",
    });
  }
});

test("先頭の強制ハズレは通常、101回転目のハズレは公園。夜の公園単独指定は1回転目から", async ({
  page,
}) => {
  await forceNext(page, "miss");
  await lever(page);
  await expect(page.locator(location)).toHaveCount(0);
  await stop(page);
  await from(page, 100);
  await forceNext(page, "miss");
  await arrive(page);
  await park(page, 101);
  await stop(page);
  await from(page, 17);
  await forceNext(page, "park");
  await arrive(page);
  await park(page, 1);
  expect((await saved(page)).spin?.park).toMatchObject({
    gate: 1,
    left: 32,
    total: 32,
  });
});

test("公園のレア小役はびっくりナビを出さず、赤い掛け合いを停止ごとに進める。次のハズレは普段の声へ戻る", async ({
  page,
}) => {
  const lyric = page.locator(speech);
  for (const role of ["cherry", "melon", "chance", "strong"] as const) {
    await from(page, 100);
    await arrive(page);
    await park(page, 101);
    await stop(page);
    await forceNext(page, role);
    await lever(page);
    await park(page, 102);
    expect((await saved(page)).spin).toMatchObject({ role });
    await expect(page.locator("#bonusOrder")).toBeHidden();
    await expect(lyric).toHaveAttribute("data-park", "red");
    await expect(lyric).toHaveCSS("color", "rgb(181, 30, 43)");
    const call = await lyric.innerText();
    await stop(page, "12");
    await expect(lyric).not.toHaveText(call);
    const reply = await lyric.innerText();
    await page.reload();
    await expect(page.locator(".spinning")).toHaveCount(1);
    await expect(lyric).toHaveText(reply);
    await expect(page.locator("#bonusOrder")).toBeHidden();
    await stop(page, "3");
    await expect(lyric).toHaveText(reply);
    await forceNext(page, "miss");
    await lever(page);
    await expect(page.locator('.lyric[data-park="red"]')).toHaveCount(0);
    await stop(page);
  }
});
