import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState, HoldStory } from "../src/engine/types.ts";
import { finishReveal } from "./award-controls.ts";
import { expect, test } from "./fixtures.ts";

const moment = "#stStory .st-moment";

async function arrive(
  page: Page,
  story: HoldStory,
  phase: "intro" | "main" | "st",
  mode: GameState["moviesMode"] = "all",
  upper = false,
  total: 2 | 5 = 2,
) {
  const game: GameState = {
    ...initial(),
    mode: "rush",
    phase,
    games: 80,
    upper,
    at: 1,
    left: 4,
    points: 125,
    track: phase === "main" ? "guitar" : "drum",
    moviesMode: mode,
    hold: { total, left: total, part: -1, story },
  };
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript((s) => {
    Math.random = () => 0.98;
    if (!localStorage.getItem("melslot.v2"))
      localStorage.setItem(
        "melslot.v2",
        JSON.stringify({ s, levels: {}, sound: false }),
      );
    // Observe the real asynchronous decodes without preloading test images.
    const decode: typeof HTMLImageElement.prototype.decode =
      Object.getOwnPropertyDescriptor(
        HTMLImageElement.prototype,
        "decode",
      )!.value;
    const shots = new Set<string>();
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this);
      if (/\/assets\/cut-.+[.]jpg$/.test(this.src)) {
        shots.add(this.src);
        document.documentElement.dataset.cutsDecoded = String(shots.size);
      }
    };
  }, game);
  const now = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  // The page clock controls the reversal, not compositor animations. Hold
  // the latter so a busy runner can inspect even the shortest light cue.
  await page.addStyleTag({
    content: `
    .st-moment, .st-moment *, .st-moment *::before, .st-moment *::after {
      animation-play-state: paused !important;
    }
  `,
  });
  await page.keyboard.press("Space");
  await expect(page.locator(moment)).toHaveCount(0);
  if (await page.locator(".frame[data-reveal]").count())
    await finishReveal(page, "paused");
  await expect(page.locator("#stStory[data-step='1']")).toBeVisible();
}

// Before the closing turn a stop only moves light. A portrait on the LCD is
// reserved for the closing cut-in, so no layer of the cue may carry one.
async function lightOnly(page: Page, light: string) {
  const cut = page.locator(moment);
  await expect(cut).toHaveCount(1);
  await expect(cut).toHaveAttribute("aria-hidden", "true");
  await expect(cut).toHaveCSS("pointer-events", "none");
  await expect(cut).toHaveAttribute("data-light", light);
  await expect(cut).not.toHaveAttribute("data-face", /.*/);
  const result = await cut.evaluate((el) => {
    // The light is paused at its first frame. Sample the held midpoint.
    const duration = Number(el.getAnimations()[0].effect!.getTiming().duration);
    for (const entry of el.getAnimations({ subtree: true }))
      entry.currentTime = duration / 2;
    return {
      photos: [el, ...el.querySelectorAll("*")].some((node) =>
        [null, "::before", "::after"].some((pseudo) =>
          getComputedStyle(node, pseudo).backgroundImage.includes("url("),
        ),
      ),
      visible: getComputedStyle(el).opacity,
      side: el.getAttribute("data-side"),
    };
  });
  expect(result.photos).toBe(false);
  expect(result.visible).toBe("1");
  return result;
}

