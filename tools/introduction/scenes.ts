import assert from "node:assert/strict";
import { expect, type Page } from "@playwright/test";
import { startDebug, stopDebug } from "../../src/debug/draw.ts";
import { describe } from "../../src/debug/draw-plans.ts";
import { debugPreferences } from "../../src/debug/preferences.ts";
import { initial } from "../../src/engine/game.ts";
import { decideJudge } from "../../src/engine/live-judge.ts";
import type { Flag, Snapshot } from "../../src/engine/types.ts";
import { key } from "../../src/storage.ts";
import { categoryOf, type Draft } from "../../src/debug/draw-fields.ts";
import { beforeSettlement, holdScene } from "../../src/scene-view.ts";

function setup() {
  const s = initial();
  const debug = debugPreferences();
  function turn(flag: Flag, details?: Draft) {
    debug.force = flag;
    if (details) {
      const draw = describe(flag, details);
      assert(draw.plan);
      for (const [name, value] of Object.entries(details))
        assert.equal(draw.data[name], value, name);
      debug.details = draw.data;
    }
    assert(
      startDebug(s, debug, () => 0.93),
      flag,
    );
    const order = s.spin?.nav ?? [0, 1, 2];
    for (const i of order.slice(0, -1)) assert(stopDebug(s, debug, i), flag);
    const before = beforeSettlement(s);
    assert(stopDebug(s, debug, order.at(-1)!), flag);
    return before;
  }
  return {
    s,
    seed: { s, debug, sound: false, levels: {} } satisfies Snapshot,
    turn,
  };
}

function judge(kind: "double" | "blue" | "drive") {
  const game = setup();
  if (kind === "drive") game.turn("legend");
  else game.turn("judge", { kind });
  game.turn("miss"); // Confirmation card
  if (kind !== "drive") {
    game.turn("miss"); // LIVE JUDGE
    assert.equal(game.s.judge?.step, "ready");
  }
  return game;
}

interface Scene {
  name: string;
  seed(): Snapshot;
  prepare?(game: Cabinet): Promise<void>;
  play(game: Cabinet): Promise<void>;
}

export class Cabinet {
  readonly page: Page;
  constructor(page: Page) {
    this.page = page;
  }

  wait(ms: number) {
    return this.page.waitForTimeout(ms);
  }

  async lever() {
    const panel = this.page.locator("#lowerPanel");
    if ((await panel.getAttribute("data-action")) === "bet")
      await this.page.keyboard.press("b");
    await this.page.keyboard.press("Space");
  }

  async stops(order = [0, 2, 1], afterLast = 650) {
    const buttons = this.page.locator(".stops button");
    for (const reel of order) {
      await expect(buttons.nth(reel)).toBeEnabled();
      await this.page.keyboard.press(String(reel + 1));
      await this.wait(reel === order.at(-1) ? afterLast : 650);
    }
  }

  state() {
    return this.page.evaluate((save) => {
      const saved: Snapshot = JSON.parse(localStorage.getItem(save)!);
      return saved.s;
    }, key);
  }

  async reserve(flag: Flag, roll: number) {
    await this.page.evaluate(
      ({ flag: queued, group, roll: value, save }) => {
        document
          .querySelector<HTMLButtonElement>(
            '[data-force-group="' + group + '"]',
          )!
          .click();
        const select = document.querySelector<HTMLSelectElement>("#force")!;
        select.value = queued;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        document.querySelector<HTMLButtonElement>("#queueFlag")!.click();
        const saved: Snapshot = JSON.parse(localStorage.getItem(save)!);
        if (saved.debug?.force !== queued)
          throw Error("Could not queue draw: " + queued);
        Math.random = () => value;
      },
      { flag, group: categoryOf(flag), roll, save: key },
    );
  }
}

