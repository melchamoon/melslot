import { addSaveInitScript } from "./save-script.ts";
import { finishDriveJudge, flyDrive } from "../test/support.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState, JudgeKind, Seven } from "../src/engine/types.ts";
import { aimReel } from "./aim-reel.ts";
import { enterBonus, payingBonus } from "./bonus-entry.ts";
import { forceDetails, forceNext, toggleAuto } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { seedSave } from "./save.ts";
import { flightView } from "./sky-stage.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

function play(s: GameState, flag: Flag) {
  expect(start(s, flag, () => 0.92)).toBe(true);
  for (const i of s.spin!.nav ?? [0, 1, 2]) expect(stop(s, i)).toBe(true);
}
// Sevens enter through LIVE JUDGE. Blue also finishes its amount round.
function enter(s: GameState, flag: "at" | JudgeKind) {
  if (flag === "at") play(s, flag);
  else payingBonus(s, flag);
}

async function resume(page: Page, state: GameState) {
  await addSaveInitScript(
    page,
    (s) => {
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s, levels: {}, sound: false }),
        );
    },
    state,
  );
  await page.goto("/");
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
}

// Use the physical reels as the reference, not a nominal third of the LCD.
// The two frames have different widths, and the reel window has gaps.
function placement(lcd: HTMLElement) {
  const screen = lcd.getBoundingClientRect();
  const reels = document.querySelectorAll("#reels > .reel");
  const digits = lcd.querySelectorAll("#bonusOrder > span");
  const problems: string[] = [];
  digits.forEach((digit, i) => {
    const a = digit.getBoundingClientRect();
    const b = reels[i].getBoundingClientRect();
    const shift = (a.left + a.right - b.left - b.right) / 2;
    if (Math.abs(shift) > 2) problems.push(i + ": center off by " + shift);
    if (a.top < screen.top || a.bottom > screen.bottom || a.bottom > b.top)
      problems.push(i + ": outside LCD");
    if (!a.width || !a.height || a.left < b.left || a.right > b.right)
      problems.push(i + ": outside reel column");
  });
  return problems;
}

