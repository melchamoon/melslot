import assert from "node:assert/strict";
import { expect, type Page } from "@playwright/test";
import { startDebug, stopDebug } from "../../src/debug/draw.ts";
import { describe } from "../../src/debug/draw-plans.ts";
import { debugPreferences } from "../../src/debug/preferences.ts";
import { initial } from "../../src/engine/game.ts";
import { decideJudge } from "../../src/engine/live-judge.ts";
import {
  land,
  period,
  sevenPositions,
  stopCount,
  symbolAt,
  winningRows,
} from "../../src/engine/reels.ts";
import { roles } from "../../src/engine/rules.ts";
import type { Flag, Snapshot } from "../../src/engine/types.ts";
import { key } from "../../src/storage.ts";
import { categoryOf, type Draft } from "../../src/debug/draw-fields.ts";
import { beforeSettlement, holdScene } from "../../src/scene-view.ts";
import { stMusicDelay } from "../../src/st-music.ts";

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

function judge(kind: "blue" | "drive") {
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

function afterPrologue() {
  const game = setup();
  const { s, turn } = game;
  turn("high", { game: "4", result: "now", role: "miss", freeze: "red" });
  while (!s.bonusResult && s.games < 20) turn("bell");
  assert.equal(s.bonusResult?.kind, "opening");
  return game;
}

const judgeFirstStopDelay = 1350;

interface Scene {
  name: string;
  seed(): Snapshot;
  prepare?(game: Cabinet): Promise<void>;
  start?(this: void, game: Cabinet): Promise<SceneStart>;
  play(this: void, game: Cabinet, time: number): Promise<void>;
}

export interface SceneStart {
  time: number;
  frameFrom: number;
}

export class Cabinet {
  readonly page: Page;
  constructor(page: Page) {
    this.page = page;
  }

  wait(ms: number) {
    return this.page.waitForTimeout(ms);
  }

  paintedAt() {
    return this.page.evaluate(async () => {
      // Allow the scene change to be painted before accepting camera frames.
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return performance.timeOrigin + performance.now();
    });
  }

  async lever() {
    const panel = this.page.locator("#lowerPanel");
    if ((await panel.getAttribute("data-action")) === "bet")
      await this.page.keyboard.press("b");
    await this.page.keyboard.press("Space");
  }

  async stops(order = [0, 2, 1], aimMelon = false) {
    const buttons = this.page.locator(".stops button");
    for (const reel of order) {
      await expect(buttons.nth(reel)).toBeEnabled();
      if (aimMelon) await this.aimMelon(reel);
      else await this.page.keyboard.press(String(reel + 1));
      await this.wait(650);
    }
  }

  async aimMelon(reel: number) {
    const saved = await this.state();
    assert.equal(saved.spin?.role, "melon");
    const row = winningRows("melon", false, reel)[0];
    const interval = period / stopCount;
    const phases = [];
    for (let step = 1; step <= stopCount; step++) {
      const candidate = structuredClone(saved);
      land(candidate, reel, (step - 0.5) * interval);
      if (symbolAt(reel, candidate.positions[reel], row) === roles.melon[2])
        phases.push(step);
    }
    assert(phases.length, "No watermelon stop phase");
    return this.page
      .locator(".reel")
      .nth(reel)
      .evaluate(
        async (
          node,
          { phases: allowed, period: revolutionMs, interval: stepMs },
        ) => {
          const animation = node.firstElementChild?.getAnimations()[0];
          if (!animation || !(node instanceof HTMLElement))
            throw Error("Reel is not spinning");
          const deadline = performance.now() + 3 * revolutionMs;
          while (performance.now() < deadline) {
            const time = animation.currentTime;
            if (typeof time === "number") {
              const phase = Math.ceil((time % revolutionMs) / stepMs);
              if (allowed.includes(phase)) {
                const at = performance.timeOrigin + performance.now();
                node.click();
                return at;
              }
            }
            await new Promise(requestAnimationFrame);
          }
          throw Error("Watermelon stop timing was missed");
        },
        { phases, period, interval },
      );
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
    name: "LIVE JUDGE・赤7ダブル当選",
    seed() {
      const { s, seed, turn } = afterPrologue();
      turn("miss"); // First ST game after the opening title.
      turn("judge", { kind: "double" });
      turn("miss"); // Confirmation card.
      assert.equal(s.judge?.step, "win");
      return seed;
    },
    async prepare(game) {
      await game.reserve("melon", 0.93);
    },
    async start(game) {
      const time = Date.now();
      await game.lever();
      await expect(game.page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "live",
      );
      return { time, frameFrom: await game.paintedAt() };
    },
    async play(game, time) {
      const panel = game.page.locator("#judgeView");
      await game.wait(Math.max(0, time + judgeFirstStopDelay - Date.now()));
      await game.stops([0, 1, 2], true);
      await expect(panel).toHaveAttribute("data-step", "ready");
      const settled = await game.state();
      assert.equal(settled.lastRole, "melon");
      assert.equal(settled.pay, roles.melon[1]);
      await game.wait(400);
      await game.lever();
      await expect(panel).toHaveAttribute("data-step", "align");
      await expect(panel).toHaveAttribute("data-step", "seven");
      await expect(panel.locator(".judge-title")).toHaveText("W BONUS");
      const awarded = await game.state();
      assert.equal(awarded.judge?.kind, "double");
      assert.deepEqual(awarded.positions, sevenPositions("double"));
      await game.wait(2700);
    },
  },
  {
    name: "ライブ RUSH 突入",
    seed: () => afterPrologue().seed,
    async prepare(game) {
      // Exclude the settled result from the outgoing still as well as the LCD.
      await game.page.addStyleTag({
        content: "#bonusResult{visibility:hidden!important}",
      });
    },
    async start(game) {
      const time = Date.now();
      await game.lever();
      const title = game.page.locator("#encoreStart > strong");
      await expect(title).toHaveText("ライブRUSH！");
      await expect(game.page.locator("#bonusResult")).toHaveAttribute(
        "hidden",
        "",
      );
      return { time, frameFrom: await game.paintedAt() };
    },
    async play(game, time) {
      await expect(game.page.locator("#encoreStart > strong")).toBeHidden();
      await game.wait(Math.max(0, time + stMusicDelay - Date.now()));
      await expect(game.page.locator(".spinning")).toHaveCount(3);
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
      await game.stops([0, 1, 2], true);
      const gain = game.page.locator(".judge-add");
      await expect(gain).toHaveText("＋300");
      await expect(gain).toBeVisible();
      const settled = await game.state();
      assert.equal(settled.lastRole, "melon");
      assert.equal(settled.pay, roles.melon[1]);
      assert.equal(settled.amount?.gain, 300);
      await game.wait(3200);
    },
  },
  {
    name: "LIVE JUDGE・DUAL DRIVEの暗転",
    seed: () => judge("drive").seed,
    async prepare(game) {
      await game.reserve("melon", 0.93);
      const time = Date.now();
      await game.lever();
      await expect(game.page.locator("#judgeView")).toHaveAttribute(
        "data-step",
        "live",
      );
      await game.wait(Math.max(0, time + judgeFirstStopDelay - Date.now()));
      await game.stops([0, 1], true);
    },
    async start(game) {
      const time = await game.aimMelon(2);
      return { time, frameFrom: time };
    },
    async play(game, time) {
      const panel = game.page.locator("#judgeView");
      const settled = await game.state();
      assert.equal(settled.lastRole, "melon");
      assert.equal(settled.pay, roles.melon[1]);
      await expect(panel).toHaveAttribute("data-step", "ready");
      await expect(panel).toContainText("LIVE JUDGE");
      await game.wait(Math.max(0, time + 1050 - Date.now()));
      await game.lever();
      await expect(
        game.page.locator("#driveEntry:not([data-strike])"),
      ).toBeVisible();
      await expect(
        game.page.locator('#judgeView[data-step="ready"]'),
      ).toBeHidden();
      await game.wait(1050);
      await expect(
        game.page.locator("#driveEntry:not([data-strike])"),
      ).toBeVisible();
    },
  },
];
