import { test, expect } from "@playwright/test";
const saveShot = (page, info, name) =>
  page.screenshot({
    path: "test-results/" + info.project.name + "/" + name + ".png",
  });
test("対象5曲を採用し、スキル帳から同じ曲の譜面を呼び出す", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.click("#fast");
  await page.evaluate(() => {
    const key = "melslot.v1",
      state = JSON.parse(localStorage.getItem(key));
    for (const id of [
      "normal",
      "cz",
      "rush",
      "upper",
      "bonus",
      "legend",
      "finale",
    ])
      state.s.scores[id + "-guitar-2"] = {
        score: 1000000,
        plays: 1,
        max: 16,
        full: true,
      };
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
  await page.click("#story");
  await page.click("#musicroom");
  await page.click('[data-book="drum"]');
  await expect(page.locator(".artistCard")).toContainText("白ネーム");
  await page.click('[data-book="guitar"]');
  await expect(page.locator(".artistCard")).toContainText("虹ネーム");
  await expect(page.locator(".ranked")).toHaveCount(5);
  await expect(page.locator(".skillSong img")).toHaveCount(7);
  await page
    .locator(".skillSong img")
    .evaluateAll((imgs) => Promise.all(imgs.map((e) => e.decode())));
  await saveShot(page, info, "skill");
  await page.click('[data-song="finale"]');
  await expect(page.locator('[data-instrument="guitar"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator('[data-course="2"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#takeInfo")).toContainText("FULL COMBO");
  await page.click("#songSelect");
  await expect(page.locator('[data-track="finale"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("#games")).toHaveText("0");
  expect(errors).toEqual([]);
});
test("ミラーと表示速度を保存し、0.8倍の終盤練習は成績やメダルを変えない", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.starts = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...params) {
      if (this.buffer?.duration > 19 && this.buffer.duration < 40 && !this.loop)
        window.starts.push([this.playbackRate.value, params[1], params[2]]);
      return start.apply(this, params);
    };
  });
  await page.goto("/");
  await page.click("#story");
  await page.click("#musicroom");
  await page.click('[data-track="upper"]');
  await page.click("#jamConfig");
  await page.click("#drills summary");
  await page.check("#reverseLane");
  await page.selectOption("#scrollRate", "1.25");
  await page.selectOption("#practiceSection", "3");
  await page.selectOption("#musicRate", "0.8");
  await saveShot(page, info, "options");
  await page.click("#jamStart");
  await expect(page.locator('[data-pad="0"]')).toContainText("CYMBAL");
  await expect(page.locator('[data-pad="0"]')).toHaveCSS(
    "border-top-color",
    "rgb(27, 158, 240)",
  );
  await expect(page.locator("#pauseSet")).toBeEnabled();
  const [rate, offset, length] = await page.evaluate(() =>
    window.starts.at(-1),
  );
  expect(rate).toBeCloseTo(0.8, 2);
  expect(offset).toBeCloseTo(15);
  expect(length).toBeCloseTo(5, 1);
  await page.waitForTimeout(2000);
  await page.keyboard.press("3");
  await expect(page.locator(".rankCard")).toContainText("記録対象外", {
    timeout: 10900,
  });
  const s = await page.evaluate(
    () => JSON.parse(localStorage.getItem("melslot.v1")).s,
  );
  expect(s.scores).toEqual({});
  expect(s.coins).toBe(500);
  await page.reload();
  await page.click("#story");
  await page.click("#musicroom");
  await page.click("#jamConfig");
  await expect(page.locator("#reverseLane")).toBeChecked();
  await expect(page.locator("#scrollRate")).toHaveValue("1.25");
  await expect(page.locator("#practiceSection")).toHaveValue("-1");
  await expect(page.locator("#musicRate")).toHaveValue("1");
  expect(errors).toEqual([]);
});

test("小画面の選曲画面で再生中の曲名と演奏ボタンを表示。消音中は記録だけを確認できる", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.click("#story");
  await page.click("#musicroom");
  await expect(page.locator("#jamConfig")).toBeInViewport({ ratio: 1 });
  await page.click('[data-track="finale"]');
  await expect(page.locator("#jamConfig")).toContainText("明日の一曲目");
  await expect(page.locator("#jamConfig")).toBeInViewport({ ratio: 1 });
  await saveShot(page, info, "song320");
  await page.keyboard.press("Escape");
  await page.click("#sound");
  await page.click("#story");
  await page.click("#musicroom");
  await page.click('[data-book="guitar"]');
  await expect(page.locator("[data-song]")).toHaveCount(7);
  await expect(page.locator("[data-song]:disabled")).toHaveCount(7);
  await expect(page.locator("dialog")).toContainText("サウンドとBGM");
});