// The metal caps used to draw data-nav with ::after. DOM text alone cannot
// catch that regression, and the lower panel is also a stop control.
async function checkBlankStops(page: Page) {
  const controls = page.locator(".stops button, #lowerPanel");
  const labels = await controls.evaluateAll((nodes) =>
    nodes.map((node) =>
      [
        node.textContent,
        getComputedStyle(node, "::before").content,
        getComputedStyle(node, "::after").content,
      ].join(""),
    ),
  );
  expect(labels).toHaveLength(4);
  for (const text of labels)
    expect(text).not.toMatch(/[0-9０-９①②③]|attr\(data-nav/);
}

// Until the first stop, the first plate is the seven to aim at.
async function checkOrder(
  page: Page,
  order: number[],
  aim: Seven | number[] = [],
) {
  const stopped = typeof aim === "string" ? [] : aim;
  const seven = typeof aim === "string" ? aim : null;
  const remaining = order.filter((i) => !stopped.includes(i));
  const next = remaining[0];
  const expected = [0, 1, 2].map((i) => ({
    nav: stopped.includes(i) ? null : String(order.indexOf(i) + 1),
    next: next === i,
    active: !stopped.includes(i),
  }));
  await checkBlankStops(page);
  await expect(page.locator("#bonusOrder")).toHaveAccessibleName(
    "停止順 " +
      remaining
        .map(
          (i) =>
            ["左", "中", "右"][i] +
            (seven && i === next
              ? `（${seven === "red" ? "赤7" : "青7"}を狙う）`
              : ""),
        )
        .join("、"),
  );
  const digits = page.locator(".lcd #bonusOrder > span");
  await expect(digits).toHaveText(expected.map(({ nav }) => nav ?? ""));
  // Check the actual paths as well as the label. SVG <use> can paint the
  // wrong character if the selection rules apply inside its shadow tree.
  const art = await digits.evaluateAll((nodes) =>
    nodes.map((n) => {
      const visible = (el: Element) => el.getBoundingClientRect().height > 0;
      const glyphs = [...n.querySelectorAll("svg[aria-hidden=true] .number")]
        .filter(visible)
        .map((g) => {
          const face = g.querySelector("use:last-child")!;
          const link = face.getAttribute("href")!;
          const path = document.getElementById(link.slice(1));
          // On the seven the number moves to a small medal.
          const least = g.closest("em") ? 8 : 15;
          const { height } = face.getBoundingClientRect();
          if (!path || !n.contains(path) || height < least)
            return "unreadable at " + height + "px";
          return link.slice(-1);
        });
      const image = n.querySelector("img");
      return {
        glyphs,
        marker: [...n.querySelectorAll(".lead")].some(visible),
        seven:
          image && visible(image) && image.naturalWidth
            ? /aim-(red|blue)/.exec(image.src)?.[1]
            : null,
      };
    }),
  );
  expect(art).toEqual(
    expected.map(({ nav, next: first }) => ({
      glyphs: nav ? [nav] : [],
      marker: first && !seven,
      seven: first ? seven : null,
    })),
  );
  expect(
    await digits.evaluateAll((nodes) =>
      nodes.map((n) => ({
        nav: n.getAttribute("data-nav"),
        next: n.classList.contains("next"),
        active:
          !!n.getBoundingClientRect().height &&
          getComputedStyle(n).visibility === "visible",
      })),
    ),
  ).toEqual(expected);
  expect(
    await page.locator(".stops button").evaluateAll((nodes) =>
      nodes.map((n) => ({
        nav: n.getAttribute("data-nav"),
        next: n.classList.contains("next"),
        active: !n.matches(":disabled"),
      })),
    ),
  ).toEqual(expected);
  await expect(page.locator(".lyric")).toBeEmpty();
}

// The eight answers of a bell, with the expected physical order independent
// of the CSS, saved navigation and whatever the stop buttons show.
const variants = [
  ["at", "213", "red", 320, 568],
  ["bonus", "213", "blue", 390, 844],
  ["double", "231", "red", 430, 932],
  ["bonus", "231", "blue", 1440, 940],
  ["blue", "312", "red", 320, 640],
  ["double", "312", "blue", 390, 844],
  ["at", "321", "red", 1440, 940],
  ["bonus", "321", "blue", 320, 568],
] as const;
for (const [index, [flag, keys, seven, width, height]] of variants.entries()) {
  test(`${flag}・${width}pxで押し順${keys}と狙う7（${seven}）を各リールの真上に表示し、停止済みだけ消す`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const s = initial();
    enter(s, flag);
    if (flag === "at" || index % 2) play(s, "common");
    const order = keys.split("").map((key) => Number(key) - 1);
    expect(start(s, "bell", () => (index + 0.5) / 8)).toBe(true);
    expect(s.spin?.nav).toEqual(order);
    await resume(page, s);
    const notice = page.locator("#awardArt[data-confirmed]");
    if (s.bonusNotice) await expect(notice).toBeVisible();
    else await expect(notice).toBeHidden();
    await expect(page.locator("#stLamps")).toBeVisible();
    await checkOrder(page, order, seven);
    await expect(page.locator("#bonusOrder > .next > div > svg")).toHaveCSS(
      "animation-name",
      "none",
    );
    const plates = await page.locator("#bonusOrder").boundingBox();
    if (!plates) throw Error("Missing order indicators");
    await expect
      .poll(() => page.locator(".lcd").evaluate(placement))
      .toEqual([]);
    const stopped: number[] = [];
    for (const reel of order) {
      await aimReel(page, reel, `.stops button:nth-of-type(${reel + 1})`);
      stopped.push(reel);
      if (stopped.length < 3) await checkOrder(page, order, stopped);
    }
    await expect(page.locator("#bonusOrder")).toBeHidden();
    await expect(page.locator("#stLamps")).toBeVisible();
    await expect(page.locator("#pay")).toHaveText("15");
  });
}

