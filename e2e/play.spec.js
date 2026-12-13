import { test, expect } from "@playwright/test";
test("回転中にリロードしても続きから遊べる", async ({ page }, testInfo) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.goto("/");
  const click = (id) => page.locator("#" + id).click();
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/start.png",
  });
  await click("fast");
  await click("menu");
  await page.selectOption("#force", "bell");
  await click("ok");
  await click("start");
  await page.getByLabel("中リール停止").click();
  await page.reload();
  await expect(page.getByLabel("中リール停止")).toBeDisabled();
  await page.getByLabel("右リール停止").click();
  await page.getByLabel("左リール停止").click();
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#games")).toHaveText("1");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("512");
  expect(errors).toEqual([]);
});
test("CZ、AT、ボーナス、プレミアの動画を再生できる", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.click("#fast");
  for (const [flag, clip] of Object.entries({
    cz: "session",
    at: "live",
    bonus: "bonus",
    double: "double",
    episode: "episode",
    blue: "blue",
    countdown: "countdown",
    premium: "premium",
  })) {
    await page.click("#menu");
    await page.selectOption("#force", flag);
    await page.click("#ok");
    await page.click("#start");
    await page.keyboard.press("1");
    await page.keyboard.press("2");
    await page.keyboard.press("3");
    await expect(page.locator(".lcd > video")).toHaveAttribute(
      "src",
      "./assets/" + clip + ".mp4",
    );
    await page.waitForFunction(
      () => document.querySelector(".lcd > video").currentTime > 0.1,
    );
    await page.click(".lcd > video");
    await expect(page.locator(".lcd > video")).toBeHidden();
    for (let j = 0; j < ({ double: 1, countdown: 1, blue: 7 }[flag] || 0); j++)
      await page.click("#attack");
  }
});
test("音量とミュートを復元し7曲すべてデコードできる", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.click("#menu");
  await page.locator("#music").fill("70");
  await page.click("#ok");
  await page.click("#sound");
  await page.reload();
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "false");
  await page.click("#menu");
  await expect(page.locator("#music")).toHaveValue("70");
  const durations = await page.evaluate(async () => {
    const ctx = new AudioContext();
    const lengths = [];
    for (const mode of [
      "normal",
      "cz",
      "rush",
      "bonus",
      "upper",
      "legend",
      "finale",
    ]) {
      const audio = await fetch("./audio/" + mode + ".mp3");
      lengths.push(
        (await ctx.decodeAudioData(await audio.arrayBuffer())).duration,
      );
    }
    await ctx.close();
    return lengths;
  });
  expect(durations.every((d) => d >= 19.99)).toBe(true);
});
test("AT押し順と支払いをリロード後にも復元", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.click("#fast");
  for (const force of ["at", "bell"]) {
    await page.click("#menu");
    await page.selectOption("#force", force);
    await page.click("#ok");
    await page.click("#start");
    if (force === "at") {
      for (const key of ["3", "1", "2"]) await page.keyboard.press(key);
      await page.click(".lcd > video");
    }
  }
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/nav.png",
  });
  await page.click('button[data-nav="1"]');
  await page.reload();
  await page.click('button[data-nav="2"]');
  await page.click('button[data-nav="3"]');
  await expect(page.locator("#pay")).toHaveText("15");
  await expect(page.locator("#count")).toContainText("85");
});
test("貸出前の確認を閉じても所持枚数を変えない", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.click("#fast");
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem("melslot.v1"));
    save.s.coins = 2;
    localStorage.setItem("melslot.v1", JSON.stringify(save));
  });
  await page.reload();
  await expect(page.locator("dialog")).toContainText(
    "安心めるちゃもクレジット",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("#coins")).toHaveText("2");
  await page.click("#start");
  await page.click("#borrow");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("502");
  await page.click("#data");
  await expect(page.locator("dialog")).toContainText("累計借入500 枚");
});
test("ストーリーの解禁と読了を保存", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.click("#story");
  await expect(page.locator(".chapter:enabled")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.click("#menu");
  await page.selectOption("#force", "cz");
  await page.click("#ok");
  await page.click("#start");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await page.click(".lcd > video");
  await page.click("#story");
  await expect(page.locator(".chapter:enabled")).toHaveCount(3);
  await page.locator(".chapter").first().click();
  await page.click("#forward");
  await page.click("#forward");
  await expect(page.locator("h2")).toContainText("ふたりの選曲会議");
  await page.reload();
  await expect(page.locator("#story")).not.toHaveClass(/unread/);
});
test("リズム判定は手動だけ記録、設定でオフにできる", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.click("#fast");
  await page.click("#menu");
  await page.selectOption("#force", "cz");
  await page.click("#ok");
  await page.click("#start");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await page.click(".lcd > video");
  await page.click("#start");
  await expect(page.locator("#lanes")).toBeVisible();
  await page.keyboard.press("2");
  await expect(page.locator("#judge")).toHaveText(/GREAT|PERFECT|GOOD/);
  for (const key of ["1", "3"]) await page.keyboard.press(key);
  await page.reload();
  const score = await page.evaluate(
    () => JSON.parse(localStorage.getItem("melslot.v1")).s.records.drum,
  );
  expect(score.perfect + score.good + score.great).toBe(3);
  await page.click("#menu");
  await page.uncheck("#rhythm");
  await page.click("#ok");
  await page.click("#start");
  await expect(page.locator("#lanes")).toBeHidden();
});
test("別タブでも同じ抽選結果と残高を共有", async ({ page, context }) => {
  await page.goto("/");
  const second = await context.newPage();
  await second.goto("/");
  await page.click("#menu");
  await page.selectOption("#force", "bell");
  await page.click("#ok");
  await page.reload();
  await expect(page.locator("#queued")).toContainText("ベル");
  await page.click("#start");
  await expect(second.locator("#coins")).toHaveText("497");
  for (const key of ["1", "2", "3"]) await second.keyboard.press(key);
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#games")).toHaveText("1");
  await second.close();
});
test("セッション予告を再開してCZに突入", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.96;
  });
  await page.goto("/");
  await page.click("#fast");
  await page.click("#menu");
  await page.selectOption("#force", "prelude");
  await page.click("#ok");
  for (let i = 0; i < 4; i++) {
    await page.click("#start");
    for (const k of ["1", "2", "3"]) await page.keyboard.press(k);
    if (i === 0) {
      await expect(page.locator(".lcd > video")).toHaveAttribute(
        "src",
        "./assets/duo.mp4",
      );
      await page.click(".lcd > video");
      await page.reload();
    }
    if (i < 3)
      await expect(page.locator("#count")).toContainText(String(3 - i));
  }
  await expect(page.locator("#stage")).toContainText("CZ");
});
test("フリーズから3Dライブに移行し演出終了後に操作が戻る", async ({ page }) => {
  await page.goto("/");
  await page.click("#menu");
  await page.selectOption("#force", "premium");
  await page.click("#ok");
  await page.click("#start");
  for (const k of ["1", "2", "3"]) await page.keyboard.press(k);
  const main = page.locator("main");
  await expect(main).toHaveClass(/freeze/);
  await expect(main).toHaveClass(/rainbow/, { timeout: 7500 });
  await expect(page.locator(".lcd > video")).toBeHidden({ timeout: 9000 });
  await expect(main).not.toHaveClass(/freeze|rainbow/);
  await expect(page.locator("#start")).toBeEnabled();
  await expect(page.locator("#hits")).toHaveText("1");
  await expect(page.locator("#count")).toContainText("500");
});
