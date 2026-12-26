import { productionSetting } from "../src/engine/rules.ts";
import { productionURL } from "./ports.ts";
import { addSaveInitScript } from "./save-script.ts";
import { initial, start, stop as stopReel } from "../src/engine/game.ts";
import { enterDaily } from "../src/daily-stage.ts";
import { seedSave } from "./save.ts";
import { key } from "../src/storage.ts";
import type { Page } from "@playwright/test";
import { forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

for (const hasSave of [false, true]) {
  test(`起動中は Loading を表示し、準備後に遊技画面を表示する（保存データ${hasSave ? "あり" : "なし"}）`, async ({
    page,
  }) => {
    const state = hasSave ? { ...initial(), games: 42, coins: 320 } : initial();
    if (hasSave) {
      await addSaveInitScript(
        page,
        ({ name, s }) => {
          window.testSave.setItem(name, JSON.stringify({ s, sound: false }));
        },
        { name: key, s: state },
      );
    }
    let release!: () => void;
    const pending = new Promise<void>((done) => {
      release = done;
    });
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() === "script") await pending;
      await route.continue();
    });

    const loading = page
      .getByRole("status")
      .filter({ hasText: /^\s*Loading\s*$/ });
    const cabinet = page.locator("#cabinet");
    try {
      await page.goto("/", { waitUntil: "commit" });
      await expect(loading).toBeVisible();
      // The pictures do not wait for the program either.
      for (const picture of await loading.locator("img").all())
        await expect(picture).toBeVisible();
      await expect(cabinet).toBeHidden();
      await page.keyboard.press("Tab");
      await expect(cabinet.locator(":focus")).toHaveCount(0);
    } finally {
      release();
    }

    // The scripts only start to load here. How long they take depends on the
    // machine, so wait like the fixture does, without a limit of its own.
    await loading.waitFor({ state: "hidden" });
    await expect(cabinet).toBeVisible();
    await expect(cabinet.locator("#games")).toHaveText(String(state.games));
    await expect(cabinet.locator("#coins")).toHaveText(String(state.coins));
    await expect(cabinet.locator(".reel")).toHaveCount(3);
    await cabinet.locator("#lowerPanel").click();
    await expect(cabinet.locator(".spinning")).toHaveCount(3);
  });
}

test.describe("起動画面の切り替わり", () => {
  test.use({ startupMotion: true, reducedMotion: "no-preference" });

  test("読み込みが長いときは、二人が跳んでから遊技画面に替わる", async ({
    page,
  }) => {
    // Stop the moment that the screen stays at least, so that the load is long.
    await page.addInitScript(() => {
      const pause = new CSSStyleSheet();
      pause.replaceSync("#startupLoading { animation-play-state: paused }");
      document.adoptedStyleSheets.push(pause);
    });
    await page.goto("/", { waitUntil: "commit" });
    const loading = page.locator("#startupLoading");
    const cabinet = page.locator("#cabinet");
    // The program has started and has every face it asks for.
    await expect(page.locator(".reel")).toHaveCount(3);
    await page.waitForFunction(() =>
      [...document.fonts].every(({ status }) => status === "loaded"),
    );
    await page.waitForFunction(() => {
      const [paint] = performance.getEntriesByName("first-contentful-paint");
      return paint && performance.now() - paint.startTime > 1000;
    });
    await expect(loading).not.toHaveClass("leaving");
    await expect(cabinet).toBeHidden();

    const seen = page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const screen = document.getElementById("startupLoading");
          if (!screen) throw Error("起動画面がありません");
          const names: string[] = [];
          screen.addEventListener("animationend", ({ animationName }) => {
            names.push(animationName);
            if (animationName === "startup-fade") resolve(names);
          });
          document.adoptedStyleSheets = [];
        }),
    );
    expect(await seen).toEqual([
      "startup-hold",
      "startup-jump",
      "startup-fade",
    ]);
    await expect(loading).toHaveCount(0);
    await expect(cabinet).toBeVisible();
    await cabinet.locator("#lowerPanel").click();
    await expect(cabinet.locator(".spinning")).toHaveCount(3);
  });

  test("一瞬で読み込めたときは、起動画面を合計0.3秒だけ見せてすぐ遊べる", async ({
    page,
  }) => {
    await page.goto("/");
    await openDebug(page, "films");
    const steps = page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const seen: string[] = [];
          document.addEventListener("animationstart", (event) => {
            const { target, animationName } = event;
            if (!(target instanceof Element) || target.id !== "startupLoading")
              return;
            const style = getComputedStyle(target);
            seen.push(
              [
                animationName,
                style.animationDuration,
                style.animationDelay,
                style.pointerEvents,
              ].join(" "),
            );
            if (animationName === "startup-fade") resolve(seen);
          });
        }),
    );
    await page.click('[data-startup="0"]');
    expect(await steps).toEqual([
      "startup-hold 0.18s 0s auto",
      "startup-fade 0.12s 0s none",
    ]);
    await expect(page.locator("#startupLoading")).toHaveCount(0);
    await page.locator("#lowerPanel").click();
    await expect(page.locator(".spinning")).toHaveCount(3);
  });
});