test("押し間違いと再読込でも残った数字を振り直さず、次の停止先を示す", async ({
  page,
}) => {
  const s = initial();
  play(s, "at");
  play(s, "common");
  start(s, "bell", () => 0.4);
  const order = [1, 2, 0];
  expect(s.spin?.nav).toEqual(order);
  await resume(page, s);
  await page.locator(".reel").nth(2).click();
  await checkOrder(page, order, [2]);
  await page.reload();
  await checkOrder(page, order, [2]);
  await page.keyboard.press("3");
  await checkOrder(page, order, [2]);
  await page.click("#lowerPanel");
  await checkOrder(page, order, [2, 1]);
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusOrder")).toBeHidden();
  await expect(page.locator("#pay")).toHaveText("1");
});

// What each cell shows: "lamp" with its own light, or the part of its light left.
// The lamp must reach past the cell, and the cell itself must paint no box, or
// the edge between two symbols shows.
const reelLight = (page: Page) =>
  page.locator("#reels > .reel").evaluateAll((reels) =>
    reels.map((reel) => {
      const part = (el: Element) =>
        Number(
          /brightness\(([\d.]+)\)/.exec(getComputedStyle(el).filter)?.[1] ?? 1,
        );
      const found: Record<string, unknown> = {};
      for (const cell of reel.querySelectorAll<HTMLElement>(".cell")) {
        const { backgroundImage, boxShadow, filter, overflow } =
          getComputedStyle(cell);
        const glow = getComputedStyle(cell, "::before");
        const lamp = glow.content !== "none" && filter === "none";
        const spreads =
          glow.backgroundImage.startsWith("radial-gradient") &&
          Number.parseFloat(glow.top) < 0 &&
          Number.parseFloat(glow.bottom) < 0 &&
          overflow === "visible" &&
          backgroundImage === "none" &&
          boxShadow === "none";
        const light = part(cell) * part(cell.parentElement!);
        found[cell.dataset.symbol!] = !lamp ? light : spreads ? "lamp" : "box";
      }
      return found;
    }),
  );

for (const [seven, id, draw] of [
  ["red", "0", 0.58],
  ["blue", "3", 0.4],
] as const) {
  test(`狙う7（${seven}）だけを灯し、ほかの図柄は3本とも止まるまで半分の明るさに保つ`, async ({
    page,
  }) => {
    const s = initial();
    enterBonus(s, "bonus");
    play(s, "common");
    expect(start(s, "bell", () => draw)).toBe(true);
    const order = s.spin!.nav!;
    expect(s.spin!.answer!.seven).toBe(seven);
    await resume(page, s);
    const check = async () => {
      for (const [i, cells] of (await reelLight(page)).entries())
        for (const [symbol, light] of Object.entries(cells))
          expect([i, symbol, light]).toEqual([
            i,
            symbol,
            i === order[0] && symbol === id ? "lamp" : 0.5,
          ]);
    };
    await check();
    await page.keyboard.press(String(order[0] + 1));
    await check();
    await page.reload();
    await expect(page.locator(".stops button:enabled")).toHaveCount(2);
    await check();
    await page.keyboard.press(String(order[1] + 1));
    await check();
    await page.keyboard.press(String(order[2] + 1));
    await expect(page.locator(".reel[data-aim]")).toHaveCount(0);
    // A bell without the navigation leaves the reels in their usual light.
    await forceNext(page, "common");
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const cells of await reelLight(page))
      expect(new Set(Object.values(cells))).toEqual(new Set([1]));
  });
}

test("ボーナス中の押し順ベルはナビを出し、共通ベルでは出さない", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "bonus");
  play(s, "common");
  expect(start(s, "bell", () => 0.92)).toBe(true);
  await resume(page, s);
  await expect(page.locator("#bonusOrder > span:visible")).toHaveCount(3);
  for (let i = 0; i < 3; i++) await page.click("#lowerPanel");
  await expect(page.locator("#bonusOrder")).toBeHidden();
  await forceNext(page, "common");
  await page.click("#lowerPanel");
  await expect(page.locator("main")).toHaveAttribute("data-mode", "bonus");
  await expect(page.locator("#bonusOrder")).toBeHidden();
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
  await expect(page.locator(".stops button[data-nav]")).toHaveCount(0);
});

