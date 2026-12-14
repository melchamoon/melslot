import { forceDetails, forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
test("先バレと一発告知の点灯はリロードで復元し第三停止で消灯する", async ({
  page,
}, info) => {
  await page.goto("/");

  for (const [mode, flag, lamp] of [
    ["early", "prelude", "headsUp"],
    ["win", "judge", "victory"],
  ] as const) {
    await page.click("#menu");
    await page.selectOption("#signal", mode);
    await page.selectOption("#moviesMode", "off");
    await page.click("#ok");
    await forceNext(page, flag);
    await page.click("#lowerPanel");
    const led = page.locator("#signalLamp");
    if (mode === "win") {
      await expect(led).toBeHidden();
      for (const key of "123") await page.keyboard.press(key);
      await expect(led).toBeHidden();
      await expect(page.locator("#suspense")).toBeVisible();
      await page.reload();
      await expect(led).toBeHidden();
      await page.click("#lowerPanel");
    }
    await expect(led).toHaveAttribute("data-light", lamp);
    await expect(led).toBeVisible();
    await page.keyboard.press("1");
    await page.reload();
    await expect(led).toBeVisible();
    await expect(led).toHaveAttribute("data-light", lamp);
    await page.keyboard.press("2");
    await page.waitForTimeout(360);
    await page.screenshot({
      path: "test-results/" + info.project.name + "/" + mode + ".png",
    });
    await page.keyboard.press("3");
    await expect(led).toBeHidden();
  }
});
test("AT選曲は保存してもプロローグは155 BPMのまま。上位ATの自動選曲に戻せる", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const stage = page.locator("main");
  await page.goto("/");

  await page.click("#menu");
  const options = await page
    .locator("#setlist option")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("value")));
  expect(options).toEqual(["auto", "rush", "upper"]);
  await page.selectOption("#setlist", "rush");
  await page.click("#ok");
  await forceNext(page, "top");
  await page.click("#lowerPanel");
  for (const n of "123") await page.keyboard.press(n);
  await page.click("#lowerPanel");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(stage).toHaveAttribute("data-zone", "at");
  await expect(stage).toHaveAttribute("data-music", "rush");
  // The stage retains the selected AT arrangement. Animation timing follows
  // the full-length bonus recording until the prologue has ended.
  const bonusBeat = 60_000 / 155 + "ms";
  await expect(stage).toHaveCSS("--beat", bonusBeat);
  await page.reload();
  await expect(stage).toHaveAttribute("data-music", "rush");
  await page.click("#menu");
  await expect(page.locator("#setlist")).toHaveValue("rush");
  await page.click('[data-jump="soundTitle"]');
  await page.waitForTimeout(370);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/setlist.png",
  });
  await page.selectOption("#setlist", "auto");
  await page.click("#ok");
  await expect(stage).toHaveAttribute("data-music", "upper");
  await expect(stage).toHaveCSS("--beat", bonusBeat);
  await expect(page.locator("#backdrop video")).toHaveCount(0);
  expect(errors).toEqual([]);
});

function observeLever() {
  Math.random = () => 0.98;
  const notes: number[] = [];
  const param = AudioParam.prototype;
  param.setValueAtTime = new Proxy(Reflect.get(param, "setValueAtTime"), {
    apply(fn, node: AudioParam, args: [number, number]) {
      if (args[0] > 100) notes.push(args[0]);
      return Reflect.apply(fn, node, args);
    },
  });
  Object.defineProperty(window, "leverNotes", { value: notes });
}

test("先バレはランプだけ。通常のレバー音は残し、旧4音を重ねない", async ({
  page,
}) => {
  await page.addInitScript(observeLever);
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#signal", "early");
  await page.click("#ok");
  await forceNext(page, "prelude");
  await page.click("#lowerPanel");
  const lamp = page.locator("#signalLamp");
  await expect(lamp).toHaveAttribute("data-light", "headsUp");
  await expect(lamp).toBeVisible();
  const notes = await page.evaluate(() => Reflect.get(window, "leverNotes"));
  expect(notes).toEqual([140, 392]);
  for (const key of "123") await page.keyboard.press(key);
  await expect(lamp).toBeHidden();
});

test("一発告知のVは発表レバーで点灯。旧7音はBET・発表・再表示・再読込のすべてで鳴らさない", async ({
  page,
}) => {
  await page.addInitScript(observeLever);
  const heard = async () => {
    const notes: number[] = await page.evaluate(() =>
      Reflect.get(window, "leverNotes"),
    );
    expect(notes.join(",")).not.toContain("659,784,988,1319,1568,1976,2637");
    return notes.filter((n) => n === 140).length;
  };
  await page.goto("/");
  await page.click("#menu");
  await page.check("#manualBet");
  await page.selectOption("#signal", "win");
  await page.click("#ok");
  await forceNext(page, "cz");
  await page.click("#lowerPanel");
  await page.click("#lever");
  expect(await heard()).toBe(1);
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#suspense")).toBeVisible();
  await page.click("#lowerPanel");
  await expect(page.locator("#signalLamp")).toBeHidden();
  expect(await heard()).toBe(1);
  await page.click("#lever");
  await expect(page.locator("#signalLamp")).toHaveAttribute(
    "data-light",
    "victory",
  );
  expect(await heard()).toBe(2);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.click("#menu");
  await page.click("#ok");
  expect(await heard()).toBe(2);
  await page.reload();
  await expect(page.locator("#signalLamp")).toBeVisible();
  expect(await heard()).toBe(0);
});

test("上位ATへ直接進むときもVは発表レバーで点灯し、色付きの逆回転からセッション柄を揃える", async ({
  page,
}) => {
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#signal", "win");
  await page.click("#ok");
  await forceDetails(page, "extra", {
    result: "now",
    game: "4",
    role: "replay",
    freeze: "red",
  });
  await page.click("#lowerPanel");
  const lamp = page.locator("#signalLamp");
  await expect(lamp).toBeHidden();
  for (const key of "123") await page.keyboard.press(key);
  await expect(lamp).toBeHidden();
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(
    page.locator(".light-guide,.frame[data-reveal],.hit-lit"),
  ).toHaveCount(0);
  await page.reload();
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await expect(lamp).toHaveAttribute("data-light", "victory");
  // The red reverse spin runs on into the session symbols.
  await expect(page.locator(".frame[data-jackpot]")).toHaveCount(1, {
    timeout: 5000,
  });
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(
    0,
    {
      timeout: 12000,
    },
  );
  await expect(page.locator("#awardArt")).toHaveAttribute("data-kind", "upper");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  await expect(lamp).toBeHidden();
});