test("デバッグから起動画面を3秒と20秒で表示してゲージを伸ばし、タップか Esc で早く終える", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
  const loading = page.locator("#startupLoading");
  const cabinet = page.locator("#cabinet");
  const show = async (seconds: number) => {
    await openDebug(page, "films");
    await page.click(`[data-startup="${seconds}"]`);
    await expect(loading).toBeVisible();
    await expect(cabinet).toBeHidden();
  };
  const progress = () =>
    loading.evaluate((screen) =>
      Number(getComputedStyle(screen).getPropertyValue("--progress")),
    );
  const gone = async () => {
    await expect(loading).toHaveCount(0);
    await expect(cabinet).toBeVisible();
  };
  for (const seconds of [3, 20]) {
    await show(seconds);
    expect(await progress()).toBe(0);
    await page.clock.runFor(seconds * 500);
    expect(await progress()).toBeGreaterThanOrEqual(48);
    expect(await progress()).toBeLessThanOrEqual(50);
    await page.clock.runFor(seconds * 500 - 100);
    await expect(loading).toBeVisible();
    expect(await progress()).toBeGreaterThanOrEqual(95);
    await page.clock.runFor(100);
    await gone();
  }
  await show(20);
  // The lever behind the picture stays where it is.
  await page.keyboard.press("Space");
  await loading.click();
  await gone();
  await expect(cabinet.locator("#games")).toHaveText("0");
  await expect(cabinet.locator(".spinning")).toHaveCount(0);
  await show(20);
  await page.keyboard.press("Escape");
  await gone();
  await page.keyboard.press("Space");
  await expect(cabinet.locator(".spinning")).toHaveCount(3);
});

// Holds back files until the test lets them go.
async function hold(page: Page, files: RegExp) {
  let release!: () => void;
  const pending = new Promise<void>((done) => {
    release = done;
  });
  const requests: string[] = [];
  await page.route(files, async (route) => {
    requests.push(route.request().url());
    await pending;
    await route.continue();
  });
  return { release, requests };
}

