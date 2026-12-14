import type { Page } from "@playwright/test";
import { forceNext, forceDetails } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { bonusUnlock, flowerUnlock } from "./reveal-times.ts";
import { acceptAward } from "./award-controls.ts";

async function settle(page: Page) {
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
}
async function setup(page: Page, key: string) {
  await forceNext(page, key);
  await settle(page);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#awardArt")).toBeHidden();
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(0);
}

// Record the landing and first live frame in the page. On a busy runner,
// separate assertions can span the unlock and the later film entrance.
function observeReveal() {
  const frame = document.querySelector<HTMLElement>(".frame")!;
  const trace = {
    tone: "",
    glow: "",
    exposed: [] as string[],
    spinningAtLanding: -1,
    elapsed: 0,
    picture: false,
    overlays: -1,
  };
  // The game clock starts inside the click handler, before drawing the
  // guide and reel strips. A mutation callback runs after all that work.
  let start: number | undefined;
  document.getElementById("lowerPanel")!.addEventListener(
    "click",
    () => {
      start = performance.now();
    },
    { capture: true, once: true },
  );
  let plate: HTMLElement | null = null;
  const observer = new MutationObserver(() => {
    if (start === undefined) return;
    const guide = document.querySelector<HTMLElement>(".light-guide");
    const phase = frame.dataset.reveal;
    if (!plate && guide && phase === "align") {
      plate = guide;
      trace.tone = guide.dataset.tone ?? "";
    }
    if (!plate) return;
    const spinning = document.querySelectorAll(".spinning").length;
    if (
      trace.spinningAtLanding === -1 &&
      phase === "session" &&
      guide === plate &&
      document.querySelectorAll("#reels .hit-lit").length === 3
    ) {
      trace.glow = frame.dataset.glow ?? "";
      trace.spinningAtLanding = spinning;
      for (const el of document.querySelectorAll(
        "#stage,#count,#suspense,#awardArt",
      )) {
        const rect = el.getBoundingClientRect();
        if (
          rect.width &&
          rect.height &&
          getComputedStyle(el).visibility === "visible"
        )
          trace.exposed.push(el.id);
      }
    }
    if (spinning !== 3) return;
    observer.disconnect();
    trace.elapsed = performance.now() - start;
    trace.picture = !!document.querySelector("#awardArt:not([hidden])");
    trace.overlays = document.querySelectorAll(
      "#awardArt>video,.light-guide",
    ).length;
  });
  observer.observe(document.querySelector("main")!, {
    subtree: true,
    attributes: true,
    childList: true,
  });
  return trace;
}

