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
    hold: { total, left: total, part: -1, prize: "", pending: true, story },
  };
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript((s) => {
    Math.random = () => 0.98;
    if (!localStorage.getItem("melslot.v1"))
      localStorage.setItem(
        "melslot.v1",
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

async function shotAtMidpoint(page: Page, close: string) {
  const cut = page.locator(moment);
  await expect(cut).toHaveCount(1);
  await expect(cut).toHaveAttribute("aria-hidden", "true");
  await expect(cut).toHaveCSS("pointer-events", "none");
  await expect(cut).toHaveAttribute("data-face", close);
  const result = await cut.evaluate((el) => {
    const band = el.querySelector(".st-glance")!;
    const moves = el.getAnimations({ subtree: true });
    const duration = Number(el.getAnimations()[0].effect!.getTiming().duration);
    function sample(fraction: number) {
      // Keep the short zoom and each delayed stroke on the same timeline.
      for (const entry of moves) entry.currentTime = fraction * duration;
      const style = getComputedStyle(band);
      return [style.translate, style.scale, style.clipPath];
    }
    const before = sample(0);
    const middle = sample(0.5);
    const box = band.getBoundingClientRect();
    const story = document.querySelector<HTMLElement>("#stStory")!;
    const title = story.querySelector("b")!;
    const top = title.getBoundingClientRect();
    const panorama = story.dataset.step === "suspense";
    const mask = getComputedStyle(band).getPropertyValue("--mask").trim();
    const crop = parseFloat(getComputedStyle(band).getPropertyValue("--crop"));
    // The last duo opens to all four edges. In the source photograph the
    // highest eyes and lowest lip span 31–57% of its height. Project those
    // landmarks underneath the actual heading and the tilted question.
    const picture = getComputedStyle(band, "::before");
    const anchor = parseFloat(picture.getPropertyValue("--eyes")) / 100;
    const height = (box.width * crop * 9) / 1600;
    const offset = box.top + (box.height - height) * anchor;
    const question = document.querySelector("#suspense")!;
    const lcd = story.getBoundingClientRect();
    const open =
      Math.abs(box.top - lcd.top) < 1 &&
      Math.abs(box.bottom - lcd.bottom) < 1 &&
      Math.abs(box.width - lcd.width) < 1 &&
      Number(getComputedStyle(title).zIndex) > 0 &&
      Number(getComputedStyle(question).zIndex) >
        Number(getComputedStyle(story).zIndex);
    const edges = [
      ...document.querySelectorAll(
        ".lyric:not(:empty), .lyric b, #points, #suspense",
      ),
    ].filter((node) => node.getClientRects().length);
    return {
      image: picture.backgroundImage,
      mask,
      sourceWidth: (box.width * crop) / lcd.width,
      panorama,
      open,
      visible: getComputedStyle(el).opacity,
      upright:
        getComputedStyle(band).transform === "none" &&
        getComputedStyle(band, "::before").transform === "none",
      before,
      middle,
      clear:
        (panorama ? offset + height * 0.31 : box.top) >= top.bottom &&
        edges.every(
          (item) =>
            item.getBoundingClientRect().top >
            (panorama ? offset + height * 0.57 : box.bottom),
        ),
    };
  });
  expect(result.image).toContain("cut-" + close + ".jpg");
  expect(result.visible).toBe("1");
  expect(result.upright).toBe(true);
  expect(result.before).not.toEqual(result.middle);
  expect(result.clear).toBe(true);
  if (result.panorama) {
    expect(close).toBe("duo");
    expect(result.open).toBe(true);
    expect(result.middle[2]).toMatch(/^polygon/);
  }
  return result;
}

for (const [phase, story, lever, first, reply] of [
  ["intro", "count", "search", "", "drum"],
  ["main", "answer", "strum", "string", "drum"],
  ["st", "unison", "cross", "drum", "string"],
] as const) {
  test(
    phase +
      "の" +
      story +
      "。各停止と視線が連動し、320pxで台詞とポイントを覆わない",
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
      if (first) await shotAtMidpoint(page, first);
      else {
        await expect(cut).toHaveAttribute("data-light", "knock");
        await expect(cut.locator(".st-glance")).toHaveCount(0);
      }
      await page.keyboard.press("1");
      await shotAtMidpoint(page, reply);
      await expect(page.locator(".lyric b")).toHaveAttribute(
        "data-speaker",
        reply === "drum" ? "M" : "N",
      );
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath(story + "-reply.png") });
      await page.keyboard.press("2");
      if (story === "unison") await shotAtMidpoint(page, "duo");
      else await expect(cut.locator(".st-glance")).toHaveCount(0);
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

for (const [phase, story, call, reply, face, duration] of [
  [
    "main",
    "answer",
    "ソロの頭、わざと外すよ。",
    "私が拍を守ってるから。",
    "drum",
    670,
  ],
  [
    "st",
    "unison",
    "ねえ、最後は笑ってね。",
    "そんな顔で言われても…",
    "string",
    780,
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
      await shotAtMidpoint(page, face === "drum" ? "string" : "drum");
      await page.keyboard.press("2");
      await expect(speech).toContainText(reply);
      await shotAtMidpoint(page, face);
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

test("画像の到着が遅れたら光だけ。その場で絵を差し替えず、次の合図から使う", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/cut-string.jpg", async (route) => {
    await pending;
    await route.continue();
  });
  try {
    await arrive(page, "answer", "main", "all", false, 5);
    await expect(page.locator("html")).toHaveAttribute(
      "data-cuts-decoded",
      "2",
    );
    await page.keyboard.press("1");
    await expect(page.locator(".st-glance")).toHaveCount(0);
    await expect(page.locator(moment)).toHaveAttribute("data-light", "strum");
  } finally {
    release();
  }
  await expect(page.locator("html")).toHaveAttribute("data-cuts-decoded", "3");
  await expect(page.locator(".st-glance")).toHaveCount(0);
  await page.keyboard.press("2");
  await shotAtMidpoint(page, "drum");
  await page.keyboard.press("3");
  await page.keyboard.press("Space");
  await page.keyboard.press("1");
  await shotAtMidpoint(page, "string");
});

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
  await shotAtMidpoint(page, "string");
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
  await expect(cut).toHaveAttribute("data-face", "duo");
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

test("5Gのユニゾンは青〜赤で寄りと切り返しを変え、最終Gは決着の絵に切り替わる", async ({
  page,
}, info) => {
  await arrive(page, "unison", "st", "all", false, 5);
  await expect(page.locator("html")).toHaveAttribute("data-cuts-decoded", "3");
  const masks = { drum: new Set(), string: new Set(), duo: new Set() };
  const widths = {
    drum: [] as number[],
    string: [] as number[],
    duo: [] as number[],
  };
  for (const step of [1, 2, 3, 4] as const) {
    if (step !== 1) await page.keyboard.press("Space");
    await expect(page.locator("#stStory")).toHaveAttribute(
      "data-step",
      String(step),
    );
    const first = step === 2 || step === 4 ? "string" : "drum";
    const second = first === "string" ? "drum" : "string";
    for (const [key, face] of [
      ["1", first],
      ["2", second],
      ["3", "duo"],
    ] as const) {
      await page.keyboard.press(key);
      const shot = await shotAtMidpoint(page, face);
      masks[face].add(shot.mask);
      widths[face].push(shot.sourceWidth);
      if (face !== "duo")
        await expect(page.locator(".lyric b")).toHaveAttribute(
          "data-speaker",
          face === "drum" ? "M" : "N",
        );
      if (face === "drum" || (step === 4 && face === "duo"))
        await page.locator(".lcd").screenshot({
          path: info.outputPath("gaze-" + step + "-" + face + ".png"),
        });
    }
  }
  for (const face of ["drum", "string", "duo"] as const) {
    expect(masks[face].size).toBe(4);
    const [blue, yellow, green, red] = widths[face];
    expect(blue).toBeLessThan(yellow);
    expect(yellow).toBeLessThan(green);
    expect(green).toBeLessThan(red);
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
