import { test, expect } from "./fixtures.ts";
test("テスト中は新規タブとリロード先でも最終出力をミュートし、プレイヤーの設定を変えない", async ({
  page,
  context,
  browserName,
}) => {
  for (const view of [page, await context.newPage()]) {
    await view.goto("/");
    await view.reload();
    await expect(view.locator("#sound")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const result = await view.evaluate(async () => {
      const audio = new AudioContext({ sampleRate: 44100 });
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
      await audio.resume();
      const start = audio.currentTime;
      buffer.start(start + 0.01);
      await ended;
      const advanced = audio.currentTime > start;
      const media = document.createElement("audio");
      const pending = media.play().catch(() => {});
      media.pause();
      await pending;
      await audio.close();
      return {
        volume,
        muted: media.volume === 0 || media.muted,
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