for (const [flag, tone, title] of [
  ["cz", "cyan", "セッション"],
  ["blue", "rainbow", "BLUE BONUS"],
] as const) {
  test(
    flag +
      "は次のレバーで逆回転と導光板を同期し、セッション柄揃いを2.5秒保ってから第1停止を受け付ける",
    async ({ page }, info) => {
      await page.goto("/");
      await setup(page, flag);
      await page.click("#menu");
      await page.check("#manualBet");
      await page.click("#ok");
      await page.click("#lowerPanel");
      await expect(page.locator("#lowerPanel")).toHaveAttribute(
        "data-action",
        "lever",
      );
      await expect(page.locator("#suspense")).toBeVisible();
      await page.reload();
      await expect(page.locator("#awardArt")).toBeHidden();
      const reveal = await page.evaluateHandle(observeReveal);
      await page.click("#lowerPanel");
      await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 6500 });
      const trace = await reveal.jsonValue();
      await reveal.dispose();
      expect(trace).toMatchObject({
        tone,
        glow: tone,
        exposed: [],
        spinningAtLanding: 0,
        picture: true,
        overlays: 0,
      });
      const expected = flag === "blue" ? bonusUnlock : flowerUnlock;
      expect(trace.elapsed).toBeGreaterThanOrEqual(expected - 100);
      expect(trace.elapsed).toBeLessThan(expected + 1000);
      await expect(page.locator("#awardArt b")).toHaveText(title);
      await expect(page.locator("#awardArt>img")).toBeVisible();
      await expect(page.locator(".light-guide")).toHaveCount(0);
      if (flag === "blue") await expect(page.locator("#attack")).toBeVisible();
      await page.screenshot({
        path: "test-results/" + info.project.name + "/win-" + flag + ".png",
      });
      await page.getByLabel("右リール停止").click();
      await expect(page.locator(".spinning")).toHaveCount(2);
      const award = page.locator("#awardArt");
      await expect(award).toBeVisible();
      await expect(page.locator("#attack")).toBeHidden();
      await expect(page.locator("#games")).toHaveText("1");
      await page.reload();
      await expect(award).toBeVisible();
      await expect(page.locator(".spinning")).toHaveCount(2);
    },
  );
}
test("第1停止前の再読込でも、成功画だけ復元し専用映像と導光板は再生しない", async ({
  page,
}) => {
  await page.goto("/");
  await setup(page, "cz");
  await forceNext(page, "miss");
  await acceptAward(page);
  const card = page.locator('#awardArt[data-kind="cz"]');
  const playing = card.locator("video.ready");
  await expect(playing).toHaveCount(1);
  await expect(playing).toHaveCSS("transition-property", "clip-path");
  await expect(playing).toHaveCSS("opacity", "1");
  await expect(card.locator("> img")).toHaveCSS("opacity", "1");
  const read = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("melslot.v1")!).s);
  const selected = await read();
  await page.reload();
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-restored", "");
  await page.waitForTimeout(1670);
  await expect(
    page.locator("#awardArt video,.light-guide,.frame[data-reveal]"),
  ).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await read()).toMatchObject({
    games: selected.games,
    coins: selected.coins,
    totalIn: selected.totalIn,
    spin: selected.spin,
  });
  await page.keyboard.press("3");
  await expect(card).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(2);
});

test("軽量・オフ・動き抑制では成功絵から動画を読まない", async ({ page }) => {
  const movies: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/assets/bonus.mp4")) movies.push(r.url());
  });
  await page.goto("/");
  for (const mode of ["major", "off", "reduce"]) {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    if (mode === "reduce") await page.emulateMedia({ reducedMotion: "reduce" });
    else {
      await page.click("#menu");
      await page.selectOption("#moviesMode", mode);
      await page.click("#ok");
    }
    await setup(page, "bonus");
    if (mode === "major") await acceptAward(page);
    else await page.click("#lowerPanel");
    const plate = page.locator("#awardArt[data-confirmed]");
    await expect(plate).toBeVisible();
    await expect(plate.locator("span")).toHaveText("ボーナス確定");
    await expect(plate.locator("span")).toHaveCSS("animation-name", "none");
    expect(
      await plate.evaluate((e) => e.getAnimations({ subtree: true }).length),
    ).toBe(0);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await page.waitForTimeout(1680);
    await expect(page.locator("#awardArt video")).toHaveCount(0);
    expect(movies).toEqual([]);
    await page.keyboard.press("2");
    await expect(page.locator(".spinning")).toHaveCount(2);
  }
});

