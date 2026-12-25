import { aimReel } from "./aim-reel.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import type { Quality } from "../src/picture-quality.ts";
import { enterBonus } from "./bonus-entry.ts";
import { expect, test } from "./fixtures.ts";
import { type Lamps, readLamps } from "./lamps.ts";
import { blueSevens, skyView, stageReady } from "./sky-stage.ts";

function play(s: GameState, flag: Flag) {
  expect(start(s, flag, () => 0.92)).toBe(true);
  for (const id of s.spin?.nav ?? [0, 1, 2]) expect(stop(s, id)).toBe(true);
}

async function restore(
  page: Page,
  fields: Partial<GameState>,
  quality: Quality = "auto",
) {
  await page.evaluate(
    (save) => {
      window.testSave.setItem("melslot.v3", JSON.stringify(save));
    },
    {
      s: { ...initial(), games: 80, ...fields },
      ...{ sound: false, levels: {}, quality },
    },
  );
  await page.reload();
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => (Math.random = () => 0.98));
  await page.goto("/");
});

const usual = "rgb(22, 104, 255)";
const waves = ["lamp-wave", "lamp-spin"];

// The right side mirrors the left one, and the light runs on into the top.
function mirrored({ left, right, topLeft, topRight, ring, base }: Lamps) {
  expect(right).toEqual(left);
  expect([topLeft, topRight]).toEqual([left, left]);
  expect(base).toEqual(ring);
}

test("通常時は青くゆっくり流れ、STでは曲ごとの色で速く回る。左右は同じ光", async ({
  page,
}) => {
  const idle = await page.evaluate(readLamps);
  mirrored(idle);
  expect(idle.left).toMatchObject({ tint: usual, duration: 6, level: "0.68" });
  const rush = { mode: "rush", phase: "main", left: 17 } as const;
  for (const [track, tint] of [
    ["drum", "rgb(255, 154, 36)"],
    ["guitar", "rgb(58, 134, 255)"],
  ] as const) {
    await restore(page, { ...rush, track });
    const lit = await page.evaluate(readLamps);
    mirrored(lit);
    expect([lit.left.name, lit.ring.name]).toEqual(waves);
    expect(lit.left).toMatchObject({ tint, level: "1", play: "running" });
    expect(lit.left.duration).toBeLessThan(idle.left.duration / 2);
    expect(lit.ring.duration).toBe(lit.left.duration);
    // The band rises through the pillar. It moves on by exactly one length.
    const rise = await page
      .locator(".housing .pillar")
      .first()
      .evaluate((node) => {
        const [band] = node.getAnimations({ subtree: true });
        band.pause();
        return [0, 0.5, 1].map((part) => {
          band.currentTime =
            part * Number(band.effect!.getTiming().duration) - (part && 0.01);
          return new DOMMatrix(getComputedStyle(node, "::before").transform)
            .m42;
        });
      });
    expect(rise[1]).toBeLessThan(rise[0]);
    expect(rise[2]).toBeCloseTo(rise[1] * 2, 0);
  }
});

test("軽量モードのランプは帯を止めて足元から順に明るくなり、画質を戻すと1周の切れ目で流れ始める", async ({
  page,
}) => {
  const rush = { mode: "rush", phase: "main", left: 17 } as const;
  await restore(page, { ...rush, track: "drum" }, "light");
  const main = page.locator("main");
  await expect(main).toHaveAttribute("data-lean");
  const { left, ring, topLeft, base } = await page.evaluate(readLamps);
  expect([base, ring, left, topLeft].map(({ answer }) => answer)).toEqual([
    "lamp-breath-base",
    "lamp-breath-ring",
    "lamp-breath-pillar",
    "lamp-breath-plume",
  ]);
  expect([left.name, ring.name]).toEqual(["none", "none"]);

  await page.click("#menu");
  await page.getByLabel("演出の画質").selectOption("high");
  // The menu holds the lamps, so nothing changes in the middle of a round.
  await expect(main).toHaveAttribute("data-lean");
  await page.click("#ok");
  await expect(main).not.toHaveAttribute("data-lean");
  const again = await page.evaluate(readLamps);
  expect([again.left.name, again.ring.name]).toEqual(waves);
  expect(again.left.answer).toBe("none");
});

