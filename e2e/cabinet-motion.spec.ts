import { aimReel } from "./aim-reel.ts";
import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { enterBonus } from "./bonus-entry.ts";
import { expect, test } from "./fixtures.ts";
import { blueSevens, skyView, stageReady } from "./sky-stage.ts";

function play(s: GameState, flag: Flag) {
  expect(start(s, flag, () => 0.92)).toBe(true);
  for (const id of s.spin?.nav ?? [0, 1, 2]) expect(stop(s, id)).toBe(true);
}

async function restore(page: Page, fields: Partial<GameState>) {
  await page.evaluate(
    (s) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s, sound: false, levels: {} }),
      );
    },
    { ...initial(), games: 80, ...fields },
  );
  await page.reload();
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => (Math.random = () => 0.98));
  await page.goto("/");
});

function lamps() {
  const read = (selector: string, part = "::before") => {
    const css = getComputedStyle(document.querySelector(selector)!, part);
    return {
      name: css.animationName,
      duration: parseFloat(css.animationDuration),
      delay: parseFloat(css.animationDelay),
      play: css.animationPlayState,
      hue: css.backgroundImage,
    };
  };
  return {
    rail: read(".cabinet-glass i", ""),
    mirror: read(".cabinet-glass i + i", ""),
    top: read(".crown > span"),
    left: read(".cabinet-glass i"),
    right: read(".cabinet-glass i + i"),
    inner: read(".cabinet-glass i", "::after"),
    slit: read(".bay"),
    otherSlit: read(".bay", "::after"),
    guide: read("main"),
  };
}

function relays() {
  const actions = document
    .querySelector("main")!
    .getAnimations({ subtree: true })
    .filter(
      (a) =>
        a instanceof CSSAnimation && a.animationName.startsWith("cabinet-"),
    );
  function at(phase: number) {
    for (const animation of actions) {
      const t = animation.effect!.getTiming();
      animation.pause();
      animation.currentTime = Number(t.duration) * phase + Number(t.delay);
    }
    const sample = (s: string) =>
      getComputedStyle(document.querySelector(s)!, "::before");
    return {
      x: new DOMMatrix(sample(".crown > span").transform).m41,
      y: new DOMMatrix(sample(".cabinet-glass i").transform).m42,
      // The third layer is the emitter. WebKit interpolates a few
      // thousandths of a percent across exact keyframe boundaries.
      position: parseFloat(sample(".bay").backgroundPositionY.split(",")[2]),
    };
  }
  return {
    head: at(0.04),
    shoulder: at(0.18),
    rail: at(0.36),
    skirt: at(0.49),
  };
}

test("上部から外枠とリール横へ左右同時に光が走り、STの曲ごとに反射色が変わる", async ({
  page,
}) => {
  const usual = await page.evaluate(lamps);
  expect(usual.top.name).toBe("none");
  expect(usual.left.name).toBe("none");
  expect(usual.slit.name).toBe("none");
  const rush = { mode: "rush", phase: "main", left: 17 } as const;
  await restore(page, { ...rush, track: "drum" });
  const drum = await page.evaluate(lamps);
  expect(drum.top.name).toBe("cabinet-crown");
  expect(drum.left.name).toBe("cabinet-reflection");
  expect(drum.slit.name).toBe("cabinet-rack");
  expect(drum.left.duration).toBeLessThan(usual.left.duration);

  await restore(page, { ...rush, track: "guitar" });
  const guitar = await page.evaluate(lamps);
  for (const state of [usual, drum, guitar]) {
    expect(state.left).toEqual(state.right);
    expect(state.slit).toEqual(state.otherSlit);
  }
  expect(guitar.inner.hue).not.toEqual(drum.inner.hue);
  expect(guitar.guide.hue).toBe(usual.guide.hue);
  const { head, shoulder, rail, skirt } = await page.evaluate(relays);
  expect(shoulder.x).toBeLessThan(head.x);
  expect(rail.y).toBeGreaterThan(shoulder.y);
  expect(shoulder.position).toBeCloseTo(-68, 3);
  expect(rail.position).toBeCloseTo(shoulder.position, 3);
  expect(skirt.position).toBeGreaterThan(100);
});

function geometry() {
  const bounds = (selector: string) =>
    document.querySelector(selector)!.getBoundingClientRect();
  const left = bounds(".cabinet-glass i");
  const right = bounds(".cabinet-glass i + i");
  const lcd = bounds(".lcd");
  const panel = bounds("#lowerPanel");
  return {
    clear: left.right < lcd.left && right.left > lcd.right,
    target: document.elementFromPoint(
      panel.x + panel.width / 2,
      panel.y + panel.height / 2,
    )?.id,
    controls: [
      ".lcd",
      ".frame",
      ".diamonds",
      ".meter",
      "#lever",
      ".stops",
      "#lowerPanel",
    ].map((s) => bounds(s).toJSON()),
  };
}

