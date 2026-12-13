import { test, expect } from "./fixtures.ts";
test("テスト中は新規タブとリロード先でも最終出力をミュートし、プレイヤーの設定を変えない", async ({
  page,
  context,
  browserName,
}) => {
  for (const view of [page, await context.newPage()]) {
    await view.bringToFront();
    await view.goto("/");
    await view.reload();
    await expect(view.locator("#sound")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // A newly created second tab can leave the first one in the background.
    // Give each document a trusted activation without a wager or a sound.
    await view.click("#menu");
    await expect(view.locator("#panel")).toBeVisible();
    const result = await view.evaluate(async () => {
      const audio = new AudioContext({ sampleRate: 44100 });
      async function check(step: string, completion: Promise<void>) {
        let timer: number | undefined;
        try {
          await Promise.race([
            completion,
            new Promise<never>((_, fail) => {
              timer = window.setTimeout(() => {
                fail(
                  new Error(
                    step + ": " + audio.state + ", " + document.visibilityState,
                  ),
                );
              }, 5000);
            }),
          ]);
        } finally {
          clearTimeout(timer);
        }
      }
      const sink = "sinkId" in audio ? audio.sinkId : null;
      const silent =
        !!sink &&
        typeof sink === "object" &&
        "type" in sink &&
        sink.type === "none";
      const destination = audio.destination;
      const volume =
        destination instanceof GainNode ? destination.gain.value : null;
      // Schedule an empty buffer against the actual audio clock. Even a
      // broken mute guard cannot make this probe emit a signal.
      const buffer = audio.createBufferSource();
      buffer.buffer = audio.createBuffer(1, 1024, audio.sampleRate);
      buffer.connect(destination);
      const ended = new Promise<void>(
        (resolve) => (buffer.onended = () => resolve()),
      );
      await check("resume", audio.resume());
      const start = audio.currentTime;
      buffer.start(start + 0.01);
      await check("silent buffer", ended);
      const advanced = audio.currentTime > start;
      const media = document.createElement("audio");
      // The fixture must mute synchronously. With no source Firefox can
      // leave the playback promise pending even when pause() is called.
      void media.play().catch(() => {});
      const muted = media.volume === 0 || media.muted;
      media.pause();
      await check("close", audio.close());
      return {
        volume,
        muted,
        advanced,
        silent,
        rate: audio.sampleRate,
      };
    });
    expect(result).toMatchObject({
      volume: 0,
      muted: true,
      advanced: true,
      rate: 44100,
    });
    if (browserName === "chromium") expect(result.silent).toBe(true);
  }
});
