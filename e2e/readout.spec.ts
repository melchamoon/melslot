import { addSaveInitScript } from "./save-script.ts";
import { finishDriveJudge, fixTalkDraw } from "../test/support.ts";
import type { Locator, Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { enterBonus } from "./bonus-entry.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { talkRolls } from "./talks.ts";

function play(s: GameState, flag: Flag, random = 0.93) {
  start(s, flag, () => random);
  for (const index of s.spin!.nav ?? [0, 1, 2]) stop(s, index);
}

function saveGame(s: GameState) {
  window.testSave.setItem(
    "melslot.v3",
    JSON.stringify({ s, levels: {}, sound: false }),
  );
}

// Independent layouts need just one navigation. Dispose the seed after
// opening so a later reload would read the game's own progress.
async function openSaved(page: Page, state: GameState) {
  const seed = await addSaveInitScript(page, saveGame, state);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await seed.dispose();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("#stage")).not.toBeEmpty();
}

async function load(page: Page, state: GameState) {
  await page.evaluate(saveGame, state);
  await page.reload();
  await expect(page.locator("#stage")).not.toBeEmpty();
}

for (const kind of ["LAST", "SKY BONUS"] as const) {
  test(`${kind}の上部の枚数表示は4桁までラベルと数字の左端を固定する`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const s = initial();
    const sky = kind === "SKY BONUS";
    let zero: GameState | undefined;
    if (sky) {
      play(s, "judge");
      play(s, "miss");
      play(s, "miss");
      expect(decideJudge(s, () => 0.3, "blue")).toBe(true);
      zero = structuredClone(s);
      start(zero, "miss", () => 0.93);
      for (let round = 0; round < 4; round++) play(s, "cherry");
      start(s, "miss", () => 0.93);
    } else {
      play(s, "legend");
      play(s, "miss");
      finishDriveJudge(s);
      for (let round = 0; round < 7; round++) play(s, "miss", 0.7);
      play(s, "bell");
    }
    await openSaved(page, s);
    const counter = page.locator(sky ? ".judge-medals" : "#count");
    const digits = counter.locator(
      sky ? ".judge-value > span" : "[data-digit]",
    );
    await expect(digits).toHaveText(/^\d,?\d{3}$/);
    const left = (await counter.boundingBox())!.x;
    const digitsLeft = (await digits.boundingBox())!.x;
    if (!sky) {
      for (let round = 0; round < 3; round++) play(s, "bell");
    }
    await load(page, zero ?? s);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await expect(digits).toHaveText(sky ? "0" : String(s.left));
    expect((await counter.boundingBox())!.x).toBeCloseTo(left, 1);
    expect((await digits.boundingBox())!.x).toBeCloseTo(digitsLeft, 1);
  });
}

test("G数は濃紺のまま、セッションの最終Gだけ文字と下線を淡い金色にする", async ({
  page,
}) => {
  await page.goto("/");
  const count = page.locator("#count");
  const tone = () =>
    count.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        text: style.color,
        line: style.borderBottomColor,
        ink: style.backgroundColor,
        fill: style.backgroundImage,
        shadow: style.textShadow,
      };
    });
  await expect(count).toBeVisible();
  const standard = await tone();
  expect(standard).toMatchObject({
    text: "rgb(237, 243, 247)",
    line: "rgb(140, 166, 180)",
    fill: "none",
  });
  expect(standard.ink).toMatch(/^rgba\(8, 24, 41, 0\.8/);
  const header = page.locator("#stage");
  const normal = await header.evaluate(
    (el) => getComputedStyle(el).backgroundImage,
  );
  for (const mode of ["legend", "extra", "high"] as const) {
    const s = initial();
    play(s, mode);
    play(s, "miss");
    if (mode === "legend") finishDriveJudge(s);
    if (mode === "high") s.left = 1;
    start(s, "miss", () => 0.99);
    await load(page, s);
    await expect(page.locator("#phrase")).toHaveCount(0);
    if (mode === "legend") {
      await expect(count).toBeHidden();
      await expect(page.locator("#driveTotal")).toBeVisible();
      continue;
    }
    await expect(count).toBeVisible();
    if (mode === "extra") {
      await expect(count).toHaveText("残り 9 G");
      expect(await tone()).toEqual(standard);
      continue;
    }
    await expect(count).toHaveText("残り 1 G");
    await expect(header).toHaveCSS("border-bottom-color", "rgb(255, 228, 112)");
    expect(await tone()).toEqual({
      ...standard,
      text: "rgb(255, 235, 188)",
      line: "rgb(212, 183, 126)",
    });
    for (const key of "123") await page.keyboard.press(key);
    await expect(page.locator("#suspense")).toBeHidden();
    await expect(count).toHaveText("残り 0 G");
    expect(await tone()).toEqual(standard);
    await expect(header).not.toHaveCSS("background-image", normal);
  }
});