test("ナビが出るレバーだけ専用音を鳴らし、停止と復元で繰り返さない", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "bonus");
  play(s, "common");
  await observeTakes(page);
  await seedSave(page, { s, sound: true }, 0.92);
  await page.goto("/");
  await readyTakes(page);
  const count = async () =>
    (await playLog(page)).filter(({ key }) => key === "navLever").length;
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusOrder")).toBeVisible();
  await expect.poll(count).toBe(1);
  await page.click("#lowerPanel");
  expect(await count()).toBe(1);
  await page.reload();
  await readyTakes(page);
  await expect(page.locator("#bonusOrder")).toBeVisible();
  expect(await count()).toBe(0);
  for (let i = 0; i < 2; i++) await page.click("#lowerPanel");
  await forceNext(page, "common");
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusOrder")).toBeHidden();
  expect(await count()).toBe(0);
});

test("DUAL DRIVEの確定と上乗せはナビなしで停止でき、DUAL BONUSではナビを表示する", async ({
  page,
}) => {
  const s = initial();
  await page.addInitScript(() => {
    Math.random = () => 0.92;
  });
  play(s, "legend");
  start(s, "redBell", () => 0.92);
  expect(s.spin?.nav).toBeNull();
  await resume(page, s);
  const notice = page.locator("#awardArt[data-confirmed][data-kind=legend]");
  const order = page.locator("#bonusOrder");
  await expect(notice).toBeVisible();
  await expect(order).toBeHidden();
  await expect(page.locator(".stops button[data-nav]")).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator(".stops button").nth(0)).toBeDisabled();
  await page.reload();
  await expect(page.locator(".stops button:enabled")).toHaveCount(2);
  await expect(notice).toBeVisible();
  await expect(order).toBeHidden();
  await expect(page.locator(".stops button[data-nav]")).toHaveCount(0);
  for (let i = 0; i < 2; i++) await page.click("#lowerPanel");
  await expect(page.locator("#pay")).toHaveText("1");
  await expect(notice).toBeVisible();
  await expect(order).toBeHidden();

  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await page.click("#lowerPanel");
  await expect(page.locator("#driveEntry")).toBeVisible();
  await expect(page.locator("#driveEntry")).toHaveCount(0, { timeout: 8000 });

  // Even a navigated bell keeps its order to itself during the flight.
  await forceNext(page, "redBell");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL DRIVE");
  const { nav, answer } = await page.evaluate(
    () => JSON.parse(window.testSave.getItem("melslot.v3")!).s.spin,
  );
  expect(nav).toBeNull();
  expect(answer).toEqual({ order: [2, 1, 0], seven: "red" });
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(order).toBeHidden();
  await expect(order).not.toHaveAttribute("aria-label");
  await expect(page.locator(".stops button:is(.next, [data-nav])")).toHaveCount(
    0,
  );
  await page.keyboard.press("Space");
  await expect(page.locator(".stops button").nth(0)).toBeDisabled();
  await page.click("#lever");
  await expect(page.locator(".stops button").nth(1)).toBeDisabled();
  await expect(page.locator(".stops button").nth(2)).toBeEnabled();
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#orderTrails")).toBeEmpty();
  // Stopped from the left, it pays a single medal as in the daily play.
  await expect(page.locator("#pay")).toHaveText("1");
  // Nine more games are certain. The miss after them ends the flight.
  for (let i = 0; i < 10; i++) {
    await forceNext(page, i < 9 ? "common" : "miss");
    for (let j = 0; j < 4; j++) await page.click("#lowerPanel");
  }
  await expect(page.locator(flightView)).toHaveAttribute(
    "data-state",
    "total",
    { timeout: 15_000 },
  );
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
  await expect(page.locator("#stage")).toHaveText("DUAL BONUS");
  await expect(page.locator("#bonusOrder > span:visible")).toHaveCount(3);
  await expect(page.locator(".lyric")).toBeEmpty();
});

