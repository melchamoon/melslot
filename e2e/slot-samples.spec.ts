import { observeTakes, playLog, readyTakes } from "./takes.ts";
import {
  flowerLanding,
  bonusLanding,
  lightSpan,
  releaseSpan,
  plateEnd,
  flowerUnlock,
} from "./reveal-times.ts";
import { finishReveal } from "./award-controls.ts";
import type { Page } from "@playwright/test";
import { forceDetails, forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

type Cue = "power" | "reveal" | "freeze" | "jackpot";
declare global {
  interface Window {
    slotSamples: () => {
      played: Cue[];
      muted: boolean;
      active: Cue[];
      revealStops: number[];
    };
  }
}

// Inspect the actual decoded samples. The fixture still routes the last
// gain to zero, including on reload. Skip music loops and 1 s hiss buffers.
function observeSamples() {
  Math.random = () => 0.98;
  const playing = new Map<AudioBufferSourceNode, Cue>();
  const played: Cue[] = [];
  const revealStops: number[] = [];
  let muted = true;
  const source = AudioBufferSourceNode.prototype;
  source.start = new Proxy(Reflect.get(source, "start"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      const key = window.takes.name(node.buffer);
      const cue =
        key === "power" ||
        key === "reveal" ||
        key === "freeze" ||
        key === "jackpot"
          ? key
          : null;
      if (cue && !node.loop) {
        const output = node.context.destination;
        muted &&= output instanceof GainNode && output.gain.value === 0;
        played.push(cue);
        playing.set(node, cue);
        node.addEventListener("ended", () => playing.delete(node));
      }
      return Reflect.apply(fn, node, args);
    },
  });
  // A check for silence alone would pass after the 4.7 s clip ends naturally.
  source.stop = new Proxy(Reflect.get(source, "stop"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      if (playing.get(node) === "reveal") {
        const now = node.context.currentTime;
        revealStops.push((args[0] ?? now) - now);
      }
      return Reflect.apply(fn, node, args);
    },
  });
  window.slotSamples = () => ({
    played,
    muted,
    active: [...playing.values()],
    revealStops,
  });
}

const read = (page: Page) => page.evaluate(() => window.slotSamples());
const history = (page: Page) =>
  expect.poll(async () => (await read(page)).played);
async function stopped(page: Page, played: Cue[]) {
  await expect
    .poll(() => read(page))
    .toMatchObject({ played, active: [], muted: true });
  if (played.includes("reveal")) {
    const { revealStops } = await read(page);
    expect(revealStops).toHaveLength(1);
    expect(revealStops[0]).toBeLessThan(0.05);
  }
}
async function press(page: Page, keys: string) {
  for (const key of keys) await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await observeTakes(page);
  await page.addInitScript(observeSamples);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const epoch = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch + 60_000);
  await page.goto("/");
  await readyTakes(page);
});

test("FREEZEで1度鳴り、第3停止では保留し次のレバー後の導光板に引き継ぐ", async ({
  page,
}) => {
  await forceDetails(page, "cz", { result: "now", lock: "3" });
  await page.click("#lowerPanel");
  await press(page, "1");
  await expect(page.locator("#lock")).toContainText("LOCK 2");
  await stopped(page, []);
  await press(page, "2");
  await expect(page.locator("#lock")).toContainText("FREEZE!!");
  await expect(page.locator("#lock")).toContainText("ユニゾン…!?");
  await expect(page.locator("#lock")).not.toContainText(/成功|確定/);
  await history(page).toEqual(["freeze"]);
  expect((await playLog(page)).map(({ key }) => key)).toContain("freeze");
  await press(page, "23");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator(".lcd > .light-guide")).toHaveCount(0);
  await stopped(page, ["freeze"]);
  await page.click("#lowerPanel");
  await history(page).toEqual(["freeze", "jackpot"]);
  await page.clock.runFor(2050);
  await expect(page.locator(".lcd > .light-guide")).toHaveCount(1);
  await history(page).toEqual(["freeze", "jackpot"]);
});

test("ロックの再表示・復帰でフリーズ音を二度鳴らさない", async ({ page }) => {
  await forceNext(page, "lock");
  await page.click("#lowerPanel");
  await press(page, "31");
  await history(page).toEqual(["freeze"]);
  await page.click("#menu");
  await page.click("#ok");
  await stopped(page, ["freeze"]);
  await page.reload();
  await expect(page.locator("#lock")).toHaveText("FREEZE!!");
  await press(page, "2");
  await stopped(page, []);
});