for (const [phase, story, lever, light] of [
  ["intro", "count", "search", "knock"],
  ["main", "answer", "strum", "strum"],
  ["st", "unison", "cross", "cross"],
] as const) {
  test(
    phase +
      "の" +
      story +
      "。各停止は光だけで顔写真を出さず、台詞とポイントを残す",
    async ({ page }, info) => {
      await arrive(page, story, phase);
      await expect(page.locator("html")).toHaveAttribute(
        "data-cuts-decoded",
        "3",
      );
      const cut = page.locator(moment);
      await expect(cut).toHaveAttribute("data-light", lever);
      await expect(page.locator("#points b")).toHaveText("125/1000 pt");
      if (phase === "main")
        await expect(page.locator(".lyric")).toContainText(
          "私のソロ、歌える？",
        );
      await page.keyboard.press("3");
      await lightOnly(page, light);
      await page.keyboard.press("1");
      await lightOnly(page, light);
      await expect(page.locator(".lyric b")).toHaveAttribute(
        "data-speaker",
        story === "unison" ? "N" : "M",
      );
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath(story + "-reply.png") });
      await page.keyboard.press("2");
      await lightOnly(page, light);
      await expect(page.locator("#stStory")).toHaveAttribute("data-step", "1");
      await page.keyboard.press("Space");
      await expect(page.locator("#stStory")).toHaveAttribute(
        "data-step",
        "final",
      );
      for (const key of "123") await page.keyboard.press(key);
      await expect(page.locator("#suspense")).toBeVisible();
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "1");
      await expect(
        page.locator(
          "#failure:visible, #awardArt:visible, [data-tone=rainbow]",
        ),
      ).toHaveCount(0);
      await expect(cut).toHaveCount(0);
      await expect(page.locator(".st-last-cut")).toHaveCount(0);
      await expect(page.locator("#stStory>b")).toHaveText("ラスト一音");
      if (story === "unison")
        await page
          .locator(".lcd")
          .screenshot({ path: info.outputPath("unison-finale.png") });
      await page.keyboard.press("Space");
      await expect(page.locator("#failure")).toBeVisible();
      await expect(cut).toHaveCount(0);
    },
  );
}

for (const [phase, story, call, reply, light, duration] of [
  [
    "main",
    "answer",
    "ソロの頭、わざと外すよ。",
    "私が拍を守ってるから。",
    "strum",
    620,
  ],
  [
    "st",
    "unison",
    "ねえ、最後は笑ってね。",
    "そんな顔で言われても…",
    "cross",
    660,
  ],
] as const) {
  test(
    "上位" + phase + "は固有の掛け合いと間。復帰後は直前の返答だけを保つ",
    async ({ page }) => {
      await arrive(page, story, phase, "all", true);
      await expect(page.locator("html")).toHaveAttribute(
        "data-cuts-decoded",
        "3",
      );
      const speech = page.locator(".lyric");
      await expect(speech).toContainText(call);
      await page.keyboard.press("1");
      await lightOnly(page, light);
      await page.keyboard.press("2");
      await expect(speech).toContainText(reply);
      await lightOnly(page, light);
      const cue = page.locator(moment);
      expect(
        await cue.evaluate(
          (el) => el.getAnimations()[0].effect!.getTiming().duration,
        ),
      ).toBeCloseTo(duration, 1);
      await page.reload();
      await expect(cue).toHaveCount(0);
      await expect(speech).toContainText(reply);
      await page.keyboard.press("3");
      await page.keyboard.press("Space");
      await expect(page.locator("#stStory")).toHaveAttribute(
        "data-step",
        "final",
      );
      await expect(speech).toContainText(
        phase === "main" ? "このソロ、つかまえて！" : "最後の音、二人でね！",
      );
    },
  );
}

test("連打と復帰では過去のカットが残らない。途中の静止画に戻っても新しい入力は有効", async ({
  page,
}) => {
  await arrive(page, "unison", "st");
  await expect(page.locator("html")).toHaveAttribute("data-cuts-decoded", "3");
  const cut = page.locator(moment);
  await page.keyboard.press("1");
  const first = await cut.elementHandle();
  await page.keyboard.press("2");
  expect(await first?.evaluate((node) => node.isConnected)).toBe(false);
  await lightOnly(page, "cross");
  await page.click("#menu");
  await page.click("#ok");
  await expect(cut).toHaveCount(0);
  await page.reload();
  await expect(cut).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(1);
  await expect(page.locator("html")).toHaveAttribute("data-cuts-decoded", "3");
  await page.addStyleTag({
    content: ".st-moment { animation-play-state: paused !important }",
  });
  await page.keyboard.press("3");
  await expect(cut).toHaveAttribute("data-side", "both");
  await lightOnly(page, "cross");
  await cut.evaluate((el) => el.getAnimations()[0].finish());
  await expect(cut).toHaveCount(0);
});