for (const [phase, expected] of [
  ["ボーナス確定", [0, 1]],
  ["上乗せ中", [0, 1]],
  ["DUAL BONUS", [2, 1]],
] as const) {
  test(`${phase} のオートはナビがなければ順押しする`, async ({ page }) => {
    const s = initial();
    play(s, "legend");
    if (phase !== "ボーナス確定") {
      play(s, "miss");
      finishDriveJudge(s);
    }
    if (phase === "DUAL BONUS") flyDrive(s, 0.92);
    expect(start(s, "redBell", () => 0.92)).toBe(true);
    expect(s.spin?.answer?.order).toEqual([2, 1, 0]);
    expect(s.spin?.nav).toEqual(phase === "DUAL BONUS" ? [2, 1, 0] : null);

    const now = Date.now();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now + 60000);
    await resume(page, s);
    const nav = page.locator("#bonusOrder");
    if (phase === "DUAL BONUS") await expect(nav).toBeVisible();
    else await expect(nav).toBeHidden();
    await toggleAuto(page);
    for (const reel of expected) {
      await page.clock.fastForward(1000);
      await expect(page.locator(".stops button").nth(reel)).toBeDisabled();
    }
    const stopped = await page.evaluate(
      () => JSON.parse(window.testSave.getItem("melslot.v3")!).s.spin.stopped,
    );
    expect(stopped).toEqual(expected);
    await page.clock.fastForward(1000);
    await expect(page.locator(".spinning")).toHaveCount(0);
    const pay = await page.evaluate(
      () => JSON.parse(window.testSave.getItem("melslot.v3")!).s.pay,
    );
    expect(pay).toBe(phase === "DUAL BONUS" ? 15 : 1);
  });
}

test("通常と初回STのベルはナビを表示しない", async ({ page }) => {
  await page.goto("/");
  for (const mode of ["normal", "rush"]) {
    if (mode === "rush") {
      await forceDetails(page, "at", { phase: "intro", left: "11" });
      for (let i = 0; i < 4; i++) await page.click("#lowerPanel");
    }
    await forceNext(page, "bell");
    await page.click("#lowerPanel");
    await expect(page.locator("main")).toHaveAttribute("data-mode", mode);
    await expect(page.locator("#bonusOrder")).toBeHidden();
    await expect(page.locator(".stops button[data-nav]")).toHaveCount(0);
    await checkBlankStops(page);
    for (const key of "123") await page.keyboard.press(key);
  }
});

test("ギフトの位置は掛け合い・押し順・再び掛け合いの間で変わらない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const s = initial();
  enter(s, "blue");
  play(s, "common");
  // Let acceleration expire on the bell. The presents must not shift
  // even when the remaining-game counter disappears from the caption.
  s.accelLeft = 2;
  expect(start(s, "cherry", () => 0.69)).toBe(true);
  await resume(page, s);
  const hud = page.locator("#points");
  const ring = page.locator("#gifts");
  const digits = page.locator("#points b");
  await expect(hud).toBeVisible();
  await hud.evaluate(async (el) => {
    await document.fonts.ready;
    await Promise.all(
      el.getAnimations().map((animation) => animation.finished),
    );
  });
  const buttons = page.locator(".stops button");
  const stopBounds = () =>
    buttons.evaluateAll((nodes) =>
      nodes.map((button) => button.getBoundingClientRect().toJSON()),
    );
  const original = await stopBounds();
  const frame = await hud.boundingBox();
  const first = await ring.boundingBox();
  const label = await digits.boundingBox();
  if (!frame || !first || !label) throw Error("Missing bonus indicators");
  const ensureClear = async (dialogue: boolean) => {
    expect(await stopBounds()).toEqual(original);
    expect(await hud.boundingBox()).toEqual(frame);
    expect(await ring.boundingBox()).toEqual(first);
    const targets = dialogue
      ? [".lyric", ".lyric [data-speaker]"]
      : ["#bonusOrder"];
    for (const target of targets) {
      const el = page.locator(target);
      await expect(el).toBeVisible();
      const bounds = await el.boundingBox();
      if (!bounds) throw Error("Missing " + target);
      // The face stands to the left of the gauge. The buttons may reach down
      // beside the ring, but not to the digits.
      const above = bounds.y + bounds.height <= (dialogue ? frame.y : label.y);
      expect(above || bounds.x + bounds.width <= frame.x, target).toBe(true);
    }
  };
  await ensureClear(true);
  for (const role of ["bell", "melon"]) {
    for (let n = 0; n < 3; n++) await page.click("#lowerPanel");
    expect(await ring.boundingBox()).toEqual(first);
    await forceNext(page, role);
    await page.click("#lowerPanel");
    await ensureClear(role !== "bell");
  }
  await expect(hud).toHaveAttribute("data-speed", "0");
});