test("何も届かない間もゲージを動かし続け、準備が終わると100%にして筐体に替わる", async ({
  page,
}) => {
  const program = await hold(page, /\.js(?:[?#]|$)/);
  const last = await hold(page, /\/assets\/housing-cap-red\.webp/);
  await page.goto("/", { waitUntil: "commit" });
  const loading = page.locator("#startupLoading");
  const progress = () =>
    loading.evaluate((screen: HTMLElement) =>
      Number(screen.style.getPropertyValue("--progress")),
    );
  await expect(loading).toHaveClass("counting");
  const steps = loading.evaluate(
    (screen: HTMLElement) =>
      new Promise<number[]>((resolve) => {
        const seen: number[] = [];
        new MutationObserver(() => {
          seen.push(Number(screen.style.getPropertyValue("--filled")));
          if (screen.classList.contains("leaving")) resolve(seen);
        }).observe(screen, { attributes: true });
      }),
  );
  // The program does not arrive, but the bar goes on.
  for (let i = 0; i < 3; i++) {
    const before = await progress();
    await expect.poll(progress).toBeGreaterThan(before);
  }
  program.release();
  // The same for the last picture.
  await expect.poll(progress).toBeGreaterThanOrEqual(90);
  await expect(loading).toBeVisible();
  const shared = await page.evaluate(() => {
    const sizes = new Map<string, number>();
    for (const file of performance.getEntriesByType("resource"))
      if (
        file instanceof PerformanceResourceTiming &&
        /\/(?!daily-)[^/]+\.(?:webp|png|jpg|svg|woff2)$/.test(file.name)
      )
        sizes.set(file.name, file.encodedBodySize);
    return [...sizes.values()].reduce((sum, size) => sum + size, 0) / 1e6;
  });
  // If this fails, the first view has become lighter or heavier. Correct the
  // sizes in index.html.
  expect(shared).toBeGreaterThan(3.4);
  expect(shared).toBeLessThan(4.2);
  expect(await progress()).toBeLessThan(100);
  last.release();
  const seen = await steps;
  expect(seen).toEqual(seen.toSorted((a, b) => a - b));
  expect(seen.at(-1)).toBe(100);
  await loading.waitFor({ state: "detached" });
});

test("最初の画面の絵がそろうまで Loading を続け、欠けた筐体や暗い液晶を見せない", async ({
  page,
}) => {
  const picture = await hold(page, /\/assets\/housing-frame\.webp/);
  await page.goto("/", { waitUntil: "commit" });
  await expect.poll(() => picture.requests.length).toBeGreaterThan(0);
  await page.waitForFunction(
    () => !!document.querySelector("main")?.dataset.zone,
  );
  await expect(page.locator("#startupLoading")).toBeVisible();
  await expect(page.locator("#cabinet")).toBeHidden();
  picture.release();
  await page.locator("#startupLoading").waitFor({ state: "detached" });
  await expect(page.locator("#cabinet")).toBeVisible();
});

test("パロディの復元では最初のカットが描けてから筐体を表示する", async ({
  page,
}) => {
  const s = initial(enterDaily("night"));
  start(s, "middleCherry", () => 0.98);
  for (const reel of [0, 1, 2]) stopReel(s, reel);
  await seedSave(page, { s, sound: false }, 0.98);
  const picture = await hold(page, /\/parody\/notebook\/class\.webp/);
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect.poll(() => picture.requests.length).toBeGreaterThan(0);
    await expect(page.locator("#startupLoading")).toBeVisible();
    await expect(page.locator("#cabinet")).toBeHidden();
  } finally {
    picture.release();
  }
  await page.locator("#startupLoading").waitFor({ state: "detached" });
  expect(await page.locator("#parody[data-turn='1']").isVisible()).toBe(true);
});

test("効果音のパックが届く前から基本の音で遊べ、残りの割合を示して終わると消す", async ({
  page,
}) => {
  await observeTakes(page);
  const effects = await hold(page, /\.sfx(?:[?#]|$)/);
  const zones: string[] = [];
  page.on("request", (request) => {
    if (/\.score(?:[?#]|$)/.test(request.url())) zones.push(request.url());
  });
  await page.goto("/");
  await expect.poll(() => effects.requests.length).toBe(1);
  await page.locator("#lowerPanel").click();
  for (const stop of "123") await page.keyboard.press(stop);
  await expect
    .poll(async () => (await playLog(page)).map((take) => take.key))
    .toEqual(expect.arrayContaining(["reelStop"]));

  const meter = page.getByRole("progressbar", { name: "音をロード中" });
  await expect(meter).toHaveText(/^音をロード中 \d+%$/);
  // It lies between the counters and the glass, on top of neither.
  const box = (await meter.boundingBox())!;
  const glass = (await page.locator(".lcd").boundingBox())!;
  const counters = (await page.locator("#games").boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(glass.y + 0.5);
  expect(box.y).toBeGreaterThanOrEqual(counters.y + counters.height);
  // The songs of the zones wait for their turn on the line.
  expect(zones).toEqual([]);

  // Without sound there is nothing to wait for.
  await page.locator("#sound").click();
  await expect(meter).toHaveCount(0);
  await page.locator("#sound").click();
  await expect(meter).toHaveCount(1);
  effects.release();
  await expect(meter).toHaveCount(0);
  await readyTakes(page);
  expect(effects.requests).toHaveLength(1);
  await expect.poll(() => zones.length).toBe(1);
});

test("効果音のパックを取得できなくても遊技を続け、通信が戻ると取り直す", async ({
  page,
}) => {
  await observeTakes(page);
  let online = false;
  let requests = 0;
  await page.route(/\.sfx(?:[?#]|$)/, async (route) => {
    requests++;
    if (online) await route.continue();
    else await route.abort();
  });
  await page.goto("/");
  await expect.poll(() => requests).toBe(1);
  await page.locator("#lowerPanel").click();
  for (const stop of "123") await page.keyboard.press(stop);
  await expect(page.locator(".spinning")).toHaveCount(0);
  expect(requests).toBe(1);
  await expect(page.locator("#soundMeter")).toHaveCount(0);
  online = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await readyTakes(page);
  expect(requests).toBe(2);
});

test("神社と今の場所のパロディを遊技開始後に先読みし、消音中は専用音源を取らない", async ({
  page,
}) => {
  const s = { ...initial(enterDaily("night")), games: 99, since: 99 };
  await seedSave(page, { s, sound: false }, 0.98);
  const paths: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (/shrine.*webp|\/parody\/|\.parody$/.test(path)) paths.push(path);
  });
  const house = await hold(page, /\/shrine\.webp$/);
  try {
    await page.goto("/", { waitUntil: "commit" });
    await page.locator("#startupLoading").waitFor({ state: "detached" });
    await expect(page.locator("#cabinet")).toBeVisible();
    await expect.poll(() => house.requests.length).toBe(1);
    expect(paths).toEqual(["/assets/shrine.webp"]);
  } finally {
    house.release();
  }
  await expect
    .poll(() => paths.includes("/parody/notebook/class.webp"))
    .toBe(true);
  expect(paths).toContain("/assets/shrine-miko.webp");
  expect(
    paths.filter(
      (path) =>
        !path.includes("/notebook/") && !path.includes("/assets/shrine"),
    ),
  ).toEqual([]);
});

test("本番の初期画面の素材が増えすぎず、演出と音源を先に取得しない", async ({
  page,
}) => {
  const s = initial(enterDaily("night"));
  s.setting = productionSetting;
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto(productionURL);
  const startup = await page.evaluate(() => {
    const ready = performance.getEntriesByName("cabinetReady")[0].startTime;
    const entries = performance
      .getEntriesByType("resource")
      .filter(
        (entry): entry is PerformanceResourceTiming =>
          entry instanceof PerformanceResourceTiming && entry.startTime < ready,
      );
    // WebKit reports the same file again for the first-view decode.
    const sizes = new Map<string, number>();
    for (const { name, encodedBodySize } of entries)
      sizes.set(name, Math.max(encodedBodySize, sizes.get(name) ?? 0));
    return {
      bytes: [...sizes.values()].reduce((sum, size) => sum + size, 0),
      early: entries
        .map((entry) => new URL(entry.name).pathname)
        .filter((path) =>
          /\.(mp3|mp4|sfx|score|encore|parody)$|\/parody\/|\/shrine.*webp$/.test(
            path,
          ),
        ),
    };
  });
  // Night uses about 6.2 MB in the local production preview.
  expect(startup.early).toEqual([]);
  expect(startup.bytes).toBeGreaterThan(0);
  expect(startup.bytes).toBeLessThan(7_000_000);
});

test("神社からの再開時は巫女の絵が届くまで起動画面を保つ", async ({ page }) => {
  const s = initial();
  s.games = s.since = 100;
  s.shrine = { step: "gift", since: 100 };
  await seedSave(page, { s, sound: false }, 0.98);
  const held = await hold(page, /shrine-miko\.webp$/);
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect.poll(() => held.requests.length).toBe(1);
    await expect(page.locator("#startupLoading")).toBeVisible();
  } finally {
    held.release();
  }
  await expect(page.locator("#shrine .mel")).toBeVisible();
});

test("通常の音源を優先し、取得中のパロディ音源をレバーで取り直さない", async ({
  page,
}) => {
  await seedSave(page, { s: initial(enterDaily("night")), sound: true }, 0.98);
  const score = await hold(page, /\.score$/);
  const audio = await hold(page, /\/notebook\.parody$/);
  const images: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/parody/notebook/")) images.push(request.url());
  });
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect.poll(() => score.requests.length).toBe(1);
    expect(images).toEqual([]);
    expect(audio.requests).toEqual([]);
    score.release();
    await expect.poll(() => audio.requests.length).toBe(1);
    expect(images.length).toBeGreaterThan(0);
    await forceNext(page, "middleCherry");
    await page.keyboard.press("Space");
    await expect(page.locator(".spinning")).toHaveCount(3);
  } finally {
    score.release();
    audio.release();
  }
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "notebook");
  expect(audio.requests).toHaveLength(1);
  expect(new Set(images).size).toBe(images.length);
});
