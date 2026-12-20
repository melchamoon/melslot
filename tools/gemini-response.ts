import type { Locator, Page } from "@playwright/test";

// Never search the entire document: the prompt itself can describe an error.
const failure = [
  /エラーが(?:発生|起き)|問題が(?:発生|起き)|予期しないエラー|不明なエラー|再度お試し|エラー[：:（(]|エラーコード|失敗しました|もう一度お試し|しばらくしてから.*試/,
  /上限に達し|上限を超え|制限に達|制限を超え|リクエストが多|混み合って/,
  /(?:生成|作成|処理|アップロード|送信|対応|ダウンロード)(?:することが|が|は)?でき(?:ません|ない|なかった)/,
  /something went wrong|an error occurred|try again later|too many requests|quota exceeded|reached (?:your |the )?limit/i,
  /(?:cannot|can’t|can't|could not|couldn’t|couldn't|unable to|failed to) (?:generate|create|upload|download|process)/i,
];
const errorText = new RegExp(
  failure.map((pattern) => pattern.source).join("|"),
  "i",
);

function summary(text: string) {
  return text.replace(/\s+/g, " ").trim().slice(0, 600);
}

export async function watchGeminiErrors(page: Page): Promise<never> {
  const notices = page.locator(
    '[role="alert"], [role="status"], [role="dialog"], [aria-live="assertive"], mat-snack-bar-container, .snackbar, .error-message',
  );
  const message = notices
    .or(page.locator("model-response").last())
    .filter({ visible: true, hasText: errorText })
    .first();
  // The caller closes the dedicated context after the operation settles.
  const text = await message.innerText({ timeout: 0 });
  throw Error("Gemini がエラーを返しました。 " + summary(text));
}

export async function waitForMedia(
  page: Page,
  media: Locator,
  timeout: number,
  kind: string,
) {
  const response = page.locator("model-response").last();
  const done = response.getByRole("button", { name: "良い回答", exact: true });
  try {
    await media.or(done).filter({ visible: true }).first().waitFor({ timeout });
    // A completed response can precede the image becoming visible.
    if (!(await media.isVisible())) await media.waitFor({ timeout: 5000 });
  } catch (cause) {
    const reply = summary(
      await response.innerText({ timeout: 1000 }).catch(() => ""),
    );
    const reason = (await done.isVisible().catch(() => false))
      ? "回答が完了しましたが" + kind + "がありません。"
      : kind + "の待機がタイムアウトしました。";
    throw Error("Gemini の" + reason + (reply || "回答本文なし"), { cause });
  }
}