export const scenes: Scene[] = [
  {
    name: "通常時・髪に挟んでた！",
    seed() {
      // The normal dialogue rotates by total games.
      const { s, seed } = setup();
      Object.assign(s, { since: 50, games: 1207 });
      return seed;
    },
    async play(game) {
      await game.lever();
      await game.wait(600);
      await game.stops();
      await game.lever();
      await game.wait(600);
      await game.stops();
      const shot = game.page.locator(
        '#cueShot[data-kind="stick"][data-beat="found"]',
      );
      await expect(shot.locator("img")).toBeVisible();
      await expect(game.page.locator(".lcd > .lyric")).toHaveText(
        "あ、髪に挟んでた！",
      );
      await expect(game.page.locator(".spinning")).toHaveCount(0);
      await game.wait(1650);
    },
  },
  {
    name: "練習・楽曲チャレンジ3G成功",
    seed() {
      const { s, seed, turn } = setup();
      turn("practice8", { game: "8", track: "drum", prize: "cz" });
      turn("miss");
      assert(s.cue);
      return seed;
    },
    async play(game) {
      for (const left of [3, 2, 1]) {
        await game.lever();
        await expect(game.page.locator("#count")).toHaveText(`残り ${left} G`);
        await game.wait(left === 3 ? 1050 : 480);
        await game.stops();
      }
      await expect(game.page.locator("#suspense")).toContainText("最後の一音");
      await game.wait(850);
      await game.lever();
      const frame = game.page.locator(".frame");
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(frame).not.toHaveAttribute("data-reveal");
      await expect(game.page.locator("#stage")).toContainText("セッション");
      await game.wait(2100);
    },
  },
  {
    name: "セッション・赤フリーズから当選",
    seed() {
      const { s, seed, turn } = setup();
      const before = turn("high", {
        game: "4",
        result: "now",
        role: "miss",
        freeze: "red",
      });
      holdScene(s, before);
      assert.equal(s.czFreeze, "red");
      return seed;
    },
    async play(game) {
      const award = game.page.locator("#awardArt");
      await expect(game.page.locator("#stage")).toHaveText("超セッション");
      await expect(game.page.locator("#suspense")).toBeVisible();
      await expect(award).toBeHidden();
      await game.wait(500);
      await game.lever();
      const frame = game.page.locator(".frame");
      await expect(frame).toHaveAttribute("data-reveal", "freeze");
      await expect(frame).toHaveAttribute("data-glow", "red");
      await expect(award).toBeHidden();
      await expect(frame).toHaveAttribute("data-reveal", "align");
      await expect(frame).toHaveAttribute("data-reveal", "session");
      await expect(frame).not.toHaveAttribute("data-reveal");
      await expect(
        game.page.locator('#awardArt[data-confirmed][data-kind="opening"]'),
      ).toBeVisible();
      assert.equal((await game.state()).bonusType, "opening");
      await game.wait(1000);
      await game.stops();
      await game.wait(1450);
    },
  },
  {
    name: "ダブルボーナス・突入と押し順ナビ1G",
    seed: () => judge("double").seed,
    async play(game) {
      await game.lever();
      const frame = game.page.locator(".frame");
      await expect(frame).toHaveAttribute("data-seven", "double");
      await expect(frame).not.toHaveAttribute("data-reveal");
      const before = await game.state();
      assert.equal(before.bonusType, "double");
      await expect(game.page.locator(".judge-title")).toContainText(
        /W BONUS|ダブル/,
      );
      await game.wait(650);
      await game.reserve("orderBell", 0.24);
      await game.lever();
      await expect(game.page.locator("#bonusOrder > span:visible")).toHaveCount(
        3,
      );
      const order = (await game.state()).spin?.nav;
      assert.equal(order?.length, 3);
      await game.wait(800);
      await game.stops(order);
      assert.equal((await game.state()).games, before.games + 1);
      await game.wait(550);
    },
  },
  {
    name: "ライブ RUSH 突入",
    seed() {
      const { s, seed, turn } = setup();
      turn("high", { result: "now", role: "miss", freeze: "red" });
      while (!s.bonusResult && s.games < 20) turn("bell");
      assert.equal(s.bonusResult?.kind, "opening");
      return seed;
    },
    async play(game) {
      await game.lever();
      const title = game.page.locator("#encoreStart > strong");
      await expect(title).toHaveText("ライブRUSH！");
      await expect(title).toBeHidden();
      await game.wait(650);
      await game.stops();
    },
  },
  {
    name: "SKY BONUS・＋300枚",
    seed() {
      const { s, seed } = judge("blue");
      assert(decideJudge(s, () => 0.93, "blue"));
      return seed;
    },
    async prepare(game) {
      await game.reserve("melon", 0.93);
      await game.lever();
      await expect(game.page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "amount",
      );
      await expect(game.page.locator(".sky-outgoing-art")).toHaveCount(0);
      await expect(game.page.locator("#bonusStart")).toBeHidden();
    },
    async play(game) {
      await expect(game.page.locator(".judge-title")).toHaveText("SKY BONUS");
      await game.wait(800);
      await game.stops();
      const gain = game.page.locator(".judge-add");
      await expect(gain).toHaveText("＋300");
      await expect(gain).toBeVisible();
      assert.equal((await game.state()).amount?.gain, 300);
      await game.wait(3200);
    },
  },
  {
    name: "LIVE JUDGE・DUAL DRIVEの暗転",
    seed: () => judge("drive").seed,
    async play(game) {
      await game.wait(650);
      await game.lever();
      const panel = game.page.locator("#judgeView");
      await expect(panel).toHaveAttribute("data-step", "live");
      await game.wait(750);
      await game.stops([0, 2, 1], 0);
      await expect(panel).toHaveAttribute("data-step", "ready");
      await expect(panel).toContainText("LIVE JUDGE");
      await game.lever();
      await expect(
        game.page.locator("#driveEntry:not([data-strike])"),
      ).toBeVisible();
      await expect(
        game.page.locator('#judgeView[data-step="ready"]'),
      ).toBeHidden();
      await game.wait(750);
      await expect(
        game.page.locator("#driveEntry:not([data-strike])"),
      ).toBeVisible();
    },
  },
];