test("押し順の光は次の一枚に渡る", async ({ page }) => {
  const s = initial();
  enterBonus(s, "bonus");
  play(s, "common");
  const order = [2, 0, 1];
  start(s, "bell", () => 0.74);
  expect(s.spin?.nav).toEqual(order);
  await resume(page, s);
  const next = page.locator("#bonusOrder > .next");
  await expect(page.locator("#bonusOrder .rim").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  const dial = next.locator("> div > svg");
  await expect(dial).toHaveCSS("animation-name", "none");
  await checkOrder(page, order, "blue");
  await page.keyboard.press("3");
  await checkOrder(page, order, [2]);
  await expect(dial).toHaveCSS("animation-name", "order-light");
  await expect(dial.locator(".flare")).toHaveCSS(
    "animation-name",
    "light-cross",
  );
  await page.keyboard.press("1");
  await checkOrder(page, order, [2, 0]);
  await page.keyboard.press("2");
  const entrance = await page.evaluate(() => {
    const panel = document.querySelector<HTMLButtonElement>("#lowerPanel")!;
    Math.random = () => 0.58;
    panel.click();
    const nav = document.getElementById("bonusOrder")!;
    const beforeStop = [...nav.querySelectorAll("div > svg > .rim")].map(
      (rim) => getComputedStyle(rim).animationName,
    );
    const readable = [...nav.querySelectorAll(".number")].filter(
      (mark) => mark.getBoundingClientRect().height > 0,
    );
    const opacity = readable.map((mark) => getComputedStyle(mark).opacity);
    panel.click();
    return [beforeStop, opacity, nav.querySelector(".next")?.textContent];
  });
  expect(entrance).toEqual([
    Array(3).fill("order-entrance"),
    Array(3).fill("1"),
    "2",
  ]);
  await expect(dial.locator(".rim")).toHaveCSS("animation-name", "none");
});

function litBonus() {
  const s = initial();
  enterBonus(s, "bonus");
  play(s, "common");
  expect(start(s, "bell", () => 0.4)).toBe(true);
  expect(s.spin?.nav).toEqual([1, 2, 0]);
  return s;
}

test("各停止で押したリムだけが光り、次の番号はそのフレームから読める", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await resume(page, litBonus());
  const trails = page.locator("#orderTrails");
  await expect(trails).toHaveAttribute("aria-hidden", "true");
  for (const [step, index] of [1, 2, 0].entries()) {
    const view = await page
      .locator(".stops button")
      .nth(index)
      .evaluate((stopper, i) => {
        const board = document.querySelector<HTMLElement>("#bonusOrder")!;
        const digit = board.querySelectorAll("span")[i];
        const before = digit.getBoundingClientRect();
        const face = digit.querySelector("div")!;
        if (!(stopper instanceof HTMLButtonElement))
          throw Error("Missing stop");
        stopper.click();
        const echo = document.querySelector<HTMLElement>(
          "#orderTrails > span",
        )!;
        // A pseudo-element's animation targets its host. Simulate the
        // earlier streak/ring endings, including a bubbled cancellation.
        for (const [target, type, animationName, pseudoElement] of [
          [echo, "animationend", "glancing-light", "::after"],
          [echo, "animationend", "rim-release", "::before"],
          [echo, "animationend", "glancing-light", ""],
          [echo, "animationend", "ring-release", "::after"],
          [face, "animationcancel", "ring-release", ""],
        ] as const) {
          target.dispatchEvent(
            new AnimationEvent(type, {
              animationName,
              pseudoElement,
              bubbles: true,
            }),
          );
          if (!echo.isConnected || !echo.contains(face))
            throw Error("Rim retired early: " + animationName + pseudoElement);
        }
        const style = getComputedStyle(echo);
        const now = echo.getBoundingClientRect();
        const ids = [...document.querySelectorAll(".lcd svg [id]")].map(
          (el) => el.id,
        );
        return {
          duration: Number.parseFloat(style.animationDuration) * 1000,
          animation: style.animationName,
          number: echo.dataset.value,
          active: board.querySelector(".next")?.textContent ?? "",
          retired: digit.hidden && !digit.dataset.nav,
          hidden: board.hidden,
          moved: echo.contains(face),
          unique: new Set(ids).size === ids.length,
          dust: echo.querySelectorAll("i").length,
          interactive:
            !!echo.querySelector("[data-nav], .next") ||
            style.pointerEvents !== "none",
          shift: Math.max(
            Math.abs(now.x - before.x),
            Math.abs(now.y - before.y),
          ),
        };
      }, index);
    expect(view.duration).toBeGreaterThanOrEqual(180);
    expect(view.duration).toBeLessThanOrEqual(260);
    expect(view.shift).toBeLessThan(0.5);
    expect(view).toMatchObject({
      number: String(step + 1),
      active: step === 2 ? "" : String(step + 2),
      retired: true,
      hidden: step === 2,
      moved: true,
      unique: true,
      dust: 6,
      interactive: false,
      animation: "ring-release",
    });
    await expect(trails).toBeEmpty();
    await expect(page.locator("#bonusOrder > span > div")).toHaveCount(3);
  }
});

