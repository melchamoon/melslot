import { openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { flowerLanding } from "./reveal-times.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";

test("試写の描画を1秒以上止めても、セッションの実映像に合わせて一度だけ着地音が出る", async ({
  page,
}) => {
  await observeTakes(page);
  await page.goto("/");
  await readyTakes(page);
  await openDebug(page, "films");
  const film = page.locator(".lcd > video");
  await film.evaluate((player: HTMLVideoElement) => {
    // Keep the real decoder, audio and media time running. Only the
    // page's paint callbacks miss the entire 1.68–2.00 s interval.
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      request(function frame(now) {
        const t = player.currentTime;
        if (!player.hidden && t >= 1 && t < 2.2) {
          request(frame);
          return;
        }
        callback(now);
      });
    const proto = AudioBufferSourceNode.prototype;
    proto.start = new Proxy(Reflect.get(proto, "start"), {
      apply(fn, node: AudioBufferSourceNode, args: number[]) {
        if (window.takes.name(node.buffer) === "rise")
          player.dataset.riseTime = String(player.currentTime);
        return Reflect.apply(fn, node, args);
      },
    });
  });
  await page.click('[data-preview="session"]');
  await expect(film).toHaveAttribute("src", "./assets/session.mp4");
  await expect(film).toBeHidden();
  const log = (await playLog(page)).filter((take) => take.key !== "dialogue");
  expect(log.map((take) => take.key)).toEqual(["reveal", "rise"]);
  const at = Number(await film.getAttribute("data-rise-time"));
  expect(at).toBeGreaterThanOrEqual(flowerLanding / 1000);
  expect(at).toBeLessThan(flowerLanding / 1000 + 0.32);
});