test("復活時のENCOREと演出OFFではフリーズ音を鳴らさない", async ({ page }) => {
  await forceDetails(page, "extra", { result: "revive" });
  await page.click("#lowerPanel");
  await press(page, "23");
  await expect(page.locator("#lock")).toContainText("ENCORE!!");
  await press(page, "1");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator(".lcd > video")).toBeHidden();
  await expect(page.locator("#awardArt")).toBeHidden();
  await page.click("#menu");
  await page.selectOption("#moviesMode", "off");
  await page.click("#ok");
  await forceNext(page, "lock");
  await page.click("#lowerPanel");
  await press(page, "12");
  await expect(page.locator("#lock")).toBeHidden();
  await press(page, "3");
  await stopped(page, []);
});

test("楽屋の入場音は3G目のレバーだけ。会話・復元・継続中は鳴らさず、再入場で鳴る", async ({
  page,
}) => {
  const room = page.locator('main[data-location="green-room"]');
  await forceDetails(page, "boost", { boostPhase: "first", boost: "2" });
  await stopped(page, []);
  for (const role of ["first", "second"]) {
    if (role === "second") await forceNext(page, "miss");
    await page.click("#lowerPanel");
    await expect(page.locator(".lyric")).toBeVisible();
    await press(page, "321");
    await expect(room).toHaveCount(0);
    await stopped(page, []);
  }
  await forceNext(page, "common");
  await page.click("#lowerPanel");
  await expect(room).toHaveCount(1);
  await history(page).toEqual(["power"]);
  expect((await playLog(page)).map(({ key }) => key)).toContain("power");
  await press(page, "3");
  await page.reload();
  await expect(room).toHaveCount(1);
  await press(page, "21");
  await stopped(page, []);
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await press(page, "123");
  await expect(room).toHaveCount(1);
  await stopped(page, []);
  await forceNext(page, "miss");
  await page.click("#lowerPanel");
  await expect(room).toHaveCount(0);
  await press(page, "123");
  await stopped(page, []);
  await forceDetails(page, "boost", { boostPhase: "stage", boost: "17" });
  await page.click("#lowerPanel");
  await expect(room).toHaveCount(1);
  await history(page).toEqual(["power"]);
});

test("会話だけで終わるときと、会話中に練習へ進んだときは入場音を鳴らさない", async ({
  page,
}) => {
  const room = page.locator('main[data-location="green-room"]');
  for (const phase of ["miss", "first"]) {
    await forceDetails(page, "boost", { boostPhase: phase });
    await page.click("#lowerPanel");
    await press(page, "123");
    await forceNext(page, phase === "miss" ? "miss" : "strong");
    await page.click("#lowerPanel");
    await press(page, "123");
    await forceNext(page, "miss");
    await page.click("#lowerPanel");
    await expect(room).toHaveCount(0);
    await expect(page.locator("main")).toHaveAttribute(
      "data-zone",
      phase === "miss" ? "normal" : "chance",
    );
    await stopped(page, []);
    await press(page, "123");
  }
});

test("STの初回は逆回転音、最終は決着音。大当り専用音は結果の次レバーまで鳴らさない", async ({
  page,
}) => {
  await forceDetails(page, "hold", {
    phase: "intro",
    hold: "judge",
    story: "count",
    holdTotal: "2",
  });
  await page.click("#lowerPanel");
  await press(page, "321");
  for (const turn of [1, 2]) {
    await forceNext(page, "miss");
    await page.click("#lowerPanel");
    if (turn === 1) {
      await expect(page.locator(".frame[data-chance]")).toHaveAttribute(
        "data-reveal",
        "align",
      );
      await history(page).toEqual(["reveal"]);
      await finishReveal(page, "paused");
    }
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
    await press(page, "231");
    await stopped(page, ["reveal"]);
    expect(
      (await playLog(page)).filter((t) => t.key === "buildUp"),
    ).toHaveLength(turn - 1);
  }
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator(".lcd > video")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator(".frame[data-jackpot]")).toHaveAttribute(
    "data-reveal",
    "align",
  );
  await history(page).toEqual(["reveal", "jackpot"]);
});