test("16Gの次のレバーで練習曲を開始し、最初の映像フレームが届くまで静止画を保持", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/assets/drum.mp4", async (route) => {
    await pending;
    await route.continue();
  });
  // The explicit BET below must not be consumed as a replay lever.
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await forceDetails(page, "practice8", { game: "15", track: "drum" });
  await settle(page);
  await settle(page);
  const film = page.locator(".lcd > video");
  await expect(film).toBeHidden();
  await page.reload();
  await expect(page.locator("main")).toHaveAttribute("data-music", "chance");
  await page.click("#lowerPanel");
  await expect(page.locator("#count")).toHaveText("16 / 16 G");
  await expect(page.locator("#stage")).toHaveText("ギター練習");
  await expect(film).toBeHidden();
  for (const key of "123") await page.keyboard.press(key);
  await page.click("#menu");
  await page.check("#manualBet");
  await page.click("#ok");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "bet",
  );
  await page.click("#lowerPanel");
  await page.reload();
  await expect(page.locator("#count")).toHaveText("16 / 16 G");
  await expect(page.locator("#stage")).toHaveText("ギター練習");
  await expect(film).toBeHidden();
  await page.click("#lowerPanel");
  try {
    await expect(page.locator("#songSteps .active")).toHaveText("ビート");
    await expect(page.locator("#count")).toHaveText("残り 3 G");
    await expect(film).toHaveAttribute("data-waiting-frame", "");
    await expect(film).toHaveCSS("opacity", "0");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(page.locator(".stops button:enabled")).toHaveCount(3);
    await expect(page.locator("main")).toHaveAttribute(
      "data-music",
      "songDrum",
    );
  } finally {
    release();
  }
  await expect(film).toHaveCSS("opacity", "1");
  await expect(page.locator("#filmLine")).toContainText("刻むよっ");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(film).toBeHidden();
  for (const key of "23") await page.keyboard.press(key);
  await expect(film).toBeHidden();
  await page.click("#menu");
  await page.uncheck("#manualBet");
  await page.click("#ok");
  await page.click("#lowerPanel");
  await expect(film).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("上位CZだけは和楽器セッションの絵から専用映像へ。上位ライブ直行には別の成功札を使う", async ({
  page,
}, info) => {
  const films: string[] = [];
  page.on("request", (req) => {
    if (/\/(session|live|wagakki)\.mp4$/.test(req.url())) films.push(req.url());
  });
  await page.goto("/");
  await setup(page, "extra");
  await forceNext(page, "strong");
  await acceptAward(page);
  const award = page.locator("#awardArt");
  await expect(award.locator("b")).toHaveText("和楽器セッション");
  await expect(award.locator("img")).toHaveAttribute(
    "src",
    /wagakki-entry\.jpg$/,
  );
  await expect(award.locator("video")).toHaveCount(0);
  const video = award.locator("video.ready");
  await expect(video).toHaveAttribute("src", /wagakki[.]mp4$/);
  await expect(video).toHaveJSProperty("muted", true);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/wagakki-entry.png",
  });
  for (const key of "123") await page.keyboard.press(key);
  await expect(award).toBeVisible();
  await expect(award.locator("b")).toHaveText("和楽器セッション");
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(0);
  await page.reload();
  await expect(award).toBeVisible();
  await expect(award.locator("b")).toHaveText("和楽器セッション");
  await expect(award.locator("video")).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(0);
  await expect(award.locator("b")).toHaveText("ライブRUSH");
  await expect(award.locator("img")).toHaveAttribute(
    "src",
    /wagakki-win[.]jpg$/,
  );
  await expect(award.locator("span")).toContainText("和楽器セッション 成功");
  await page.waitForTimeout(1550);
  await expect(award.locator("video")).toHaveCount(0);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/wagakki-clear.png",
  });
  await page.keyboard.press("3");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(award).toBeVisible();
  await page.keyboard.press("2");
  await page.keyboard.press("1");
  await expect(award).toBeVisible();
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await expect(award).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(films.some((url) => /wagakki[.]mp4$/.test(url))).toBe(true);
  expect(films.filter((url) => !url.endsWith("/wagakki.mp4"))).toEqual([]);
});

