import { test, expect } from "./fixtures.ts";
import { observeTakes, readyTakes, playLog } from "./takes.ts";

test("リールロックの昇格と判定は入力した待機時間に従い、2段階目の開始と指定音が同期する", async ({
  page,
}) => {
  await observeTakes(page);
  await page.goto("/#freeze");
  await readyTakes(page);
  await expect(page.locator("#lockTotal")).toContainText("5.35秒");
  await expect(page.locator("#wait-blueRed")).toHaveValue("2500");
  await expect(page.locator("#wait-red")).toHaveValue("2500");
  await page.fill("#wait-blueRed", "725");
  await page.fill("#wait-red", "1105");
  await expect(page.locator("#lockTotal")).toContainText("2.18秒");
  await page.evaluate(() => {
    const frame = document.querySelector(".frame")!;
    const observer = new MutationObserver(() => {
      const stage = document.querySelector(".freeze-screen[data-result]")
        ? "result"
        : frame.getAttribute("data-glow");
      if (stage) performance.mark("lock-" + stage);
      if (stage === "result") observer.disconnect();
    });
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-glow", "data-result"],
    });
  });
  const saved = () =>
    page.evaluate(() => window.testSave.getItem("melslot.v3"));
  const before = await saved();
  await page.click("#playFreeze");
  await expect(page.locator("#lever")).toBeDisabled();
  await expect(page.locator(".freeze-screen")).toHaveAttribute(
    "data-result",
    "win",
    { timeout: 7000 },
  );
  const times = await page.evaluate(() =>
    ["red", "result"].map(
      (name) => performance.measure(name, "lock-blue", "lock-" + name).duration,
    ),
  );
  for (const [i, time] of times.entries())
    expect(Math.abs(time - [880, 2180][i])).toBeLessThan(200);
  const log = await playLog(page);
  expect(log.filter((e) => e.key === "freeze")).toHaveLength(1);
  const hits = log.filter((e) => e.key === "overlayResultMediumA");
  expect(hits).toHaveLength(1);
  const red = await page.evaluate(
    () => performance.getEntriesByName("lock-red")[0].startTime,
  );
  expect(Math.abs(hits[0].at - red)).toBeLessThan(100);
  expect(
    await page.evaluate(
      () => performance.getEntriesByName("lock-green").length,
    ),
  ).toBe(0);
  await expect(page.locator(".freeze-wheels .hit-lit")).toHaveCount(3);
  await expect(page.locator(".freeze-screen")).toHaveCount(0);
  await expect(page.locator("#lever")).toBeEnabled();
  expect(await saved()).toBe(before);
});
test("最終色ごとの待機を保持し、範囲外の入力を拒否して初期値へ戻せる", async ({
  page,
}) => {
  await observeTakes(page);
  await page.goto("/#freeze");
  await readyTakes(page);
  await page.click('button[aria-label="青 → 赤に50ミリ秒足す"]');
  await expect(page.locator("#wait-blueRed")).toHaveValue("2550");
  await page.fill("#wait-red", "10001");
  await expect(page.locator("#playFreeze")).toBeDisabled();
  await page.fill("#wait-red", "0");
  await page.selectOption("#trialColor", "青");
  await expect(page.locator("#lockWaits input")).toHaveCount(1);
  await page.fill("#wait-blue", "1200");
  await page.selectOption("#trialColor", "赤");
  await expect(page.locator("#wait-red")).toHaveValue("0");
  await expect(page.locator("#wait-blueRed")).toHaveValue("2550");
  await page.click("#resetLocks");
  await expect(page.locator("#lockTotal")).toContainText("5.35秒");
  await page.selectOption("#trialColor", "青");
  await expect(page.locator("#wait-blue")).toHaveValue("2500");
  await page.selectOption("#trialStage", { index: 2 });
  await page.selectOption("#trialResult", "外れ");
  await page.click("#playFreeze");
  await expect(page.locator(".freeze-screen")).toHaveAttribute(
    "data-result",
    "miss",
  );
  await expect(page.locator(".freeze-wheels")).toHaveCount(0);
  expect(
    (await playLog(page)).some((e) => e.key === "overlayResultMediumA"),
  ).toBe(false);
});
test("虹は当たり固定で再生中に停止できる", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.goto("/#freeze");
  await page.selectOption("#trialResult", "外れ");
  await page.selectOption("#trialColor", "虹");
  await expect(page.locator("#trialResult")).toBeDisabled();
  await expect(page.locator("#trialResult")).toHaveValue("当たり");
  await page.click("#playFreeze");
  await expect(page.locator(".frame")).toHaveAttribute("data-glow", "rainbow");
  await page.click("#endPreview");
  await expect(
    page.locator(".freeze-screen,.freeze-wheels,.light-guide"),
  ).toHaveCount(0);
  await expect(page.locator("#lever")).toBeEnabled();
});