// Check the actual portrait frame. The img inside it intentionally overflows.
function collisions(lcd: HTMLElement) {
  const frame = lcd.getBoundingClientRect();
  const areas = [
    "#stage",
    "#count",
    "#points > span",
    "#points b",
    ".judge-medals",
    ".judge-add",
    "#stamp",
    "#skills",
    "#driveTotal",
    "#stStory > b",
    "#gifts",
    "#practiceBoard",
    "#songSteps",
    ".lyric",
    ".lyric [data-speaker]",
  ];
  const visible = areas.flatMap((name) => {
    const el = lcd.querySelector<HTMLElement>(name);
    if (!el?.offsetHeight || getComputedStyle(el).visibility === "hidden")
      return [];
    return [{ name, el, rect: el.getBoundingClientRect() }];
  });
  const issues: string[] = [];
  for (const [i, { name, el, rect: a }] of visible.entries()) {
    if (
      a.left < frame.left - 1 ||
      a.right > frame.right + 1 ||
      a.y < frame.y - 1 ||
      a.bottom > frame.bottom + 1
    )
      issues.push(name + " outside LCD");
    if (el.scrollWidth > el.clientWidth + 1)
      issues.push(
        name + " scroll overflow " + (el.scrollWidth - el.clientWidth),
      );
    if (
      (name === "#stage" || name === "#count") &&
      a.bottom > frame.top + frame.height * 0.15
    )
      issues.push(name + " outside header");
    for (const { name: other, rect: b } of visible.slice(i + 1)) {
      if (a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y)
        issues.push(name + " overlaps " + other);
    }
  }
  return issues;
}

async function expectPointLabel(meter: Locator, value: number) {
  const max = 100;
  const now = value < 1000 ? value % 100 : Math.min(value, max);
  const text = value === 1000 ? "MAX" : now + "/100";
  await expect(meter.locator("b")).toHaveText(text);
  await expect(meter).toHaveText(text);
  await expect(meter.locator(".point-limit")).toHaveCount(0);
  await expect(meter).toHaveAttribute("aria-valuenow", String(now));
  await expect(meter).toHaveAttribute("aria-valuemin", "0");
  await expect(meter).toHaveAttribute("aria-valuemax", String(max));
  await expect(meter).toHaveAttribute(
    "aria-valuetext",
    max + "ポイント中" + now + "ポイント",
  );
  // A second right-hand MAX rendered in generated content would be
  // invisible to textContent and to accessibility assertions.
  const duplicate = await meter.evaluate((node) =>
    [node, ...node.querySelectorAll("*")].some((el) =>
      ["::before", "::after"].some((side) =>
        getComputedStyle(el, side).content.includes("MAX"),
      ),
    ),
  );
  expect(duplicate).toBe(false);
}