for (const mode of ["major", "off", "reduce"] as const) {
  test(
    mode + "は台詞と青枠を維持しカットや光の移動を増やさない",
    async ({ page }) => {
      if (mode === "reduce")
        await page.emulateMedia({ reducedMotion: "reduce" });
      await arrive(page, "unison", "st", mode === "reduce" ? "all" : mode);
      for (const key of "123") {
        await page.keyboard.press(key);
        await expect(page.locator(moment)).toHaveCount(0);
      }
      await expect(page.locator(".lyric")).toContainText(
        "じゃ、スティック貸して。",
      );
      await expect(page.locator(".lcd")).toHaveAttribute("data-st-level", "1");
      await expect(page.locator("#stStory > img.ready")).toBeVisible();
    },
  );
}

test("5Gのユニゾンは青〜赤でも顔写真を出さず、最終Gは決着の絵に切り替わる", async ({
  page,
}, info) => {
  await arrive(page, "unison", "st", "all", false, 5);
  await expect(page.locator("html")).toHaveAttribute("data-cuts-decoded", "3");
  for (const step of [1, 2, 3, 4] as const) {
    if (step !== 1) await page.keyboard.press("Space");
    await expect(page.locator("#stStory")).toHaveAttribute(
      "data-step",
      String(step),
    );
    for (const key of "123") {
      await page.keyboard.press(key);
      const shot = await lightOnly(page, "cross");
      if (key === "3") expect(shot.side).toBe("both");
      else expect(shot.side).not.toBe("both");
    }
    if (step === 4)
      await page.locator(".lcd").screenshot({
        path: info.outputPath("red-exchange.png"),
      });
  }
  await page.keyboard.press("Space");
  const final = page.locator("#stStory[data-step=final]");
  await expect(final.locator(":scope > b")).toHaveText("ラスト一音");
  await expect(final.locator(":scope > img.ready")).not.toHaveAttribute(
    "src",
    /\/assets\/st-unison\.jpg$/,
  );
  for (const key of "132") {
    await expect(page.locator(moment)).toHaveCount(0);
    await page.keyboard.press(key);
  }
  await expect(page.locator(moment + ",.st-last-cut")).toHaveCount(0);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(page.locator("#failure:visible, #awardArt:visible")).toHaveCount(
    0,
  );
});

test("決着カットが遅いときは演奏中の絵を残し、到着後もレンズと最終停止を保つ", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/assets/st-last-count.jpg", async (route) => {
    await pending;
    await route.continue();
  });
  const layer = page.locator("#stStory");
  const picture = layer.locator(":scope > img.ready");
  try {
    await arrive(page, "count", "intro");
    await expect(picture).toHaveAttribute("src", /[/]assets[/]st-count[.]jpg$/);
    for (const key of ["1", "2", "3", "Space", "2"])
      await page.keyboard.press(key);
    await expect(layer).toHaveAttribute("data-step", "final");
    await expect(layer.locator(":scope > b")).toHaveText("ラスト一音");
    await expect(picture).toHaveAttribute("src", /[/]assets[/]st-count[.]jpg$/);
    await expect(picture).toBeVisible();
    await expect(page.locator(".spinning")).toHaveCount(2);
  } finally {
    release();
  }
  await expect(picture).toHaveAttribute(
    "src",
    /[/]assets[/]st-last-count[.]jpg$/,
  );
  const frame = await picture.evaluate(async (el) => {
    if (!(el instanceof HTMLImageElement))
      throw Error("missing final illustration");
    await el.decode();
    return {
      width: el.naturalWidth,
      focus: getComputedStyle(el).animationName,
    };
  });
  expect(frame.width).toBeGreaterThan(0);
  expect(frame.focus).toBe("story-focus");
  await expect(page.locator(".spinning")).toHaveCount(2);
  for (const key of "13") await page.keyboard.press(key);
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(picture).toHaveAttribute(
    "src",
    /[/]assets[/]st-last-count[.]jpg$/,
  );
});