test("外枠の照明は320pxからPCまで液晶や下パネルの操作を遮らない。メニューで休止", async ({
  page,
}) => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [460, 850],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const active = await page.evaluate(geometry);
    expect(active).toMatchObject({ clear: true, target: "lowerPanel" });
  }
  await restore(page, { mode: "cz", left: 4 });
  const wave = await page.evaluate(lamps);
  expect(wave.rail.name).toBe("cabinet-wave");
  expect(wave.rail).toEqual(wave.mirror);
  expect(wave.slit).toEqual(wave.otherSlit);
  expect(wave.slit.name).toBe(wave.rail.name);
  expect(wave.slit.delay).toBe(wave.rail.delay);
  expect(wave.slit.duration).toBe(wave.rail.duration);
  await page.click("#menu");
  expect((await page.evaluate(lamps)).rail.play).toBe("paused");
  await page.click("#ok");
  expect((await page.evaluate(lamps)).rail.play).toBe("running");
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

test("通常時のベル・リプレイは精算時にルーバーだけを光らせ、リール下のランプは消したまま", async ({
  page,
}) => {
  for (const flag of ["bell", "replay"] as const) {
    const s = initial();
    expect(start(s, flag, () => 0.92)).toBe(true);
    await restore(page, s);
    await expect(page.locator(".spinning")).toHaveCount(3);
    for (const key of ["3", "1", "2"]) {
      expect((await page.evaluate(lamps)).slit.name).toBe("none");
      expect((await lights(page)).map((x) => x.lit)).toEqual(dark);
      await page.keyboard.press(key);
    }
    const paid = await page.evaluate(lamps);
    expect(paid.slit.name).toBe("cabinet-rise");
    expect(paid.slit).toEqual(paid.otherSlit);
    expect(paid.left.name).toBe("none");
    expect(paid.slit.hue).toContain(
      flag === "bell" ? "255, 207, 50" : "63, 223, 255",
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
    [{ ...rush, track: "drum" }, "rgb(255, 167, 71)"],
    [{ ...rush, track: "guitar" }, "rgb(98, 159, 255)"],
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
  expect(start(s, "bell", () => 0.58)).toBe(true);
  expect(s.spin?.nav).toEqual([1, 2, 0]);
  await restore(page, s);
  const wave = await page.evaluate(lamps);
  expect(wave.rail.name).toBe("cabinet-wave");
  expect(wave.rail.hue).toContain("255, 96, 28");
  expect(wave.rail).toEqual(wave.mirror);
  expect(wave.slit).toEqual(wave.otherSlit);
  expect(wave.slit.duration).toBeCloseTo(wave.top.duration / 2);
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
    await page.keyboard.press(String(reel + 1));
  }
  await expect(page.locator("#pay")).toHaveText("15");
  for (const { role } of await page.evaluate(jewels))
    expect(role).toMatchObject({ name: "jewel-pay", times: "1" });
  await page.click("#lowerPanel");
  await expect(page.locator("#bonusResult")).toBeVisible();
  const total = await page.evaluate(lamps);
  expect(total.rail.hue).toContain("255, 176, 25");
  expect(total.slit.duration).toBe(0.68);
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

test("当落待ちは静止し、導光板の外枠を保ちながら左右のルーバーを点灯", async ({
  page,
}) => {
  const s = initial();
  play(s, "cz");
  await restore(page, s);
  await expect(page.locator("#suspense")).toBeVisible();
  const before = await page.evaluate(lamps);
  expect(before.guide.name).toBe("none");
  expect(before.left.name).toBe("none");
  await page.keyboard.press("b");
  await page.click("#lowerPanel");
  await expect(page.locator(".light-guide[data-tone=cyan]")).toBeVisible();
  const guide = await page.evaluate(lamps);
  expect(guide.guide.name).toBe("lamp-chase");
  expect([guide.top.name, guide.left.name, guide.slit.name]).toEqual([
    "none",
    "none",
    "cabinet-wave",
  ]);
  expect(guide.slit).toEqual(guide.otherSlit);
  expect(guide.slit.hue).toContain("24, 223, 255");
  await expect(page.locator("#awardArt:not([data-primed])")).toBeVisible({
    timeout: 10000,
  });
  const entry = await page.evaluate(lamps);
  expect(entry.rail.hue).toContain("19, 227, 237");
  expect(entry.slit.hue).toContain("19, 227, 237");
});

test("はずれは静止、スイカは第3停止だけで左右同時に上昇し、復元では再発光しない", async ({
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
      const light = await page.evaluate(lamps);
      const paid = flag === "melon" && key === "3";
      expect(light.left.name).toBe(paid ? "cabinet-climb" : "none");
      expect(light.slit.name).toBe(paid ? "cabinet-rise" : "none");
      expect(light.left).toEqual(light.right);
      expect(light.slit).toEqual(light.otherSlit);
    }
    await page.reload();
    await expect(page.locator("main")).toHaveAttribute("data-zone", "normal");
    expect((await page.evaluate(lamps)).slit.name).toBe("none");
  }
});
