import { addSaveInitScript } from "./save-script.ts";
import { test, expect } from "./fixtures.ts";
import { listenForAudio } from "./observe.ts";
import { forceNext, openDebug } from "./debug.ts";
import { key } from "../src/storage.ts";
import { initial } from "../src/engine/game.ts";

test("音を初回レバーの前に準備し、操作で同じ出力を再開する", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        const data = document.body.dataset;
        data.audioContexts = String(Number(data.audioContexts ?? 0) + 1);
        const record = () => (data.audioState = this.state);
        this.addEventListener("statechange", record);
        record();
      }
    };
  });
  await page.goto("/");
  const body = page.locator("body");
  await expect(body).toHaveAttribute("data-audio-contexts", "1");
  await expect(body).toHaveAttribute("data-audio-state", "suspended");
  await page.keyboard.press("Space");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(body).toHaveAttribute("data-audio-contexts", "1");
  await expect(body).toHaveAttribute("data-audio-state", "running");
});

test("旧設定を読み飛ばし、音量と字幕付き映像を利用できる", async ({ page }) => {
  const voices: string[] = [];
  page.on("request", (r) => {
    if (/voices|voicevox/i.test(r.url())) voices.push(r.url());
  });
  await listenForAudio(page);
  await addSaveInitScript(
    page,
    ({ key: name, save }) => {
      window.testSave.setItem(name, JSON.stringify(save));
      if ("speechSynthesis" in window)
        window.speechSynthesis.speak = () => {
          document.body.dataset.speech = "true";
        };
    },
    {
      key,
      save: {
        s: {
          ...initial(),
          subtitles: "off",
          moviesMode: "off",
          manualBet: true,
          signal: "win",
          rhythm: true,
          setlist: "upper",
          timing: 100,
          records: {},
        },
        sound: true,
        levels: { music: 23, fx: 47, voice: 100 },
      },
    },
  );
  await page.goto("/");
  await page.click("#menu");
  await expect(page.locator("#voice")).toHaveCount(0);
  await expect(page.locator("#panel")).not.toContainText(
    /声量|ボイス|VOICEVOX/,
  );
  await expect(page.locator("#music")).toHaveValue("23");
  await expect(page.locator("#fx")).toHaveValue("47");
  await expect(
    page.locator(
      "#manualBet, #moviesMode, #subtitles, #signal, #rhythm, #timing, #startCheck, #setlist",
    ),
  ).toHaveCount(0);
  await page.click("#ok");
  await forceNext(page, "cz");
  await page.click("#lowerPanel");
  for (const k of ["1", "2", "3"]) await page.keyboard.press(k);
  // The third stop only teases the result. Play the full captioned clip
  // independently without spending the next wager or announcing its prize.
  const line = page.locator("#filmLine");
  const film = page.locator(".lcd > video");
  await expect(page.locator("#suspense")).toBeVisible();
  await expect(line).toBeEmpty();
  await expect(film).toBeHidden();
  await expect(page.locator(".lcd")).not.toContainText("届け、二人の音");
  await openDebug(page, "films");
  await page.click('[data-preview="live"]');
  await expect(film).toBeVisible();
  await expect(film).toHaveJSProperty("muted", true);
  await expect(line).toBeVisible();
  await expect(line).toContainText("届け、二人の音");
  await expect
    .poll(() => page.evaluate(() => window.filmEvents.length))
    .toBeGreaterThan(0);
  await film.click();
  await expect(line).toBeEmpty();
  await expect(page.locator("#suspense")).toBeVisible();
  expect(
    await page.evaluate(
      (k) => JSON.parse(window.testSave.getItem(k) ?? "{}").levels,
      key,
    ),
  ).toEqual({ music: 23, fx: 47 });
  const state = await page.evaluate(
    (name) => JSON.parse(window.testSave.getItem(name)!).s,
    key,
  );
  for (const field of [
    "manualBet",
    "moviesMode",
    "subtitles",
    "signal",
    "rhythm",
    "setlist",
    "timing",
    "records",
  ]) {
    expect(state).not.toHaveProperty(field);
  }
  expect(voices).toEqual([]);
  await expect(page.locator("body")).not.toHaveAttribute("data-speech", "true");
});
