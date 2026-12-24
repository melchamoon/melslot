import type { Page } from "@playwright/test";
import {
  choose,
  forceDetails,
  forceNext,
  openDebug,
  toggleAuto,
} from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { bonusUnlock, flowerUnlock } from "./reveal-times.ts";
import {
  acceptAward,
  pauseAwardClock,
  spinAfterReveal,
} from "./award-controls.ts";

declare global {
  interface Window {
    awardPreloads: HTMLImageElement[];
  }
}

function trackAwardPreloads() {
  window.awardPreloads = [];
  window.Image = new Proxy(window.Image, {
    construct(target, args, newTarget) {
      const image: unknown = Reflect.construct(target, args, newTarget);
      if (!(image instanceof HTMLImageElement)) throw Error("Expected image");
      window.awardPreloads.push(image);
      return image;
    },
  });
}

function observeAwardVideo() {
  new MutationObserver((records) => {
    for (const { target, addedNodes } of records) {
      const insideAward =
        target instanceof Element && target.closest("#awardArt");
      for (const node of addedNodes) {
        if (!(node instanceof Element)) continue;
        if (
          (insideAward &&
            (node.matches("video") || node.querySelector("video"))) ||
          node.querySelector("#awardArt video")
        ) {
          document.documentElement.setAttribute("data-award-video-added", "");
        }
      }
    }
  }).observe(document, { childList: true, subtree: true });
}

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
function observeReveal(prepared: HTMLImageElement | undefined) {
  const frame = document.querySelector<HTMLElement>(".frame")!;
  const trace = {
    tone: "",
    glow: "",
    exposed: [] as string[],
    spinningAtLanding: -1,
    elapsed: 0,
    picture: false,
    overlays: -1,
    primed: false,
    kept: false,
    sweeping: true,
  };
  let primedImage: Element | null = null;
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
    // Once the plate is gone the card owns the screen without its text.
    const card = document.getElementById("awardArt")!;
    if (!guide && !trace.primed && card.hasAttribute("data-primed")) {
      primedImage = card.querySelector(":scope > img");
      trace.primed =
        primedImage === prepared &&
        getComputedStyle(card).visibility === "visible" &&
        !card.querySelector(".title-card");
    }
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
    const image = card.querySelector(":scope > img");
    trace.kept = !!image && image === primedImage;
    trace.sweeping = !!image
      ?.getAnimations()
      .some((a) => a.playState === "running");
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

for (const [flag, tone, title, still] of [
  ["cz", "cyan", "セッションチャレンジ", "cz-entry"],
  // The plate still hands over to the usual picture.
  ["high", "cyan", "超セッションチャレンジ", "cz-entry"],
  ["judge", "rainbow", "ボーナス確定", "bonus-celebrate"],
] as const) {
  test(
    flag +
      "は次のレバーで逆回転と導光板を同期し、セッション柄揃いを2.5秒保ってから第1停止を受け付ける",
    async ({ page }, info) => {
      await page.addInitScript(trackAwardPreloads);
      await page.goto("/");
      await setup(page, flag);
      await page.click("#menu");
      await page.click("#ok");
      await page.keyboard.press("b");
      await expect(page.locator("#lowerPanel")).toHaveAttribute(
        "data-action",
        "start",
      );
      await expect(page.locator("#suspense")).toBeVisible();
      await page.reload();
      await expect(page.locator("#awardArt")).toBeHidden();
      // Wait for the actual hidden preload and confirm it survives the lever.
      const prepared = await page.waitForFunction(
        (name) =>
          window.awardPreloads.find(
            (image) =>
              image.getAttribute("src") === "./assets/" + name + ".jpg" &&
              image.complete &&
              image.naturalWidth > 0,
          ),
        still,
      );
      const reveal = await page.evaluateHandle(observeReveal, prepared);
      await page.click("#lowerPanel");
      await expect(page.locator(".spinning")).toHaveCount(3, { timeout: 6500 });
      const trace = await reveal.jsonValue();
      await reveal.dispose();
      await prepared.dispose();
      expect(trace).toMatchObject({
        tone,
        glow: tone,
        exposed: [],
        spinningAtLanding: 0,
        picture: true,
        overlays: 0,
        primed: true,
        kept: true,
        sweeping: false,
      });
      const expected = flag === "judge" ? bonusUnlock : flowerUnlock;
      expect(trace.elapsed).toBeGreaterThanOrEqual(expected - 100);
      expect(trace.elapsed).toBeLessThan(expected + 1000);
      const words = page.locator("#awardArt .title-card");
      await expect(words.locator("strong")).toHaveText(title);
      if (flag !== "judge")
        await expect(words).toHaveText(title + " セッション成功でボーナス！？");
      await expect(page.locator("#awardArt>img")).toHaveCount(1);
      await expect(page.locator("#awardArt>img")).toBeVisible();
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await page.screenshot({
        path: "test-results/" + info.project.name + "/win-" + flag + ".png",
      });
      await page.getByLabel("右リール停止").click();
      await expect(page.locator(".spinning")).toHaveCount(2);
      const award = page.locator("#awardArt");
      await expect(page.locator("#games")).toHaveText("1");
      await page.reload();
      await expect(page.locator(".spinning")).toHaveCount(2);
      await expect(award).toBeVisible();
    },
  );
}
for (const [kind, label, image] of [
  ["cz", "セッションチャレンジ", /cz-entry[.]jpg$/],
  ["high", "超セッションチャレンジ", /high-entry[.]jpg$/],
] as const) {
  test(
    label + "の楽曲成功は突入画と題字を次のレバーまで保つ",
    async ({ page }) => {
      await pauseAwardClock(page);
      await page.addInitScript(observeAwardVideo);
      await page.addInitScript(trackAwardPreloads);
      await page.addInitScript(() => {
        Math.random = () => 0.98;
      });
      await page.goto("/");
      await forceDetails(page, "fail8", {
        songGame: "3",
        game: "8",
        route: "short",
        track: "drum",
        prize: kind,
      });
      await settle(page);
      await settle(page);
      await expect(page.locator("#suspense")).toBeVisible();
      await forceNext(page, "miss");
      await expect
        .poll(() =>
          page.evaluate(
            (count) =>
              window.awardPreloads.filter(
                (photo) =>
                  /(?:cz-entry|high-entry)[.]jpg$/.test(photo.src) &&
                  photo.complete &&
                  photo.naturalWidth,
              ).length === count,
            kind === "high" ? 2 : 1,
          ),
        )
        .toBe(true);
      await page.click("#lowerPanel");
      await page.clock.runFor(3100);
      const card = page.locator('#awardArt[data-kind="' + kind + '"]');
      const photo = card.locator("> img");
      const title = card.locator(".title-card");
      const words = label + " セッション成功でボーナス！？";
      await expect(card).toHaveAttribute("data-primed", "");
      await expect(title).toHaveCount(0);
      // Both sessions hand over the same picture.
      await expect(photo).toHaveAttribute("src", /cz-entry[.]jpg$/);
      const handed = await photo.elementHandle();
      await page.clock.runFor(flowerUnlock - 3100);
      await expect(card).not.toHaveAttribute("data-primed", "");
      await expect(title.locator("strong")).toHaveText(label);
      await expect(title).toHaveText(words);
      await expect(photo).toHaveCount(1);
      await expect(photo).toHaveAttribute("src", image);
      await expect(photo).toHaveCSS("opacity", "1");
      await expect(photo).toHaveCSS("animation-name", "none");
      expect(
        await handed.evaluate(
          (el) => el === document.querySelector("#awardArt > img"),
        ),
      ).toBe(kind === "cz");
      await handed.dispose();
      const place = () =>
        title.locator("strong").evaluate((el) => {
          const { x, y, width } = el.getBoundingClientRect();
          return [x, y, width].map(Math.round);
        });
      const landed = await place();
      const holds = async () => {
        await expect(title).toHaveText(words);
        await expect(title.locator("strong")).toHaveCSS("opacity", "1");
        expect(await place()).toEqual(landed);
        await expect(photo).toHaveAttribute("src", image);
      };
      await page.clock.runFor(9000);
      await holds();
      await expect(page.locator(".spinning")).toHaveCount(3);
      await expect(page.locator("html[data-award-video-added]")).toHaveCount(0);
      const read = () =>
        page.evaluate(
          () => JSON.parse(window.testSave.getItem("melslot.v3") ?? "").s,
        );
      const selected = await read();
      await page.reload();
      await expect(card).toBeVisible();
      await expect(card).toHaveAttribute("data-restored", "");
      await holds();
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
      await openDebug(page, "run");
      await choose(page, "autoSpeed", 1);
      await toggleAuto(page);
      await expect(page.locator("main")).toHaveAttribute("data-calm", "");
      await holds();
      await toggleAuto(page);
      await expect(page.locator("main")).not.toHaveAttribute("data-calm", "");
      await holds();
      for (const key of "321") await page.keyboard.press(key);
      await expect(page.locator(".spinning")).toHaveCount(0);
      await page.keyboard.press("b");
      await holds();
      await page.reload();
      await expect(card).toBeVisible();
      await expect(page.locator(".performance")).toHaveCount(0);
      await forceNext(page, "cz");
      await page.click("#lowerPanel");
      await expect(page.locator("#awardArt")).toBeHidden();
      await expect(title).toHaveCount(0);
      for (const key of "123") await page.keyboard.press(key);
      await forceNext(page, "miss");
      await acceptAward(page, "paused");
      await expect(page.locator("#awardArt .title-card")).toHaveText(
        "セッションチャレンジ セッション成功でボーナス！？",
      );
    },
  );
}

test("16Gの次のレバーで課題曲を開始し、イラストの読込中も曲名と操作を保つ", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((done) => {
    release = done;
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
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("main")).toHaveAttribute("data-music", "chance");
  await page.click("#lowerPanel");
  await expect(page.locator("#count")).toHaveText("16 / 16 G");
  await expect(page.locator("#stage")).toHaveText("ギター練習");
  await expect(film).toBeHidden();
  for (const key of "123") await page.keyboard.press(key);
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
  );
  await page.keyboard.press("b");
  await page.route("**/assets/challenge-drum.jpg", async (route) => {
    await pending;
    await route.continue();
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#count")).toHaveText("16 / 16 G");
  await expect(page.locator("#stage")).toHaveText("ギター練習");
  await expect(film).toBeHidden();
  await page.click("#lowerPanel");
  try {
    await expect(page.locator("#songSteps .active")).toHaveText("ビート");
    await expect(page.locator("#count")).toHaveText("残り 3 G");
    await expect(film).toBeHidden();
    await expect(page.locator(".challenge-intro b")).toHaveText("星屑スネア");
    await expect(page.locator(".challenge-stage")).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(page.locator(".stops button:enabled")).toHaveCount(3);
    await expect(page.locator("main")).toHaveAttribute(
      "data-music",
      "songDrum",
    );
  } finally {
    release();
  }
  await expect(page.locator(".challenge-stage")).toHaveAttribute(
    "data-cut",
    "drum",
  );
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(2);
  await expect(page.locator(".challenge-intro")).toHaveCount(0);
  await expect(film).toBeHidden();
  for (const key of "23") await page.keyboard.press(key);
  await expect(film).toBeHidden();
  await page.click("#menu");
  await page.click("#ok");
  await page.click("#lowerPanel");
  await expect(film).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("和楽器の突入は一枚絵と二段の見出しを保持する", async ({ page }) => {
  await page.goto("/");
  await setup(page, "extra");
  await acceptAward(page);
  const card = page.locator("#awardArt");
  await expect(card.locator("strong")).toHaveText("和楽器セッション");
  await expect(card.locator("img")).toHaveAttribute("src", /wa-entry[.]jpg$/);
  await expect(card.locator("video")).toHaveCount(0);
  await page.keyboard.press("1");
  await page.reload();
  await expect(card).toHaveAttribute("data-restored");
  await expect(card.locator(".award-caption")).toHaveText(
    "セッション成功で上位ライブRUSH！？",
  );
});
test("虹色の確定画は3停止・MAX BET・復元を経て、LIVE JUDGEを開くレバーで消える", async ({
  page,
}, info) => {
  // The explicit BET below must not be consumed as a replay lever.
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await setup(page, "judge");
  await acceptAward(page);
  const notice = page.locator("#awardArt[data-confirmed]");
  const text = notice.locator("strong");
  await expect(text).toHaveText("ボーナス確定");
  await expect(notice.locator("> .notice-trim")).toBeVisible();
  await expect(notice.locator("> img")).toHaveAttribute(
    "src",
    /bonus-celebrate[.]jpg$/,
  );
  for (const index of [1, 2, 3]) {
    await page.keyboard.press(String(index));
    await expect(page.locator(".spinning")).toHaveCount(3 - index);
    await expect(notice).toBeVisible();
  }
  await expect(page.locator("#games")).toHaveText("2");
  await page.click("#menu");
  await page.click("#ok");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "open",
  );
  // The next lever opens LIVE JUDGE, which takes no medals.
  await page.keyboard.press("b");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "open",
  );
  await expect(notice).toBeVisible();
  await page.reload();
  await expect(notice).toBeVisible();
  await expect(text).toHaveText("ボーナス確定");
  await expect(notice.locator("> .notice-trim")).toBeVisible();
  await expect(notice.locator("video")).toHaveCount(0);
  await expect(notice).toHaveCSS("animation-name", "none");
  await expect(notice.locator("> img")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("hold-confirmed.png") });
  await page.click("#lowerPanel");
  await expect(page.locator("#judgeView")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(0);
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
    await setup(page, "judge");
    await acceptAward(page, "paused");
    await expect(card).toBeVisible();
    await expect(card).toHaveCSS("opacity", "1");
    await expect(card).toHaveCSS("background-image", /url\(/);
    await expect(still).toHaveCount(0);
    await expect(page.locator("#bonusResult")).toBeHidden();
  } finally {
    release();
  }
  await expect(still).toHaveAttribute("src", /bonus-celebrate[.]jpg$/);
  const samples = await still.evaluate((photo) => {
    const root = photo.parentElement!;
    const tracks = root.getAnimations({ subtree: true });
    return [0, 65, 108, 185, 210].map((ms) => {
      for (const track of tracks) track.currentTime = ms;
      const image = getComputedStyle(photo);
      return {
        solid: image.opacity === "1" && getComputedStyle(root).opacity === "1",
        clip: image.clipPath,
        rim: getComputedStyle(root, "::before").backgroundPosition,
        label: root.querySelector("strong")!.getBoundingClientRect().top,
      };
    });
  });
  for (const frame of samples) {
    expect(frame.solid).toBe(true);
    expect(frame.label).toBeCloseTo(samples[0].label);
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

test("DUAL DRIVEの確定画面はナビを出さず、絵と見出しの位置を保つ", async ({
  page,
}) => {
  await page.goto("/");
  await forceNext(page, "legend");
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await forceNext(page, "bell");
  const trace = await page.evaluateHandle(() => {
    const seen = { image: [] as number[], order: false };
    let start = 0;
    document.getElementById("lowerPanel")!.addEventListener(
      "click",
      () => {
        start = performance.now();
      },
      { capture: true, once: true },
    );
    const card = document.getElementById("awardArt")!;
    const tick = () => {
      const image = card.querySelector(":scope > img");
      const visible = getComputedStyle(card).visibility === "visible";
      if (start && image && visible && !card.hidden) {
        const y = Math.round(image.getBoundingClientRect().y * 10) / 10;
        if (!seen.image.includes(y)) seen.image.push(y);
        seen.order ||= !document.getElementById("bonusOrder")!.hidden;
      }
      if (performance.now() - start < 9000 || !start)
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return seen;
  });
  await page.click("#lowerPanel");
  await spinAfterReveal(page);
  await expect(page.locator(".stops button:enabled")).toHaveCount(3);
  await expect(page.locator("#bonusOrder")).toBeHidden();
  const title = page.locator("#awardArt strong");
  const place = () =>
    title.evaluate(
      (words) =>
        Math.round(words.getBoundingClientRect().bottom) +
        "/" +
        getComputedStyle(words).fontSize,
    );
  const landed = await place();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#orderTrails")).toBeEmpty();
  await page.waitForTimeout(400);
  expect(await place()).toBe(landed);
  const seen = await trace.jsonValue();
  await trace.dispose();
  expect(seen.order).toBe(false);
  expect(seen.image).toHaveLength(1);
  await expect(page.locator("#awardArt > img")).toHaveCSS("translate", "none");
});