test("押し間違いの余韻を再読込に持ち越さず、連打後の次レバーで消す", async ({
  page,
}) => {
  await resume(page, litBonus());
  const echo = page.locator("#orderTrails > span");
  const tint = await page
    .locator(".stops button")
    .nth(0)
    .evaluate((button) => {
      if (!(button instanceof HTMLButtonElement)) throw Error("Missing stop");
      button.click();
      const light = document.querySelector<HTMLElement>("#orderTrails > span")!;
      return [
        light.dataset.value,
        light.classList.contains("lit"),
        document.querySelector("#bonusOrder .next")?.textContent,
      ];
    });
  expect(tint).toEqual(["3", false, "1"]);
  await page.reload();
  await checkOrder(page, [1, 2, 0], [0]);
  await expect(echo).toHaveCount(0);
  const active = await page.evaluate(() => {
    const panel = document.querySelector<HTMLButtonElement>("#lowerPanel")!;
    panel.click();
    panel.click();
    const count = document.querySelectorAll("#orderTrails > span").length;
    Math.random = () => 0.58;
    panel.click();
    return [count, document.querySelectorAll("#orderTrails > span").length];
  });
  expect(active).toEqual([2, 0]);
  await checkOrder(page, [2, 0, 1], "red");
});

test("終了リザルトへの切替では退場アイコンを残さない", async ({ page }) => {
  const s = litBonus();
  s.left = 15;
  await resume(page, s);
  await page.keyboard.press("2");
  await checkOrder(page, [1, 2, 0], [1]);
  const count = await page.evaluate(() => {
    const buttons =
      document.querySelectorAll<HTMLButtonElement>(".stops button");
    buttons[2].click();
    const before = document.querySelectorAll("#orderTrails > span").length;
    buttons[0].click();
    return {
      before,
      after: document.querySelectorAll("#orderTrails > span").length,
    };
  });
  expect(count.before).toBeGreaterThan(0);
  expect(count.after).toBe(0);
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusResult")).toBeVisible();
});