// One endless motion that the compositor cannot take over wakes the main thread
// on every frame, even while nobody sees it.
test("通常時の画面で動き続けるものは、メインスレッドを毎コマ使わない", async ({
  page,
}) => {
  const endless = () =>
    document
      .getAnimations()
      .filter(
        ({ playState, effect }) =>
          playState === "running" &&
          effect?.getComputedTiming().endTime === Infinity,
      )
      .map(({ effect }) => {
        if (!(effect instanceof KeyframeEffect)) return [];
        const { target, pseudoElement } = effect;
        const names = effect
          .getKeyframes()
          .flatMap((frame) => Object.keys(frame));
        return [...new Set(names)]
          .filter(
            (name) =>
              !/^(offset|computedOffset|easing|composite|opacity|transform|translate|rotate|scale|filter)$/.test(
                name,
              ),
          )
          .map((name) => (target?.id ?? "") + (pseudoElement ?? "") + name);
      });
  const found = await page.evaluate(endless);
  expect(found.length).toBeGreaterThan(0);
  expect(found.flat()).toEqual([]);
});

function geometry() {
  const bounds = (selector: string) =>
    document.querySelector(selector)!.getBoundingClientRect();
  const main = bounds("main");
  // Every lamp stays under the parts that can be pressed or read.
  const covered = [".lcd", ".frame", "#lever", ".stops", "#lowerPanel"].filter(
    (selector) => {
      const node = document.querySelector(selector)!;
      const { x, y, width, height } = node.getBoundingClientRect();
      return [0.04, 0.5, 0.96].some((part) => {
        const front = document.elementFromPoint(
          x + width * part,
          y + height / 2,
        );
        return !front || !(node.contains(front) || front.contains(node));
      });
    },
  );
  return {
    ratio: main.height / main.width,
    covered,
    passes: getComputedStyle(document.querySelector(".housing")!).pointerEvents,
  };
}

test("筐体のランプは320pxからPCまで液晶や操作部を遮らない。メニューで休止", async ({
  page,
}) => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [460, 850],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const { ratio, ...rest } = await page.evaluate(geometry);
    expect(ratio).toBeCloseTo(1.74, 2);
    expect(rest).toEqual({ covered: [], passes: "none" });
  }
  await restore(page, { mode: "cz", left: 4 });
  const wave = await page.evaluate(readLamps);
  mirrored(wave);
  expect(wave.left).toMatchObject({ tint: "rgb(16, 196, 255)" });
  expect([wave.left.name, wave.ring.name]).toEqual(waves);
  await page.click("#menu");
  expect((await page.evaluate(readLamps)).left.play).toBe("paused");
  await page.click("#ok");
  expect((await page.evaluate(readLamps)).left.play).toBe("running");
});

test("STの液晶のふちの光は、メニューを開いている間は止まる", async ({
  page,
}) => {
  const s: GameState = {
    ...initial(),
    games: 80,
    mode: "rush",
    phase: "main",
    left: 17,
  };
  play(s, "hold");
  expect(start(s, "miss", () => 0.92)).toBe(true);
  await restore(page, s);
  await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "1");
  const rim = () =>
    page.locator("#stStory").evaluate((story) => {
      const { animationName, animationPlayState } = getComputedStyle(
        story,
        "::before",
      );
      return [animationName, animationPlayState];
    });
  expect(await rim()).toEqual(["st-iris", "running"]);
  await page.click("#menu");
  await expect.poll(rim).toEqual(["st-iris", "paused"]);
  await page.click("#ok");
  await expect.poll(rim).toEqual(["st-iris", "running"]);
});

// The light of a scene or an order lies under the answer to a paid role.
function jewels() {
  return Array.from(document.querySelectorAll(".diamonds i"), (node) => {
    const read = (part: string) => {
      const css = getComputedStyle(node, part);
      return {
        lit: css.backgroundImage !== "none" && css.opacity !== "0",
        color: css.backgroundColor,
        name: css.animationName,
        duration: css.animationDuration,
        delay: parseFloat(css.animationDelay),
        times: css.animationIterationCount,
      };
    };
    return { light: read("::before"), role: read("::after") };
  });
}
const lights = async (page: Page) =>
  (await page.evaluate(jewels)).map(({ light }) => light);
const dark = [false, false, false];