for (const [part, points] of [
  ["intro", 0],
  ["main", 250],
  ["main", 0],
  ["st", 995],
  ["main", 1000],
  ["bonus", 100],
  ["at", 1000],
] as const) {
  test(`連数を出さず、ゲージの現在値だけを満タンでMAXに切り替える（${part}・${points}pt）`, async ({
    page,
  }) => {
    const lcd = page.locator(".lcd");
    const meter = page.getByRole("meter", { name: "ライブポイント" });
    const s = initial();
    const bonus = part === "at" || part === "bonus";
    if (bonus) {
      if (part === "bonus") enterBonus(s, part);
      else play(s, part);
      play(s, "common");
    } else {
      s.mode = "rush";
      s.phase = part;
      s.upper = part === "main" && points === 0;
      s.left = s.upper ? 38 : 9;
    }
    s.points = points;
    s.chain = 27;
    start(s, bonus ? "bell" : "cherry", () => 0.93);
    await openSaved(page, s);
    await expect(lcd.locator(".mini")).toHaveCount(0);
    expect(await lcd.innerText()).not.toContain("27連");
    await expect(lcd.locator("#skills")).toBeVisible();
    if (part === "at") {
      await expect(meter).toBeHidden();
      await expect(lcd.locator("#gifts")).toBeHidden();
      return;
    }
    const value = Math.min(1000, points);
    await expectPointLabel(meter, value);
    await expect(meter.locator("#gifts .chest")).toBeVisible({
      visible: value < 1000,
    });
    await expect(lcd.locator(bonus ? "#bonusOrder" : ".lyric")).toBeVisible();
    for (const width of [320, 430, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 920 });
      expect(await lcd.evaluate(collisions), part + " " + width).toEqual([]);
      const position = await meter.evaluate((node) => {
        const bar = node.querySelector("span")!.getBoundingClientRect();
        const label = node.querySelector("b")!.getBoundingClientRect();
        const nav = document.querySelector("#bonusOrder:not([hidden])");
        return {
          percent:
            node.querySelector("i")!.getBoundingClientRect().width / bar.width,
          aligned:
            Math.abs(node.getBoundingClientRect().right - label.right) < 1,
          gap:
            (label.left - bar.right) /
            node.closest(".lcd")!.getBoundingClientRect().width,
          above: !nav || nav.getBoundingClientRect().bottom < label.top,
        };
      });
      expect(position.percent).toBeCloseTo(
        value < 1000 ? (value % 100) / 100 : value / 1000,
        2,
      );
      expect(position.aligned).toBe(true);
      expect(position.above).toBe(true);
      expect(position.gap).toBeGreaterThanOrEqual(0);
      // Reserve space between the bar and the label for the chest.
      if (value < 1000) {
        expect(position.gap).toBeGreaterThan(0.09);
        expect(position.gap).toBeLessThan(0.11);
      } else {
        expect(position.gap).toBeLessThan(0.02);
      }
    }
    if (points > 1000) {
      await page.keyboard.press("3");
      const saved = await page.evaluate(
        () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
      );
      expect(saved).toMatchObject({ chain: 27, points });
    }
  });
}

test("Wの払い出しでは満タン表示をナビに重ねず、青7の上乗せ中は出さない", async ({
  page,
}) => {
  await page.goto("/");
  for (const kind of ["double", "blue"] as const) {
    const s = initial();
    play(s, "judge");
    play(s, "miss");
    play(s, "miss");
    expect(decideJudge(s, () => 0.3, kind)).toBe(true);
    s.points = 1000;
    expect(start(s, "bell", () => 0.93)).toBe(true);
    if (kind === "double") {
      expect(s.left).toBe(200);
      expect(s.amount).toBeNull();
    } else expect(s.amount).toMatchObject({ kind, games: 0, value: 0 });
    await load(page, s);
    const lcd = page.locator(".lcd");
    const nav = lcd.locator("#bonusOrder");
    // LIVE JUDGE, including the blue amount round, hides the live points.
    if (kind === "blue") {
      await expect(lcd.locator("#points")).toBeHidden();
      await expect(nav).toBeHidden();
      continue;
    }
    await expect(nav).toBeVisible();
    await expectPointLabel(lcd.locator("#points"), 1000);
    for (const width of [320, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 920 });
      expect(await lcd.evaluate(collisions), kind + " " + width).toEqual([]);
      const top = (await lcd.locator("#points b").boundingBox())!;
      const above = (await nav.boundingBox())!;
      expect(above.y + above.height).toBeLessThan(top.y);
    }
  }
});

// Replay just the rail entrance, even if the 180ms animation ended during load.
async function pinLampEntrance(page: Page) {
  const board = page.locator("#practiceBoard.double");
  await board.locator("img").evaluate(async (img) => {
    if (img instanceof HTMLImageElement) await img.decode();
  });
  const count = await board.evaluate((el) => {
    el.setAttribute("hidden", "");
    el.getBoundingClientRect();
    el.removeAttribute("hidden");
    const lamps = el.getAnimations({ subtree: true });
    for (const lamp of lamps) {
      lamp.pause();
      lamp.currentTime = 0;
    }
    return lamps.length;
  });
  expect(count).toEqual(16);
}

