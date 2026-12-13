import { acceptAward } from "./award-controls.ts";
import { trackNames } from "../src/tracks.ts";
import { forceNext } from "./debug.ts";
import { test, expect, createSave } from "./fixtures.ts";
test("回転中にリロードしても続きから遊べる", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.goto("/");
  await page.screenshot({
    path: "test-results/" + testInfo.project.name + "/start.png",
  });
  await forceNext(page, "bell");
  await page.click("#lowerPanel");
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
  test(
    flag + "の成功絵の後は同じ当選動画を無音で重ね、第1停止を受け付ける",
    async ({ page }) => {
      await page.goto("/");
      await forceNext(page, flag);
      await page.click("#lowerPanel");
      for (const key of "123") await page.keyboard.press(key);
      await expect(page.locator(".lcd > video")).toBeHidden();
      await expect(page.locator(".light-guide")).toHaveCount(0);
      await acceptAward(page);
      const art = page.locator("#awardArt");
      const film = art.locator("video");
      await expect(art).toHaveAttribute("data-award-clip", clip);
      await expect(film).toHaveCount(0);
      await expect(film).toHaveAttribute("src", "./assets/" + clip + ".mp4");
      await expect(film).toHaveClass(/ready/);
      await expect(film).toHaveJSProperty("muted", true);
      await expect(page.locator(".lcd > video")).toBeHidden();
      await expect(page.locator(".spinning")).toHaveCount(3);
      await page.keyboard.press("2");
      await expect(page.locator(".spinning")).toHaveCount(2);
      await expect(art).toBeVisible();
      if (flag === "cz") {
        await expect(art.locator("b")).toHaveText("セッション");
      } else {
        await expect(art.locator("span")).toHaveText("ボーナス確定");
        await expect(art).toHaveAttribute("data-confirmed", "");
        await expect(art).toBeVisible();
      }
      await expect(page.locator("#attack")).toBeHidden();
    },
  );
}
test("音量とミュートを復元し11曲すべてデコードできる", async ({ page }) => {
  await page.goto("/");
  await page.click("#menu");
  await page.locator("#music").fill("70");
  await page.click("#ok");
  await page.click("#sound");
  await page.reload();
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "false");
  await page.click("#menu");
  await expect(page.locator("#music")).toHaveValue("70");
  const durations = await page.evaluate(async (ids) => {
    const ctx = new AudioContext();
    const lengths = [];
    for (const mode of ids) {
      const audio = await fetch("./audio/" + mode + ".mp3");
      lengths.push(
        (await ctx.decodeAudioData(await audio.arrayBuffer())).duration,
      );
    }
    await ctx.close();
    return lengths;
  }, trackNames);
  expect(durations.every((d) => d >= 19.99)).toBe(true);
});
test("AT押し順と支払いをリロード後にも復元", async ({ page }, testInfo) => {
  await page.goto("/");

  for (const force of ["at", "bell"]) {
    await forceNext(page, force);
    await page.click("#lowerPanel");
    if (force === "at") {
      for (const key of ["3", "1", "2"]) await page.keyboard.press(key);
    } else await page.click("#lowerPanel");
  }
  await expect(page.locator(".spinning")).toHaveCount(3);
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
test("貸出前の確認を閉じても所持枚数を変えない", async ({ page }) => {
  await page.goto("/");
  await createSave(page);
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem("melslot.v1")!);
    save.s.coins = 2;
    localStorage.setItem("melslot.v1", JSON.stringify(save));
  });
  await page.reload();
  await expect(page.locator("dialog")).toContainText(
    "安心めるちゃもクレジット",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("#coins")).toHaveText("2");
  await page.click("#lowerPanel");
  await page.click("#borrow");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("502");
  await page.click("#data");
  await expect(page.locator("dialog")).toContainText("累計借入500 枚");
});
test("ストーリーの解禁と読了を保存", async ({ page }) => {
  await page.goto("/");
  await page.click("#menu");
  await page.click("#story");
  await expect(page.locator(".chapter:enabled")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await forceNext(page, "cz");
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await acceptAward(page);
  await page.click("#menu");
  await expect(page.locator("#menu")).toHaveClass(/unread/);
  await expect(page.locator("dialog #story")).toContainText("未読");
  await page.click("#story");
  await expect(page.locator(".chapter:enabled")).toHaveCount(3);
  await page.locator(".chapter").first().click();
  await page.click("#forward");
  await page.click("#forward");
  await expect(page.locator("#panel h2")).toContainText("ふたりの選曲会議");
  await page.reload();
  await expect(page.locator("#menu")).not.toHaveClass(/unread/);
  await page.click("#menu");
  await expect(page.locator("#story")).not.toContainText("未読");
});
test("リズム判定は手動だけ記録、設定でオフにできる", async ({ page }) => {
  await page.goto("/");

  await forceNext(page, "cz");
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await acceptAward(page);
  await expect(page.locator(".spinning")).toHaveCount(3);
  await expect(page.locator("#lanes, #judge, .lcd .combo")).toHaveCount(0);
  await page.keyboard.press("2");
  await expect(page.locator(".lcd")).not.toContainText(
    /GREAT|PERFECT|GOOD|FAST|SLOW|COMBO/,
  );
  for (const key of ["1", "3"]) await page.keyboard.press(key);
  await page.reload();
  const score = await page.evaluate(
    () => JSON.parse(localStorage.getItem("melslot.v1")!).s.records.drum,
  );
  expect(score.perfect + score.good + score.great).toBe(3);
  await page.click("#menu");
  await page.uncheck("#rhythm");
  await page.click("#ok");
  await page.click("#lowerPanel");
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  const after = await page.evaluate(
    () => JSON.parse(localStorage.getItem("melslot.v1")!).s.records.drum,
  );
  expect(after).toEqual(score);
});
test("別タブでも同じ抽選結果と残高を共有", async ({ page, context }) => {
  await page.goto("/");
  const second = await context.newPage();
  await second.goto("/");
  await forceNext(page, "bell");
  await page.reload();
  await expect(page.locator("#queued")).toContainText("ベル");
  await page.click("#lowerPanel");
  await expect(second.locator("#coins")).toHaveText("497");
  for (const key of ["1", "2", "3"]) await second.keyboard.press(key);
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#games")).toHaveText("1");
  await second.close();
});
test("楽曲チャレンジを再開してCZに突入", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.96;
  });
  await page.goto("/");

  await forceNext(page, "prelude");
  const movie = page.locator(".lcd > video");
  await page.click("#lowerPanel");
  for (const k of "123") await page.keyboard.press(k);
  await expect(movie).toBeHidden();
  await page.reload();
  await expect(movie).toBeHidden();
  await page.click("#lowerPanel");
  await expect(movie).toBeVisible();
  await expect(movie).toHaveAttribute("src", "./assets/duo.mp4");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.reload();
  await expect(movie).toBeHidden();
  await expect(page.locator("#reels")).not.toHaveAttribute("aria-busy", "true");
  for (let g = 0; g < 3; g++) {
    if (g > 0) await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await expect(page.locator("#count")).toContainText(String(3 - g));
    await expect(movie).toBeHidden();
    for (const k of "123") await page.keyboard.press(k);
  }
  await expect(movie).toBeHidden();
  await expect(page.locator("#stage")).not.toContainText("セッション");
  await acceptAward(page);
  await expect(page.locator("#stage")).toContainText("セッション");
  await expect(page.locator("#awardArt")).toHaveAttribute(
    "data-award-clip",
    "session",
  );
});
test("プレミアムライブ確定中も第1停止を受け付け、告知を保持する", async ({
  page,
}) => {
  await page.goto("/");
  await forceNext(page, "premium");
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#hits")).toHaveText("0");
  await acceptAward(page);
  await expect(page.locator("#awardArt b")).toHaveText("PREMIUM LIVE");
  await expect(page.locator("#hits")).toHaveText("1");
  await expect(page.locator("#count")).toContainText("500");
  await page.getByLabel("右リール停止").click();
  await expect(page.locator("#awardArt[data-confirmed]")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(2);
});