test("通常時の共通ベル・リプレイは精算時にリール枠だけを光らせ、リール下のランプは消したまま", async ({
  page,
}) => {
  for (const flag of ["common", "replay"] as const) {
    const s = initial();
    expect(start(s, flag, () => 0.92)).toBe(true);
    await restore(page, s);
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const key of ["3", "1", "2"]) {
      expect((await page.evaluate(readLamps)).ring.answer).toBe("none");
      expect((await lights(page)).map((x) => x.lit)).toEqual(dark);
      await page.keyboard.press(key);
    }
    const { ring, ...others } = await page.evaluate(readLamps);
    expect(ring.answer).toBe("lamp-answer");
    for (const lamp of Object.values(others))
      expect(lamp).toMatchObject({ answer: "none", tint: usual });
    await expect(page.locator("main")).toHaveCSS(
      "--role-tint",
      flag === "common" ? "#ffcf32" : "#3fdfff",
    );
    for (const { light, role } of await page.evaluate(jewels)) {
      expect(light.lit).toBe(false);
      expect(role.name).toBe("none");
    }
    await expect(page.locator(".faceplate, #lowerPanel")).toHaveCount(2);
    await expect(page.locator("#lowerPanel")).toHaveCSS(
      "animation-name",
      "none",
    );
  }
});

test("レア小役は第3停止で役の色をリール下の3灯に流し、再読み込みでは繰り返さない", async ({
  page,
}) => {
  const s = initial();
  expect(start(s, "chance", () => 0.92)).toBe(true);
  await restore(page, s);
  for (const key of ["1", "2", "3"]) {
    await expect(page.locator("main")).not.toHaveAttribute("data-payout");
    await page.keyboard.press(key);
  }
  await expect(page.locator("main")).toHaveAttribute("data-payout", "chance");
  const roles = (await page.evaluate(jewels)).map(({ role }) => role);
  for (const role of roles)
    expect(role).toMatchObject({
      color: "rgb(187, 117, 255)",
      name: "jewel-pay",
      times: "3",
    });
  expect(roles.map(({ delay }) => delay)).toEqual([0, 0.11, 0.22]);
  await page.reload();
  await expect(page.locator("main")).toHaveAttribute("data-zone", "normal");
  for (const { light, role } of await page.evaluate(jewels)) {
    expect(light.lit).toBe(false);
    expect(role.name).toBe("none");
  }
});

test("セッション・STではリール下のランプが場面の色で光り、止めたリールの下だけ消える", async ({
  page,
}) => {
  const rush = { mode: "rush", phase: "main", left: 17 } as const;
  for (const [fields, color] of [
    [{ mode: "cz", left: 4 }, "rgb(16, 196, 255)"],
    [{ ...rush, track: "drum" }, "rgb(255, 154, 36)"],
    [{ ...rush, track: "guitar" }, "rgb(58, 134, 255)"],
  ] as const) {
    const s = { ...initial(), games: 80, ...fields };
    expect(start(s, "miss", () => 0.92)).toBe(true);
    await restore(page, s);
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const light of await lights(page))
      expect(light).toMatchObject({ lit: true, color, name: "jewel-pulse" });
    await page.keyboard.press("2");
    await expect
      .poll(async () => (await lights(page)).map((x) => x.lit))
      .toEqual([true, false, true]);
    for (const key of ["1", "3"]) await page.keyboard.press(key);
    await expect
      .poll(async () => (await lights(page)).map((x) => x.lit))
      .toEqual([true, true, true]);
  }
});

test("ボーナスの押し順は次に止めるリールの下だけを金色に点け、全停止後は結果画に合わせて3灯を同時に光らせる", async ({
  page,
}) => {
  const s = initial();
  enterBonus(s, "double");
  play(s, "common");
  s.left = 15;
  expect(start(s, "bell", () => 0.4)).toBe(true);
  expect(s.spin?.nav).toEqual([1, 2, 0]);
  await restore(page, s);
  const wave = await page.evaluate(readLamps);
  mirrored(wave);
  expect(wave.left).toMatchObject({
    name: "lamp-wave",
    tint: "rgb(255, 96, 28)",
  });
  for (const reel of s.spin!.nav!) {
    await expect(page.locator("#bonusOrder > span").nth(reel)).toHaveClass(
      /next/,
    );
    await expect
      .poll(async () => (await lights(page)).map((x) => x.lit))
      .toEqual([0, 1, 2].map((index) => index === reel));
    expect((await lights(page))[reel]).toMatchObject({
      color: "rgb(255, 187, 38)",
      name: "none",
    });
    await aimReel(page, reel);
  }
  await expect(page.locator("#pay")).toHaveText("15");
  for (const { role } of await page.evaluate(jewels))
    expect(role).toMatchObject({ name: "jewel-pay", times: "1" });
  // The answer to the bell hides the light of the scene until it has faded.
  await expect
    .poll(async () => (await lights(page)).map((x) => x.lit))
    .toEqual([true, true, true]);
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusResult")).toBeVisible();
  const total = await page.evaluate(readLamps);
  mirrored(total);
  expect(total.left).toMatchObject({
    tint: "rgb(255, 176, 25)",
    duration: 0.68,
  });
  const finish = await lights(page);
  expect(finish[0]).toMatchObject({
    lit: true,
    color: "rgb(255, 176, 25)",
    // The answer to the last bell has already faded.
    name: "jewel-pulse, jewel-yield",
  });
  for (const light of finish) expect(light).toEqual(finish[0]);
});