for (const flag of [
  "boost",
  "practice8",
  "songGuitar",
  "high",
  "hold",
  "at",
  "bonus",
  "gift",
  "legend",
] as const) {
  test(`場所とG数を液晶上部に保ち、表示や顔と重ねない（${flag}）`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const s = initial();
    if (flag === "boost") {
      Object.assign(s, {
        boost: 12,
        boostView: "stage",
        games: 20,
        since: 20,
        stamps: 11,
      });
      start(s, "miss", () => 0.99);
    } else if (flag === "songGuitar" || flag === "practice8") {
      start(s, flag, () => 0.93);
      const detail =
        flag === "practice8"
          ? { game: 4 }
          : { game: 16, songGame: 3 as const, track: "guitar" as const };
      expect(applyPracticeDetails(s, flag, detail)).toBe(true);
      for (const i of [0, 1, 2]) stop(s, i);
      start(s, "miss", () => 0.97);
    } else if (flag === "bonus" || flag === "gift") {
      enterBonus(s, "bonus");
      // A restored ST shows the next chest without replaying the last opening.
      if (flag === "gift") {
        s.left = 15;
        play(s, "strong");
        play(s, "bell");
      } else start(s, "melon", () => 0.92);
    } else {
      play(s, flag);
      if (flag === "legend") {
        play(s, "miss");
        finishDriveJudge(s);
      }
      start(s, flag === "hold" ? "replay" : "melon", () => 0.92);
    }
    await openSaved(page, s);
    if (flag === "boost")
      await expect(page.locator("#stage")).toHaveText("秘密の特訓場");
    if (flag === "at") {
      const title = page.locator("#stage");
      const count = page.locator("#count");
      await expect(title).toHaveText("プロローグBONUS");
      await expect(title).toHaveCSS("color", "rgb(255, 244, 173)");
      await expect(count).toHaveText("LAST 100");
      await expect(count).toHaveCSS("color", "rgb(255, 244, 173)");
      const digits = count.locator("[data-digit]");
      await expect(digits).toHaveAttribute("data-digit", "100");
      await expect(digits).toHaveCSS(
        "font-size",
        await count.evaluate((el) => getComputedStyle(el).fontSize),
      );
      const gloss = await digits.evaluate(
        (el) => getComputedStyle(el, "::after").backgroundImage,
      );
      expect(gloss).toContain("linear-gradient");
      await expect(page.locator("#points")).toBeHidden();
    }
    if (flag === "hold") {
      await expect(page.locator("#stStory > b")).toBeVisible();
      await expect(page.locator("#points")).toBeHidden();
      await expect(page.locator("#stStory .st-progress")).toHaveCount(0);
    }
    if (flag === "gift") {
      await expect(page.locator("#gifts .chest")).toBeVisible();
      await expect(page.locator("#points b")).toHaveText("10/100");
      await expect(page.locator("#giftReveal")).toHaveCount(0);
    }
    if (flag === "songGuitar") {
      await expect(page.locator("#practicePrevious")).toBeVisible();
      await pinLampEntrance(page);
    }
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [430, 932],
      [1440, 940],
    ]) {
      await page.setViewportSize({ width, height });
      if (flag === "songGuitar") {
        const fits = await page.locator("#practiceBoard").evaluate((el) => {
          const board = el.getBoundingClientRect();
          const cells = el.querySelectorAll("span, img");
          return {
            overflow: el.scrollWidth - el.clientWidth,
            inside: [...cells].every((cell) => {
              const box = cell.getBoundingClientRect();
              return box.left > board.left && box.right < board.right;
            }),
          };
        });
        expect(fits, "16 lamps at 0ms, width " + width).toEqual({
          overflow: 0,
          inside: true,
        });
      }
      expect(
        await page.locator(".lcd").evaluate(collisions),
        flag + " " + width,
      ).toEqual([]);
    }
  });
}