async function pendingReveal(page: Page, flag: "bonus" | "cz") {
  await page.click("#menu");
  await page.check("#manualBet");
  await page.click("#ok");
  await forceNext(page, flag);
  await page.click("#lowerPanel");
  await page.click("#lowerPanel");
  await press(page, "231");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator(".lcd > video")).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "lever",
  );
  await stopped(page, []);
  await page.click("#lowerPanel");
  await expect(page.locator(".frame")).toHaveAttribute("data-reveal", "align");
  await history(page).toEqual([flag === "bonus" ? "jackpot" : "reveal"]);
  expect((await read(page)).revealStops).toHaveLength(0);
}

for (const flag of ["bonus", "cz"] as const) {
  const bonus = flag === "bonus";
  const name = bonus
    ? "ボーナスの専用音は逆回転から停止・BETまで続き、次のレバーで終了"
    : "セッションの予告音は次のレバーで一度だけ鳴り、本回転の第1停止で終了";
  test(name, async ({ page }) => {
    await pendingReveal(page, flag);
    const cue: Cue = bonus ? "jackpot" : "reveal";
    const duration = bonus ? bonusLanding : flowerLanding;
    await expect(page.locator(".lcd > .light-guide")).toHaveAttribute(
      "data-tone",
      bonus ? "rainbow" : "cyan",
    );
    await page.clock.runFor(duration - 1);
    await expect(page.locator(".lcd > .light-guide")).toHaveCount(1);
    await expect(page.locator(".frame")).toHaveAttribute(
      "data-reveal",
      "align",
    );
    await page.clock.runFor(1);
    await expect(page.locator(".lcd > .light-guide")).toHaveCount(1);
    await expect(page.locator(".frame")).toHaveAttribute(
      "data-reveal",
      "session",
    );
    expect((await read(page)).revealStops).toHaveLength(0);
    await page.clock.runFor(plateEnd - duration);
    await expect(page.locator(".light-guide")).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(0);
    await expect(page.locator("#awardArt")).toBeHidden();
    await page.clock.runFor(duration + lightSpan + releaseSpan - plateEnd);
    await expect(page.locator("#awardArt")).toHaveAttribute("data-kind", flag);
    await expect(page.locator(".spinning")).toHaveCount(3);
    expect(await read(page)).toMatchObject({
      played: [cue],
      active: [cue],
      revealStops: [],
    });
    await press(page, "2");
    await expect(page.locator(".spinning")).toHaveCount(2);
    if (bonus) expect((await read(page)).active).toEqual([cue]);
    else await stopped(page, [cue]);
    await press(page, "13");
    await page.click("#lowerPanel");
    if (bonus) expect((await read(page)).active).toEqual([cue]);
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await stopped(page, [cue]);
  });
}

test("予告中のメニュー・連打は無効。終了後のメニューで予告音を止め復帰や再読込では繰り返さない", async ({
  page,
}) => {
  await pendingReveal(page, "cz");
  await expect(page.locator("#menu")).toBeDisabled();
  await page.keyboard.press("Space");
  await page.clock.runFor(plateEnd);
  await expect(page.locator(".light-guide")).toHaveCount(0);
  await page.keyboard.press("Space");
  await page.clock.runFor(flowerUnlock - plateEnd - 1);
  await expect(page.locator(".spinning")).toHaveCount(0);
  expect((await read(page)).revealStops).toEqual([]);
  await page.clock.runFor(1);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.click("#menu");
  await stopped(page, ["reveal"]);
  await page.click("#ok");
  await page.reload();
  await expect(page.locator(".spinning")).toHaveCount(3);
  await press(page, "1");
  await stopped(page, []);
});

test("予告音の途中で消音し、音をオンに戻しても再開しない", async ({ page }) => {
  await pendingReveal(page, "cz");
  await page.click("#sound");
  const stops = (await read(page)).revealStops;
  expect(stops).toEqual([0]);
  await page.click("#sound");
  await stopped(page, ["reveal"]);
});

for (const setting of ["ミュート", "SEゼロ"]) {
  test(setting + "では3段ロックの効果音を予約しない", async ({ page }) => {
    if (setting === "ミュート") await page.click("#sound");
    else {
      await page.click("#menu");
      await page.fill("#fx", "0");
      await page.click("#ok");
    }
    await forceDetails(page, "cz", { result: "now", lock: "3" });
    await page.click("#lowerPanel");
    await press(page, "123");
    await stopped(page, []);
    if (setting === "ミュート") await page.click("#sound");
    await stopped(page, []);
  });
}
