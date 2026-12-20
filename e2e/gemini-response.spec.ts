import { expect, test } from "./fixtures.ts";
import { waitForMedia, watchGeminiErrors } from "../tools/gemini-response.ts";

test("Gemini の生成失敗と利用上限は画面に出た文面で通知する", async ({
  page,
}) => {
  for (const [tag, message] of [
    ["model-response", "画像生成の上限に達しました。明日お試しください。"],
    ["mat-snack-bar-container", "エラーが発生しました（503）"],
    ["div role=alert", "アップロードに失敗しました"],
  ]) {
    await page.setContent(`<${tag}>${message}</${tag.split(" ")[0]}>`);
    await expect(watchGeminiErrors(page)).rejects.toThrow(message);
  }
});

test("プロンプト・古い回答・非表示の通知を無視して生成画像を受け取る", async ({
  page,
}) => {
  await page.setContent(`
    <user-query>エラーが発生した場面を描く</user-query>
    <model-response>失敗しました</model-response>
    <div hidden role="alert">上限に達しました</div>
    <model-response><span role="img" aria-label="AI 生成">画像</span></model-response>
  `);
  await Promise.race([
    watchGeminiErrors(page),
    waitForMedia(page, page.getByRole("img"), 2000, "生成画像"),
  ]);
});

test("画像のない回答と時間切れを区別して回答本文を示す", async ({ page }) => {
  await page.setContent("<model-response>準備中</model-response>");
  const wait = () => waitForMedia(page, page.getByRole("img"), 300, "生成画像");
  await expect(wait()).rejects.toThrow(/タイムアウト.*準備中/);
  await page.setContent(
    "<model-response>別の指示に変更してください<button>良い回答</button></model-response>",
  );
  await expect(wait()).rejects.toThrow(/生成画像がありません.*別の指示/);
});