test("上乗せの虹はリール下の3灯が同じ色で同時に変わり、再読み込みではレバーの点灯を繰り返さない", async ({
  page,
}) => {
  const s = blueSevens();
  await restore(page, s);
  await page.click("#lowerPanel");
  await stageReady(page);
  await expect(page.locator(skyView)).toHaveAttribute("data-lever", "");

  expect(start(s, "miss", () => 0.98)).toBe(true);
  s.amount!.turn!.heat = 4;
  await restore(page, s);
  await stageReady(page);
  await expect(page.locator("main")).toHaveAttribute("data-sky-heat", "4");
  await expect(page.locator(skyView)).not.toHaveAttribute("data-lever");
  const colors = new Set<string>();
  for (let i = 0; i < 6; i++) {
    const [left, ...others] = await lights(page);
    expect(left).toMatchObject({ lit: true, name: "jewel-spectrum" });
    for (const light of others) expect(light).toEqual(left);
    colors.add(left.color);
    await page.waitForTimeout(120);
  }
  expect(colors.size).toBeGreaterThan(1);
});

test("当落待ちは静止し、導光板と同時に筐体全体が同じ色で走り出す", async ({
  page,
}) => {
  const s = initial();
  play(s, "cz");
  await restore(page, s);
  await expect(page.locator("#suspense")).toBeVisible();
  const before = await page.evaluate(readLamps);
  for (const lamp of Object.values(before)) expect(lamp.name).toBe("none");
  await page.keyboard.press("b");
  await page.click("#lowerPanel");
  await expect(page.locator(".light-guide[data-tone=cyan]")).toBeVisible();
  const guide = await page.evaluate(readLamps);
  mirrored(guide);
  expect([guide.left.name, guide.ring.name]).toEqual(waves);
  expect(guide.left).toMatchObject({
    tint: "rgb(24, 223, 255)",
    duration: 0.48,
  });
  await expect(page.locator("#awardArt:not([data-primed])")).toBeVisible({
    timeout: 10000,
  });
  const entry = await page.evaluate(readLamps);
  mirrored(entry);
  expect(entry.left.tint).toBe("rgb(19, 227, 237)");
});

test("はずれは普段の光のまま、スイカは第3停止だけで役の色が3回昇り、復元では再発光しない", async ({
  page,
}) => {
  for (const flag of ["miss", "melon"] as const) {
    const s = initial();
    expect(start(s, flag, () => 0.92)).toBe(true);
    await restore(page, s);
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const key of ["1", "2", "3"]) {
      if (flag === "melon") await aimReel(page, Number(key) - 1);
      else await page.keyboard.press(key);
      const lamps = await page.evaluate(readLamps);
      mirrored(lamps);
      const paid = flag === "melon" && key === "3";
      expect(lamps.left).toMatchObject(
        paid
          ? { answer: "lamp-swell", name: "lamp-climb", count: "3" }
          : { answer: "none", name: "lamp-wave", tint: usual },
      );
      expect(lamps.ring.answer).toBe(paid ? "lamp-answer" : "none");
      if (paid) expect(lamps.left.band).toContain("19, 237, 146");
    }
    await page.reload();
    await expect(page.locator("main")).toHaveAttribute("data-zone", "normal");
    const { left, ring } = await page.evaluate(readLamps);
    expect([left.answer, ring.answer]).toEqual(["none", "none"]);
  }
});
