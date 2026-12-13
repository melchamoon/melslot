import { test, expect } from "./fixtures.ts";
test("テスト中は新規タブとリロード先でも最終出力をミュートし、プレイヤーの設定を変えない", async ({
  page,
  context,
}) => {
  for (const view of [page, await context.newPage()]) {
    await view.goto("/");
    await view.reload();
    await expect(view.locator("#sound")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const result = await view.evaluate(async () => {
      const audio = new AudioContext();
      const destination = audio.destination;
      const volume =
        destination instanceof GainNode ? destination.gain.value : null;
      const media = document.createElement("audio");
      const pending = media.play().catch(() => {});
      media.pause();
      await pending;
      await audio.close();
      return { volume, muted: media.volume === 0 || media.muted };
    });
    expect(result).toEqual({ volume: 0, muted: true });
  }
});