test("虹色の確定画はPUSH・ナビ・3停止・BET・復元を経て次の有効レバーで消える", async ({
  page,
}, info) => {
  await page.goto("/");
  await setup(page, "blue");
  await forceNext(page, "bell");
  await acceptAward(page);
  const notice = page.locator("#awardArt[data-confirmed]");
  const text = notice.locator("span");
  await expect(text).toHaveText("ボーナス確定");
  await expect(notice.locator("b")).toHaveText("BLUE BONUS");
  await expect(notice.locator("> img")).toHaveAttribute(
    "src",
    /bonus-celebrate[.]jpg$/,
  );
  await expect(notice.locator("i img")).toHaveAttribute("src", /7-blue[.]png$/);
  const push = page.locator("#attack");
  const hit = page.locator('button[data-nav="1"]');
  await expect(push).toBeVisible();
  await expect(hit).toBeEnabled();
  // Include the first frame of the entrance, not just its resting position.
  const clearance = await text.evaluate((headline) => {
    const bar = document.querySelector("#attack")!;
    const band = headline.parentElement!;
    const distance = () =>
      bar.getBoundingClientRect().top - headline.getBoundingClientRect().bottom;
    let gap = distance();
    for (const motion of band.getAnimations()) {
      const original = motion.currentTime;
      motion.currentTime = 0;
      gap = Math.min(gap, distance());
      motion.currentTime = original;
    }
    return gap;
  });
  expect(clearance).toBeGreaterThanOrEqual(0);
  await push.click();
  await expect(page.locator("#chords .lit")).toHaveCount(1);
  await expect(notice).toBeVisible();
  for (const index of [1, 2, 3]) {
    await page.click('button[data-nav="' + index + '"]');
    await expect(page.locator(".spinning")).toHaveCount(3 - index);
    await expect(notice).toBeVisible();
    await expect(push).toBeHidden();
  }
  await expect(page.locator("#games")).toHaveText("2");
  await page.click("#menu");
  await page.check("#manualBet");
  await page.click("#ok");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "bet",
  );
  await page.click("#lowerPanel");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "lever",
  );
  await expect(notice).toBeVisible();
  await page.reload();
  await expect(notice).toBeVisible();
  await expect(text).toHaveText("ボーナス確定");
  await expect(notice.locator("video")).toHaveCount(0);
  await expect(notice).toHaveCSS("animation-name", "none");
  await expect(notice.locator("> img")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("hold-confirmed.png") });
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#awardArt")).toBeHidden();
});

test("遅れた確定絵は白金の光の境で不透明に交代し、210ms後に前の顔を残さない", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 430, height: 932 });
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/");
  await page.addStyleTag({
    content: `#awardArt *, #awardArt::before {
      animation-play-state: paused !important;
    }`,
  });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/bonus-celebrate.jpg", async (route) => {
    await gate;
    await route.continue();
  });
  const card = page.locator("#awardArt[data-confirmed]");
  const still = card.locator("> img");
  try {
    await setup(page, "bonus");
    await forceNext(page, "bell");
    await acceptAward(page, "paused");
    await expect(card).toBeVisible();
    await expect(card).toHaveCSS("opacity", "1");
    await expect(card).toHaveCSS("background-image", /url\(/);
    await expect(still).toHaveCount(0);
    await expect(page.locator("#bonusOrder")).toBeVisible();
    await expect(page.locator("#bonusResult")).toBeHidden();
  } finally {
    release();
  }
  await expect(still).toHaveAttribute("src", /bonus-celebrate[.]jpg$/);
  const samples = await still.evaluate((photo) => {
    const root = photo.parentElement!;
    const tracks = root.getAnimations({ subtree: true });
    const nav = document.getElementById("bonusOrder")!;
    return [0, 65, 108, 185, 210].map((ms) => {
      for (const track of tracks) track.currentTime = ms;
      const image = getComputedStyle(photo);
      const stop = nav.getBoundingClientRect();
      return {
        solid: image.opacity === "1" && getComputedStyle(root).opacity === "1",
        clip: image.clipPath,
        rim: getComputedStyle(root, "::before").backgroundPosition,
        shadow: image.boxShadow,
        nav: [stop.top, stop.left],
        label: root.querySelector("b")!.getBoundingClientRect().top,
      };
    });
  });
  for (const frame of samples) {
    expect(frame.solid).toBe(true);
    expect(frame.nav).toEqual(samples[0].nav);
    expect(frame.label).toBeCloseTo(samples[0].label);
    expect(frame.shadow).not.toBe("none");
  }
  expect(samples[0].clip).toContain("polygon");
  expect(samples[2].clip).not.toBe(samples[0].clip);
  expect(samples[2].rim).not.toBe(samples[0].rim);
  expect(samples[4].clip).toBe("none");
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("opaque-210.png") });
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
  await page.reload();
  await expect(card).toHaveAttribute("data-restored", "");
  await expect(still).toHaveCSS("animation-name", "none");
  await expect(still).toHaveCSS("opacity", "1");
  await expect(still).toHaveCSS("clip-path", "none");
});