test("掛け合いは本人の顔と吹き出し。応答・再読込・ナビへ切り替わる", async ({
  page,
}) => {
  const s = initial();
  s.daily = { place: "duo", remaining: 40, pending: false };
  s.since = 48;
  s.games = 48;
  const pick = fixTalkDraw(0);
  start(s, "miss", () => 0.97);
  pick.restore();
  await page.goto("/");
  await load(page, s);
  const line = page.locator(".lyric");
  const portrait = line.locator("img");
  await expect(line).toHaveText("好きなとこ座って！");
  await expect(portrait).toHaveAttribute("alt", "めるちゃも");
  await expect(portrait).toHaveAttribute("data-sheet", "");
  const firstCrop = await portrait.evaluate((el) => getComputedStyle(el).left);
  const tail = await line.evaluate(
    (el) => getComputedStyle(el, "::after").clipPath,
  );
  expect(tail).toContain("polygon");
  const t = initial();
  play(t, "cz");
  play(t, "miss");
  // Nagi answers with another expression. The two sheets share their layout,
  // so the same expression would sit at the same place on both.
  const answer = fixTalkDraw(talkRolls("session.rain")[0]);
  start(t, "bell", () => 0.93);
  answer.restore();
  await load(page, t);
  await expect(line).toHaveText("雨みたいに細かく……");
  await expect(portrait).toHaveAttribute("alt", "めるちゃも");
  for (const key of "32") await page.keyboard.press(key);
  await page.reload();
  await expect(line).toHaveText("傘、差すね。長い音で。");
  await expect(portrait).toHaveAttribute("alt", "ナギ");
  await expect(portrait).toHaveAttribute("data-sheet", "");
  expect(
    await portrait.evaluate((el) => getComputedStyle(el).left),
  ).not.toEqual(firstCrop);
  const nav = initial();
  play(nav, "at");
  play(nav, "common");
  start(nav, "bell", () => 0.93);
  await load(page, nav);
  await expect(page.locator("#bonusOrder > span")).toHaveText(["3", "2", "1"]);
  await expect(line).toBeEmpty();
  await expect(portrait).toHaveCount(0);
});

test("全役VとW点灯はボーナス・STで同じ意匠になり、隣の図柄やゲージを覆わない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const bonus = initial();
  enterBonus(bonus, "bonus");
  play(bonus, "miss");
  bonus.skills = [2, 2, 2, 2];
  bonus.doubleNext = true;
  const st: GameState = {
    ...initial(),
    mode: "rush",
    phase: "main",
    left: 9,
    skills: [2, 2, 2, 2],
    doubleNext: true,
  };
  await openSaved(page, bonus);
  const row = page.locator("#skills");
  const art = () =>
    row
      .locator("[data-part]")
      .evaluateAll((nodes) =>
        nodes.map((node) =>
          node.innerHTML
            .replace(/gift-lamp-\d+-/g, "gift-lamp-")
            .replace(' data-appear=""', ""),
        ),
      );
  await expect(row.locator(".gift-shield")).toHaveCount(4);
  const bonusArt = await art();
  await load(page, st);
  await expect(row.locator(".gift-shield")).toHaveCount(4);
  await expect(row.locator('[data-part="4"]')).toHaveAttribute(
    "aria-label",
    "次回ダブル以上",
  );
  expect(await art()).toEqual(bonusArt);
  for (const width of [320, 360, 430, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 920 : 640 });
    const overlaps = await row.evaluate((node) => {
      const frame = node.closest(".lcd")!.getBoundingClientRect();
      const meter = document.querySelector("#points")!.getBoundingClientRect();
      const lamps = [...node.children];
      return lamps.slice(0, -1).map((lamp, i) => {
        const shield = lamp
          .querySelector(".gift-shield path")!
          .getBoundingClientRect();
        const next = lamps[i + 1]
          .querySelector("img, .gift-face g")!
          .getBoundingClientRect();
        return (
          shield.bottom > frame.bottom ||
          shield.right > meter.left ||
          shield.right > next.left
        );
      });
    });
    expect(overlaps).toEqual([false, false, false, false]);
  }
  // The debug reservation reaches the same display through normal stops.
  await load(page, initial());
  await forceDetails(page, "at", {
    phase: "main",
    left: "9",
    track: "drum",
    hold: "none",
    skill0: "2",
    skill1: "2",
    skill2: "2",
    skill3: "2",
    doubleNext: "on",
  });
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await expect(row).toBeVisible();
  await expect(row.locator(".gift-shield")).toHaveCount(4);
  await expect(row.locator('[data-part="4"]')).toHaveAttribute(
    "aria-label",
    "次回ダブル以上",
  );
  expect(await art()).toEqual(bonusArt);
});
