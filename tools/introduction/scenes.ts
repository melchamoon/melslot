import assert from "node:assert/strict";
import { type Locator, type Page } from "@playwright/test";
import { startDebug, stopDebug } from "../../src/debug/draw.ts";
import { describe } from "../../src/debug/draw-plans.ts";
import { debugPreferences } from "../../src/debug/preferences.ts";
import { initial } from "../../src/engine/game.ts";
import { decideJudge } from "../../src/engine/live-judge.ts";
import { mineLoads } from "../../src/engine/sky.ts";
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
import type { Draft } from "../../src/debug/draw-fields.ts";

function setup() {
  const s = initial();
  const debug = debugPreferences();
  // What the next lever draws, here or in the recorded game.
  function queue(flag: Flag, details?: Draft) {
    debug.force = flag;
    if (!details) return;
    const draw = describe(flag, details);
    assert(draw.plan);
    for (const [name, value] of Object.entries(details))
      assert.equal(draw.data[name], value, name);
    debug.details = draw.data;
  }
  function turn(flag: Flag, details?: Draft) {
    queue(flag, details);
    assert(
      startDebug(s, debug, () => 0.93),
      flag,
    );
    const order = s.spin?.nav ?? [0, 1, 2];
    for (const i of order) assert(stopDebug(s, debug, i), flag);
  }
  return {
    s,
    seed: { s, debug, sound: false, levels: {} } satisfies Snapshot,
    queue,
    turn,
  };
}

