import { test, expect } from "./fixtures.ts";
import { listenForAudio } from "./observe.ts";
import { forceNext } from "./debug.ts";
import { key } from "../src/storage.ts";
import { initial } from "../src/engine/game.ts";

test("旧データのボイス設定を破棄し、BGM・効果音の音量と字幕は維持する", async ({
  page,
}) => {
  const voices: string[] = [];
  page.on("request", (r) => {
    if (/voices|voicevox/i.test(r.url())) voices.push(r.url());
  });
  await page.addInitScript(listenForAudio);
  await page.addInitScript(
    ({ key: name, save }) => {
      localStorage.setItem(name, JSON.stringify(save));
      if ("speechSynthesis" in window)
        window.speechSynthesis.speak = () => {
          document.body.dataset.speech = "true";
        };
    },
    {
      key,
      save: {
        s: { ...initial(), subtitles: "auto" },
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
  await expect(page.locator("#subtitles")).toHaveValue("on");
  await page.click("#ok");
  await page.click("#menu");
  await page.click("#story");
  await expect(page.locator("#cast")).toHaveCount(0);
  await page.click(".chapter:enabled");
  await expect(page.locator("#listen")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await forceNext(page, "episode");
  await page.click("#lowerPanel");
  for (const k of ["1", "2", "3"]) await page.keyboard.press(k);
  await expect(page.locator("#filmLine")).toContainText("名前見て");
  await expect
    .poll(() => page.evaluate(() => window.filmEvents.length))
    .toBeGreaterThan(0);
  await page.click("#lowerPanel");
  expect(
    await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? "{}").levels,
      key,
    ),
  ).toEqual({ music: 23, fx: 47 });
  expect(voices).toEqual([]);
  await expect(page.locator("body")).not.toHaveAttribute("data-speech", "true");
});
