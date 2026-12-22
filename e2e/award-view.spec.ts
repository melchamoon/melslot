import type { Page } from "@playwright/test";
import { forceNext, forceDetails, openDebug, toggleAuto } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { bonusUnlock, flowerUnlock, freezeHold } from "./reveal-times.ts";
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
    primedDust: -1,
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
      trace.primedDust = card.querySelectorAll(".entry-dust i").length;
      trace.primed =
        primedImage === prepared &&
        getComputedStyle(card).visibility === "visible" &&
        getComputedStyle(card.querySelector(":scope > div")!).display ===
          "none";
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

for (const [flag, tone, label, title, still] of [
  ["cz", "cyan", "#awardArt b", "セッション", "session-entry"],
  ["high", "cyan", "#awardArt b", "超セッション", "high-session"],
  ["judge", "rainbow", "#awardArt > div", "ボーナス確定", "bonus-celebrate"],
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
        primedDust: 0,
        kept: true,
        sweeping: false,
      });
      const expected = flag === "judge" ? bonusUnlock : flowerUnlock;
      expect(trace.elapsed).toBeGreaterThanOrEqual(expected - 100);
      expect(trace.elapsed).toBeLessThan(expected + 1000);
      await expect(page.locator(label)).toHaveText(title);
      if (flag === "cz" || flag === "high") {
        await expect(page.locator("#awardArt > div")).toHaveText(
          title + " 突入！",
        );
        await expect(page.locator("#awardArt .entry-dust i")).toHaveCount(13);
        await expect(page.locator("#awardArt .award-lights")).toHaveCount(0);
      }
      await expect(page.locator("#awardArt>img")).toBeVisible();
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await page.screenshot({
        path: "test-results/" + info.project.name + "/win-" + flag + ".png",
      });
      await page.getByLabel("右リール停止").click();
      await expect(page.locator(".spinning")).toHaveCount(2);
      const award = page.locator("#awardArt");
      await expect(award).toBeVisible();
      await expect(page.locator("#games")).toHaveText("1");
      await page.reload();
      await expect(award).toBeVisible();
      await expect(page.locator(".spinning")).toHaveCount(2);
      if (flag === "cz" || flag === "high") {
        await expect(award.locator(".entry-dust i")).toHaveCount(13);
        await expect(award.locator("> div")).toHaveText(title + " 突入！");
      }
    },
  );
}
for (const [kind, label, image] of [
  ["cz", "セッション", /session-entry[.]jpg$/],
  ["high", "超セッション", /high-session[.]jpg$/],
] as const) {
  test(
    label + "の楽曲成功は文字を固定し、停止・BET・再読込でも13粒が漂い続ける",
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
          page.evaluate(() =>
            window.awardPreloads.some(
              (photo) =>
                /(?:session-entry|high-session)[.]jpg$/.test(photo.src) &&
                photo.complete &&
                photo.naturalWidth,
            ),
          ),
        )
        .toBe(true);
      await page.click("#lowerPanel");
      await page.clock.runFor(3100);
      const card = page.locator('#awardArt[data-kind="' + kind + '"]');
      const band = card.locator(":scope > div");
      const title = band.locator("b");
      const dust = card.locator(".entry-dust > i");
      await expect(card).toHaveAttribute("data-primed", "");
      await expect(band).toBeHidden();
      await expect(dust).toHaveCount(0);
      const handed = await card.locator("> img").elementHandle();
      await page.clock.runFor(flowerUnlock - 3100);
      await expect(card).not.toHaveAttribute("data-primed", "");
      await expect(title).toHaveText(label);
      await expect(band).toHaveText(label + " 突入！");
      await expect(card.locator("> img")).toHaveAttribute("src", image);
      expect(
        await handed.evaluate(
          (el) => el === document.querySelector("#awardArt > img"),
        ),
      ).toBe(true);
      await handed.dispose();
      await expect(card.locator(".award-lights")).toHaveCount(0);
      await expect(dust).toHaveCount(13);
      await expect(band).toHaveCSS("opacity", "0");
      await expect(band).toHaveCSS("animation-name", "none");
      await expect(card.locator("> img")).toHaveCSS("animation-name", "none");
      const frame = () =>
        card.evaluate((el) => ({
          opacity: Number(
            getComputedStyle(el.querySelector(":scope > div")!).opacity,
          ),
          scale: Number(
            getComputedStyle(el.querySelector(":scope > div")!).scale,
          ),
          dust: [...el.querySelectorAll<HTMLElement>(".entry-dust i")].map(
            (dot) => {
              const bounds = dot.parentElement!.getBoundingClientRect();
              const rect = dot.getBoundingClientRect();
              return {
                opacity: Number(getComputedStyle(dot).opacity),
                translate: dot.style.translate,
                top: ((rect.top - bounds.top) / bounds.height) * 100,
              };
            },
          ),
        }));
      await page.clock.runFor(30);
      expect((await frame()).opacity).toBe(0);
      // A player can stop immediately after the reverse-spin unlock.
      await page.keyboard.press("3");
      await expect(page.locator(".spinning")).toHaveCount(2);
      await page.clock.runFor(330);
      const landed = await frame();
      expect(landed.opacity).toBe(1);
      expect(landed.scale).toBe(1);
      expect(landed.dust[12].opacity).toBe(0);
      await page.clock.runFor(624);
      const visible = await frame();
      const expectConstantSpeed = (
        next: typeof visible,
        before: typeof visible,
        duration: number,
      ) => {
        for (const [i, dot] of next.dust.entries()) {
          // The rendered height changes linearly, including the wrap from
          // above the LCD to below it. A reset on screen fails this check.
          const previous = before.dust[i].top;
          expect(dot.top).toBeGreaterThanOrEqual(-10.05);
          expect(dot.top).toBeLessThanOrEqual(110.05);
          expect((previous - dot.top + 120) % 120).toBeCloseTo(
            0.018 * duration,
            1,
          );
        }
      };
      expectConstantSpeed(visible, landed, 624);
      const expectDrifting = (next: typeof visible, before: typeof visible) => {
        expect(next.opacity).toBe(1);
        expect(next.scale).toBe(1);
        expect(next.dust).toHaveLength(13);
        expect(next.dust.map((dot) => dot.opacity)).not.toEqual(
          before.dust.map((dot) => dot.opacity),
        );
        for (const [i, dot] of next.dust.entries()) {
          expect(dot.opacity).toBeGreaterThanOrEqual(0.43);
          expect(dot.opacity).toBeLessThanOrEqual(0.93);
          const [x] = dot.translate.split(" ").map(parseFloat);
          expect(Math.abs(x)).toBeLessThanOrEqual(1.5);
          expect(dot.translate).not.toBe(before.dust[i].translate);
        }
      };
      await page.clock.runFor(48);
      const nextFrame = await frame();
      expectDrifting(nextFrame, visible);
      expectConstantSpeed(nextFrame, visible, 48);
      // Sample a full rise and wrap, plus the frame-to-frame speed at each point.
      let previous = nextFrame;
      const wrapped = new Set<number>();
      for (let i = 0; i < 9; i++) {
        await page.clock.runFor(800);
        const next = await frame();
        expectDrifting(next, previous);
        expectConstantSpeed(next, previous, 800);
        for (const [index, dot] of next.dust.entries()) {
          if (dot.top > previous.dust[index].top) wrapped.add(index);
        }
        await page.clock.runFor(16);
        previous = await frame();
        expectConstantSpeed(previous, next, 16);
        for (const [index, dot] of previous.dust.entries()) {
          if (dot.top > next.dust[index].top) wrapped.add(index);
        }
      }
      expect(wrapped.size).toBe(13);
      await expect(page.locator("html[data-award-video-added]")).toHaveCount(0);
      const read = () =>
        page.evaluate(
          () => JSON.parse(window.testSave.getItem("melslot.v3")!).s,
        );
      const selected = await read();
      await page.reload();
      await expect(card).toBeVisible();
      await expect(card).toHaveAttribute("data-restored", "");
      const restored = await frame();
      await page.clock.runFor(96);
      const resumed = await frame();
      expectDrifting(resumed, restored);
      await expect(
        page.locator("#awardArt video,.light-guide,.frame[data-reveal]"),
      ).toHaveCount(0);
      await expect(page.locator(".spinning")).toHaveCount(2);
      expect(await read()).toMatchObject({
        games: selected.games,
        coins: selected.coins,
        totalIn: selected.totalIn,
        spin: selected.spin,
      });
      await openDebug(page, "run");
      await page.selectOption("#autoSpeed", "1");
      await toggleAuto(page);
      await expect(page.locator("main")).toHaveAttribute("data-calm", "");
      await page.clock.runFor(96);
      const auto = await frame();
      expectConstantSpeed(auto, resumed, 96);
      await toggleAuto(page);
      await expect(page.locator("main")).not.toHaveAttribute("data-calm", "");
      await page.clock.runFor(96);
      expectConstantSpeed(await frame(), auto, 96);
      for (const key of "21") await page.keyboard.press(key);
      await expect(page.locator(".spinning")).toHaveCount(0);
      await page.keyboard.press("b");
      await page.click("#menu");
      await page.click("#ok");
      const stopped = await frame();
      await page.clock.runFor(100);
      expectDrifting(await frame(), stopped);
      await page.reload();
      await expect(card).toBeVisible();
      const reloaded = await frame();
      await page.clock.runFor(100);
      expectDrifting(await frame(), reloaded);
      await forceNext(page, "cz");
      await page.click("#lowerPanel");
      await expect(page.locator("#awardArt")).toBeHidden();
      await expect(page.locator("#awardArt .entry-dust")).toHaveCount(0);
      for (const key of "123") await page.keyboard.press(key);
      await forceNext(page, "miss");
      await acceptAward(page, "paused");
      await expect(page.locator("#awardArt > div")).toHaveText(
        "セッション 突入！",
      );
      await expect(page.locator("#awardArt .entry-dust i")).toHaveCount(13);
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
    await expect(page.locator(".challenge-title b")).toHaveText("星屑スネア");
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
  const line = award.locator("> div");
  const glow = award.locator("> .wagakki-glow > i");
  await expect(line.locator("> *")).toHaveText(["和楽器セッション", "突入！"]);
  await expect(line.locator("> span")).toBeVisible();
  await expect(glow).toHaveCount(26);
  await expect(award.locator(".award-lights")).toHaveCount(0);
  const video = award.locator("video.ready");
  await expect(video).toHaveAttribute("src", /wagakki[.]mp4$/);
  await expect(video).toHaveJSProperty("muted", true);
  // Only the name stays, small at the lower right, while the film plays.
  await expect(line.locator("> span")).toBeHidden();
  await expect
    .poll(() =>
      line.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a),
    )
    .toBeCloseTo(0.46, 2);
  expect(
    await line
      .locator("> b")
      .evaluate((e) => getComputedStyle(e, "::after").display),
  ).toBe("none");
  await page.screenshot({
    path: "test-results/" + info.project.name + "/wagakki-entry.png",
  });
  // The end of the film returns to the still line without replaying it.
  await video.evaluate((e) => e.dispatchEvent(new Event("ended")));
  await expect(award.locator("video")).toHaveCount(0);
  await expect(line.locator("> span")).toBeVisible();
  await expect
    .poll(() =>
      line.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a),
    )
    .not.toBeCloseTo(0.46, 2);
  expect(
    await line.evaluate(
      (e) =>
        e
          .getAnimations()
          .filter(
            (a) =>
              a instanceof CSSAnimation && a.animationName === "wagakki-line",
          )
          .filter((a) => a.playState === "running").length,
    ),
  ).toBe(0);
  for (const key of "123") await page.keyboard.press(key);
  await expect(award).toBeVisible();
  await expect(award.locator("b")).toHaveText("和楽器セッション");
  await expect(glow).toHaveCount(26);
  // The menu pauses the drifting lights along with the rest of the cabinet.
  await page.click("#menu");
  await expect(page.locator("#panel")).toHaveAttribute("open", "");
  expect(
    await glow.first().evaluate((e) => getComputedStyle(e).animationPlayState),
  ).toBe("paused");
  await page.click("#ok");
  await expect(page.locator("#panel")).not.toHaveAttribute("open");
  expect(
    await glow.first().evaluate((e) => getComputedStyle(e).animationPlayState),
  ).toBe("running");
  await expect(page.locator("#suspense")).toBeHidden();
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(0);
  await page.reload();
  await expect(award).toBeVisible();
  await expect(award.locator("b")).toHaveText("和楽器セッション");
  await expect(award.locator("video")).toHaveCount(0);
  await page.click("#lowerPanel");
  // Both locks play before the rainbow reverse spin and the success card.
  await expect(page.locator('.frame[data-reveal="freeze"]')).toHaveCount(1);
  await expect(page.locator(".frame[data-jackpot]")).toHaveCount(1, {
    timeout: freezeHold + 2000,
  });
  await expect(page.locator(".light-guide,.frame[data-reveal]")).toHaveCount(
    0,
    { timeout: 12000 },
  );
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(award.locator("b")).toHaveText("成功！");
  await expect(award.locator("img")).toHaveAttribute(
    "src",
    /wagakki-win[.]jpg$/,
  );
  await expect(award.locator("span")).toHaveText("和楽器セッション");
  await expect(line.locator("> *")).toHaveText(["和楽器セッション", "成功！"]);
  await expect(line.locator("> span")).toHaveAttribute("data-role", "name");
  await expect(line.locator("> b")).toHaveAttribute("data-role", "result");
  await expect(glow).toHaveCount(26);
  await expect(award).not.toHaveAttribute("data-confirmed");
  await expect(award.locator(".award-lights")).toHaveCount(0);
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
  await expect(award.locator("[data-role], [data-text]")).toHaveCount(0);
  await expect(award.locator(".wagakki-glow")).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(films.some((url) => /wagakki[.]mp4$/.test(url))).toBe(true);
  expect(films.filter((url) => !url.endsWith("/wagakki.mp4"))).toEqual([]);
});

test("虹色の確定画は3停止・BET・復元を経て次の有効レバーで消える", async ({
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
  const text = notice.locator("span");
  await expect(text).toHaveText("ボーナス確定");
  await expect(notice.locator("> .notice-trim")).toBeVisible();
  expect(
    await notice
      .locator("> div")
      .evaluate((el) => getComputedStyle(el, "::before").content),
  ).toBe("none");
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
    "start",
  );
  await page.keyboard.press("b");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "start",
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
        label: root.querySelector("b")!.getBoundingClientRect().top,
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
  const title = page.locator("#awardArt span");
  const place = () =>
    title.evaluate(
      (span) =>
        Math.round(span.getBoundingClientRect().bottom) +
        "/" +
        getComputedStyle(span).fontSize,
    );
  // Measure the headline after it has finished animating in.
  await expect(title).toHaveCSS("scale", "1");
  await page.waitForTimeout(300);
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
