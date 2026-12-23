import { openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { flowerLanding } from "./reveal-times.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

test("試写の描画が止まっても導光板の着地音は一度だけ鳴り、最新のセッション画面に移る", async ({
  page,
}) => {
  await observeTakes(page);
  await page.goto("/");
  await readyTakes(page);
  await openDebug(page, "films");
  const button = page.locator('[data-preview="session"]');
  await button.evaluate((tile) => {
    let start: number | undefined;
    tile.addEventListener(
      "click",
      () => {
        start = performance.now();
      },
      { capture: true, once: true },
    );
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      request(function frame(now) {
        const time = start === undefined ? 0 : now - start;
        if (time >= 1000 && time < 2200) {
          request(frame);
          return;
        }
        callback(now);
      });
    const proto = AudioBufferSourceNode.prototype;
    proto.start = new Proxy(Reflect.get(proto, "start"), {
      apply(fn, node: AudioBufferSourceNode, args: number[]) {
        if (window.takes.name(node.buffer) === "rise" && start !== undefined)
          tile.dataset.riseTime = String(performance.now() - start);
        return Reflect.apply(fn, node, args);
      },
    });
  });
  await button.click();
  await expect(page.locator(".light-guide")).toBeVisible();
  const card = page.locator("#awardArt:not([data-primed])");
  await expect(card).toBeVisible({ timeout: 9500 });
  await expect(card.locator("> div")).toHaveText(
    "セッションチャレンジ セッション成功でボーナス！？",
  );
  await expect(card.locator(".entry-dust i")).toHaveCount(13);
  await expect(page.locator(".lcd > video")).toBeHidden();
  const log = (await playLog(page)).filter((take) => take.key !== "dialogue");
  expect(log.map((take) => take.key)).toEqual(["reveal", "rise"]);
  const at = Number(await button.getAttribute("data-rise-time"));
  expect(at).toBeGreaterThanOrEqual(flowerLanding);
  expect(at).toBeLessThan(flowerLanding + 320);
  await page.click("#lowerPanel");
  await expect(card).toBeHidden();
});