function judge(kind: "blue" | "double" | "drive") {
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

// The machine of the end card celebrates the bonus whose song plays there.
export function cabinetSeed() {
  const { s, seed } = judge("double");
  assert(decideJudge(s, () => 0.93, "double"));
  return seed;
}

interface Scene {
  name: string;
  seed(): Snapshot;
  prepare?(this: void, game: Cabinet): Promise<void>;
  start?(this: void, game: Cabinet): Promise<SceneStart>;
  play(this: void, game: Cabinet, time: number): Promise<void>;
}

export interface SceneStart {
  time: number;
}

export class Cabinet {
  readonly operations: { frame: number; key: string }[] = [];
  readonly page: Page;
  readonly now: () => number;
  readonly wait: (ms: number) => Promise<void>;
  constructor(
    page: Page,
    now: () => number,
    wait: (ms: number) => Promise<void>,
  ) {
    this.page = page;
    this.now = now;
    this.wait = wait;
  }

  async until(
    check: () => Promise<boolean>,
    description: string,
    timeout = 10000,
  ) {
    const deadline = this.now() + timeout;
    do {
      if (await check()) return;
      await this.wait(1000 / 30);
    } while (this.now() <= deadline);
    throw Error("Scene timed out: " + description);
  }

  expect(locator: Locator) {
    const check = (test: () => Promise<boolean>, message: string) =>
      this.until(test, locator.toString() + " " + message);
    const text = async () =>
      (await locator.allTextContents()).join("").replace(/\s+/g, " ").trim();
    const attr = (name: string) =>
      locator.evaluateAll(
        (nodes, attribute) => nodes[0]?.getAttribute(attribute) ?? null,
        name,
      );
    return {
      toHaveText: (value: string) =>
        check(async () => (await text()) === value, value),
      toContainText: (value: string) =>
        check(async () => (await text()).includes(value), value),
      toHaveAttribute: (name: string, value: string) =>
        check(async () => (await attr(name)) === value, name + "=" + value),
      not: {
        toHaveAttribute: (name: string) =>
          check(async () => (await attr(name)) === null, "without " + name),
      },
      toHaveCount: (value: number) =>
        check(async () => (await locator.count()) === value, "count " + value),
      toBeVisible: () => check(() => locator.isVisible(), "visible"),
      toBeHidden: () =>
        check(async () => !(await locator.isVisible()), "hidden"),
      toBeEnabled: () => check(() => locator.isEnabled(), "enabled"),
      toHaveAccessibleName: (value: string) =>
        check(
          async () => (await locator.getAttribute("aria-label")) === value,
          value,
        ),
    };
  }

  async press(keyName: string) {
    this.operations.push({
      frame: Math.round((this.now() * 30) / 1000),
      key: keyName,
    });
    await this.page.keyboard.press(keyName);
  }

  async lever() {
    const panel = this.page.locator("#lowerPanel");
    if ((await panel.getAttribute("data-action")) === "bet")
      await this.press("b");
    await this.press("Space");
  }

  async stops(order = [0, 2, 1], aimMelon = false) {
    const buttons = this.page.locator(".stops button");
    for (const reel of order) {
      await this.expect(buttons.nth(reel)).toBeEnabled();
      if (aimMelon) await this.aimMelon(reel);
      else await this.press(String(reel + 1));
      await this.wait(650);
    }
  }

  async aimMelon(reel: number) {
    const saved = await this.state();
    assert.equal(saved.spin?.role, "melon");
    const row = winningRows("melon", false, reel)[0];
    const interval = period / stopCount;
    const phases: number[] = [];
    for (let step = 1; step <= stopCount; step++) {
      const candidate = structuredClone(saved);
      land(candidate, reel, (step - 0.5) * interval);
      if (symbolAt(reel, candidate.positions[reel], row) === roles.melon[2])
        phases.push(step);
    }
    assert(phases.length, "No watermelon stop phase");
    const reelNode = this.page.locator(".reel").nth(reel);
    await this.until(
      async () =>
        reelNode.evaluate(
          (
            node,
            { phases: allowed, period: revolutionMs, interval: stepMs },
          ) => {
            const animation = node.firstElementChild?.getAnimations()[0];
            if (!animation || !(node instanceof HTMLElement))
              throw Error("Reel is not spinning");
            const time = animation.currentTime;
            if (typeof time !== "number") return false;
            const phase = Math.ceil((time % revolutionMs) / stepMs);
            if (!allowed.includes(phase)) return false;
            node.click();
            return true;
          },
          { phases, period, interval },
        ),
      "watermelon stop phase",
      3 * period,
    );
    this.operations.push({
      frame: Math.round((this.now() * 30) / 1000),
      key: String(reel + 1),
    });
    return this.now();
  }

  state() {
    return this.page.evaluate((save) => {
      const saved: Snapshot = JSON.parse(window.testSave.getItem(save)!);
      return saved.s;
    }, key);
  }

  async reserve(flag: Flag, roll: number) {
    await this.page.evaluate(
      ({ flag: queued, roll: value, save }) => {
        document
          .querySelector<HTMLButtonElement>(`[data-draw="flag:${queued}"]`)!
          .click();
        const saved: Snapshot = JSON.parse(window.testSave.getItem(save)!);
        if (saved.debug?.force !== queued)
          throw Error("Could not queue draw: " + queued);
        Math.random = () => value;
      },
      { flag, roll, save: key },
    );
  }
}

export const scenes: Scene[] = [
  {
    name: "通常時・髪に挟んでた！",
    seed() {
      const { s, seed, queue } = setup();
      Object.assign(s, { since: 50, games: 1207 });
      queue("boost", {
        boostPhase: "first",
        boostTalk: "daily.invite.stick",
      });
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
        '#cueShot[data-kind="stick"][data-beat="show"]',
      );
      await game.expect(shot.locator("img")).toBeVisible();
      await game
        .expect(game.page.locator(".lcd > .lyric"))
        .toHaveText("あ、髪に挟んでた！");
      await game.expect(game.page.locator(".spinning")).toHaveCount(0);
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
        await game
          .expect(game.page.locator("#count"))
          .toHaveText(`残り ${left} G`);
        await game.wait(left === 3 ? 1050 : 480);
        await game.stops();
      }
      await game
        .expect(game.page.locator("#suspense"))
        .toContainText("最後の一音");
      await game.wait(850);
      await game.lever();
      const frame = game.page.locator(".frame");
      await game.expect(frame).toHaveAttribute("data-reveal", "session");
      await game.expect(frame).not.toHaveAttribute("data-reveal");
      await game
        .expect(game.page.locator("#stage"))
        .toContainText("セッション");
      await game.wait(2100);
    },
  },
  {
    name: "ST・ツインインパクトからLIVE JUDGE・赤7ダブル当選",
    seed() {
      const { s, seed, turn } = setup();
      turn("hold", {
        phase: "main",
        hold: "judge",
        move: "6",
        cutIn: "red",
        holdTotal: "4",
        holdLeft: "1",
        kind: "double",
      });
      assert.equal(s.hold?.move, 6);
      assert.equal(s.hold.left, 1);
      assert.equal(s.hold.cutIn, "red");
      assert(s.hold.right);
      return seed;
    },
    async start(game) {
      const time = game.now();
      await game.lever();
      await game
        .expect(game.page.locator("#stStory"))
        .toHaveAttribute("data-step", "final");
      return { time };
    },
    async play(game) {
      const story = game.page.locator("#stStory");
      await game
        .expect(story.locator(":scope > b"))
        .toHaveText("ツインインパクト");
      await game.wait(1400);
      await game
        .expect(game.page.locator(".stops button").first())
        .toBeEnabled();
      await game.press("1");
      await game
        .expect(story.locator('.st-last-cut[data-cut="red"][data-face="duo"]'))
        .toBeVisible();
      await game.wait(650);
      await game.stops([1, 2]);
      await game.expect(story).toHaveAttribute("data-step", "suspense");
      await game
        .expect(game.page.locator("#suspense[data-shout] svg"))
        .toHaveAccessibleName("決めろ、二人で！");
      await game.wait(850);
      await game.lever();
      const frame = game.page.locator(".frame");
      await game.expect(frame).toHaveAttribute("data-reveal", "align");
      await game.expect(frame).toHaveAttribute("data-reveal", "session");
      await game.expect(frame).not.toHaveAttribute("data-reveal");
      const award = game.page.locator(
        '#awardArt[data-confirmed][data-kind="judge"]',
      );
      await game.expect(award).toBeVisible();
      await game.expect(award.locator("strong")).toHaveText("ボーナス確定");
      await game.expect(story.locator(".st-win")).toHaveText("ユニゾン成功！");
      await game.wait(1450);
      await game.stops([0, 1, 2]);

      await game.reserve("miss", 0.93);
      const time = game.now();
      await game.lever();
      const panel = game.page.locator("#judgeView");
      await game.expect(panel).toHaveAttribute("data-step", "live");
      assert.equal((await game.state()).spin?.role, "miss");
      await game.wait(Math.max(0, time + 1650 - game.now()));
      await game.stops([0, 1, 2]);
      await game.expect(panel).toHaveAttribute("data-step", "ready");
      const settled = await game.state();
      assert.equal(settled.lastRole, "miss");
      assert.equal(settled.pay, 0);
      await game.wait(400);
      await game.lever();
      await game.expect(panel).toHaveAttribute("data-step", "align");
      await game.expect(panel).toHaveAttribute("data-step", "seven");
      await game.expect(panel.locator(".judge-title")).toHaveText("W BONUS");
      const awarded = await game.state();
      assert.equal(awarded.judge?.kind, "double");
      assert.deepEqual(awarded.positions, sevenPositions("double"));
      await game.wait(2700);
    },
  },
  {
    name: "SKY BONUS・STAR MINE",
    seed() {
      const { s, seed, turn } = judge("blue");
      assert(decideJudge(s, () => 0.93, "blue"));
      for (let i = 0; i < mineLoads; i++) turn("miss");
      return seed;
    },
    async prepare(game) {
      await game.reserve("melon", 0.93);
      await game.lever();
      await game
        .expect(game.page.locator("#skyView canvas"))
        .toHaveAttribute("data-ready", "");
      await game.expect(game.page.locator("#bonusStart")).toBeHidden();
    },
    async play(game) {
      const stage = game.page.locator("#skyView");
      await game.wait(1600);
      await game.stops([0, 1, 2], true);
      await game.expect(stage).toHaveAttribute("data-state", "total");
      const settled = await game.state();
      assert.equal(settled.lastRole, "melon");
      assert.equal(settled.pay, roles.melon[1]);
      const total = settled.amountResult?.value;
      assert(total);
      await game.expect(stage).toHaveAttribute("data-total", String(total));
      await game.wait(1200);
    },
  },
  {
    name: "LIVE JUDGE・DUAL DRIVEの暗転",
    seed: () => judge("drive").seed,
    async prepare(game) {
      await game.reserve("melon", 0.93);
      const time = game.now();
      await game.lever();
      await game
        .expect(game.page.locator("#judgeView"))
        .toHaveAttribute("data-step", "live");
      await game.wait(Math.max(0, time + 1350 - game.now()));
      await game.stops([0, 1], true);
    },
    async start(game) {
      const time = await game.aimMelon(2);
      return { time };
    },
    async play(game, time) {
      const panel = game.page.locator("#judgeView");
      const settled = await game.state();
      assert.equal(settled.lastRole, "melon");
      assert.equal(settled.pay, roles.melon[1]);
      await game.expect(panel).toHaveAttribute("data-step", "ready");
      await game.expect(panel).toContainText("LIVE JUDGE");
      await game.wait(Math.max(0, time + 2050 - game.now()));
      await game.lever();
      await game
        .expect(game.page.locator("#driveEntry:not([data-strike])"))
        .toBeVisible();
      await game
        .expect(game.page.locator('#judgeView[data-step="ready"]'))
        .toBeHidden();
      await game.wait(1050);
      await game
        .expect(game.page.locator("#driveEntry:not([data-strike])"))
        .toBeVisible();
    },
  },
];