test("両ロックとも左右は下、中は上に1コマ進み、その位置から逆回転する", async ({
  page,
}) => {
  await page.goto("/#freeze");
  await page.fill("#wait-blueRed", "1200");
  await page.fill("#wait-red", "1200");
  await page.click("#playFreeze");
  const strips = page.locator(".freeze-wheels .strip");
  const symbols = () =>
    strips.evaluateAll((rows) =>
      rows.map((row) =>
        Array.from(row.children, (cell) => cell.getAttribute("data-symbol")),
      ),
    );
  await expect(strips).toHaveCount(3);
  let previous = (await symbols()).map((row) => row.slice(0, 3));
  const frame = page.locator(".frame");
  for (const color of ["blue", "red"]) {
    await expect(frame).toHaveAttribute("data-glow", color);
    const next = await symbols();
    const movement = await strips.evaluateAll((rows) =>
      rows.map((row) => {
        const effect = row.getAnimations()[0].effect;
        if (!(effect instanceof KeyframeEffect))
          throw Error("missing strip motion");
        const [start, end] = effect
          .getKeyframes()
          .map((key) => parseFloat(String(key.transform).split("(")[1]));
        return Math.round(((end - start) * 3) / 100);
      }),
    );
    expect(movement).toEqual([1, -1, 1]);
    expect(
      next.map((row, i) => row.slice(i === 1 ? 0 : 1, i === 1 ? 3 : 4)),
    ).toEqual(previous);
    previous = next.map((row, i) =>
      row.slice(i === 1 ? 1 : 0, i === 1 ? 4 : 3),
    );
  }
  await expect(frame).toHaveAttribute("data-reveal", "align");
  expect((await symbols()).map((row) => row.slice(0, 3))).toEqual(previous);
});

test("リールロックの段階ごとに静止画とSTの枠色を切り替える", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.goto("/#freeze");
  const screen = page.locator(".freeze-screen");
  for (const [color, level, ink] of [
    ["緑", "3", "#31ed8d"],
    ["赤", "4", "#ff354e"],
    ["虹", "5", "#ffadfa"],
  ]) {
    await page.selectOption("#trialStage", { index: level === "5" ? 2 : 0 });
    await page.selectOption("#trialColor", color);
    await page.click("#playFreeze");
    await expect(screen).toBeVisible();
    await expect(screen.locator(".st-rim")).toHaveCount(0);
    await expect(screen).not.toHaveAttribute("data-st-level", /.+/);
    const plain = await screen.evaluate(
      async (el, stage) => {
        const image = new Image();
        image.src = "/assets/" + stage + ".jpg";
        await image.decode();
        await new Promise(requestAnimationFrame);
        const canvas = el.querySelector("canvas")!;
        const reference = document.createElement("canvas");
        reference.width = canvas.width;
        reference.height = canvas.height;
        reference
          .getContext("2d")!
          .drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL() === reference.toDataURL();
      },
      level === "5" ? "wagakki" : "session",
    );
    expect(plain).toBe(true);
    await expect(screen).toHaveCSS("--st-rim", "#299cff");
    await expect(screen).toHaveAttribute("data-locked", "");
    const frames = await screen.evaluate(async (el) => {
      const canvas = el.querySelector("canvas")!;
      const reflecting = () =>
        el
          .querySelector(".st-rim > span")!
          .getAnimations()
          .some((a) => a.id === "st-reflection");
      const firstReflection = reflecting();
      const pause = () => new Promise((resolve) => setTimeout(resolve, 300));
      await pause();
      const glow = getComputedStyle(el, "::before").boxShadow;
      const before = canvas.toDataURL();
      await pause();
      const firstStill = before === canvas.toDataURL();
      const pulsing = glow !== getComputedStyle(el, "::before").boxShadow;
      while (
        el.getAttribute("data-st-level") === "1" &&
        el.hasAttribute("data-locked")
      )
        await new Promise(requestAnimationFrame);
      const secondReflection = reflecting();
      await pause();
      const after = canvas.toDataURL();
      await pause();
      return {
        firstReflection,
        secondReflection,
        pulsing,
        firstStill,
        changed: before !== after,
        secondStill:
          el.hasAttribute("data-locked") && after === canvas.toDataURL(),
      };
    });
    expect(frames).toEqual({
      firstReflection: true,
      secondReflection: true,
      pulsing: true,
      firstStill: true,
      changed: true,
      secondStill: true,
    });
    await expect(screen).toHaveAttribute("data-st-level", level);
    await expect(screen).toHaveCSS("--st-rim", ink);
    const style = await screen.evaluate((el) => {
      const halo = getComputedStyle(el, "::before");
      const rim = el.querySelector(".st-rim")!;
      return {
        pulse: halo.animationName,
        glow: halo.boxShadow,
        rainbow: getComputedStyle(rim, "::after").backgroundImage,
      };
    });
    expect(style.pulse).toBe("st-iris");
    expect(style.glow).toContain("inset");
    expect(style.rainbow.includes("conic-gradient")).toBe(level === "5");
    await expect(page.locator(".lcd")).not.toHaveAttribute(
      "data-st-level",
      /.+/,
    );
    if (level !== "3") {
      await screen.screenshot({
        path: info.outputPath("rim-" + level + ".png"),
      });
    }
    await page.click("#endPreview");
    await expect(screen).toHaveCount(0);
  }
});
