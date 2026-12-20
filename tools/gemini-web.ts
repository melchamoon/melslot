import { execFileSync } from "node:child_process";
import { constants } from "node:fs";
import { copyFile, mkdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

const url = "https://gemini.google.com/app";
const profile = join(
  homedir(),
  "Library/Application Support/melslot/gemini-web",
);
const usage = `Usage:
  npm run gemini:web -- login
  npm run gemini:web -- <output stem> <prompt> [reference image ...]

The original image is saved with its downloaded file extension.`;
const imageTimeout = 300_000;

async function openLogin() {
  await mkdir(profile, { recursive: true, mode: 0o700 });
  execFileSync("open", [
    "-na",
    "Google Chrome",
    "--args",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    url,
  ]);
  console.log("Log in to Gemini, then quit the dedicated Chrome window (⌘Q).");
}

async function selectImageTool(page: Page) {
  const composer = page.getByRole("textbox", {
    name: "Gemini へのプロンプトを入力",
  });
  await composer.waitFor();
  if (
    await page
      .getByRole("button", { name: "ログイン", exact: true })
      .first()
      .isVisible()
  ) {
    throw Error("Gemini is signed out. Run npm run gemini:web -- login.");
  }
  const selected = page.getByRole("button", { name: "画像の選択を解除" });
  if (!(await selected.isVisible())) {
    await page.getByRole("button", { name: "アップロードとツール" }).click();
    await page
      .getByRole("menuitemcheckbox", { name: "画像を作成", exact: true })
      .click();
    await selected.waitFor();
  }
  return composer;
}

async function generate(output: string, prompt: string, references: string[]) {
  if (!prompt.trim()) throw Error("The prompt must not be empty.");
  if (/\.(png|jpe?g|webp)$/i.test(output))
    throw Error("Specify the output path without an image file extension.");
  for (const reference of references) {
    if (!(await stat(reference)).isFile())
      throw Error(`Invalid reference: ${reference}`);
    if (!/\.(png|jpe?g|webp)$/i.test(reference))
      throw Error(`Unsupported reference: ${reference}`);
  }
  await mkdir(profile, { recursive: true, mode: 0o700 });
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chrome",
    headless: true,
    locale: "ja-JP",
    acceptDownloads: true,
    // Keep Chrome's normal macOS keychain so the manual login can be reused.
    ignoreDefaultArgs: ["--use-mock-keychain", "--password-store=basic"],
  });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(url, { waitUntil: "domcontentloaded" });
    const composer = await selectImageTool(page);
    if (references.length) {
      await page
        .locator('input[type=file][accept="image/*"]')
        .setInputFiles(references);
      await expect(
        page.getByRole("button", { name: "添付ファイルを削除" }),
      ).toHaveCount(references.length, { timeout: 60_000 });
    }
    await composer.fill(prompt);
    await page
      .getByRole("button", { name: "プロンプトを送信", exact: true })
      .click({ timeout: 60_000 });
    if (references.length) {
      await expect(
        page.locator("user-query").last().getByRole("button", {
          name: "アップロードした画像をライトボックスに表示",
        }),
      ).toHaveCount(references.length, { timeout: 60_000 });
    }
    console.error("Prompt sent. Waiting for the generated image...");
    const response = page.locator("model-response").last();
    const image = response.getByRole("img", { name: /AI 生成/ });
    await image
      .or(response.getByRole("button", { name: "良い回答" }))
      .first()
      .waitFor({ timeout: imageTimeout });
    await expect(image).toBeVisible({ timeout: 30_000 });
    await response
      .getByRole("button", { name: "その他のオプション", exact: true })
      .click();
    const button = page.getByRole("menuitem", {
      name: "ダウンロード",
      exact: true,
    });
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60_000 }),
      button.click(),
    ]);
    const extension = extname(download.suggestedFilename()).toLowerCase();
    if (!/^\.(png|jpe?g|webp)$/.test(extension))
      throw Error(`Unexpected download format: ${extension}`);
    const destination = resolve(`${output}${extension}`);
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(await download.path(), destination, constants.COPYFILE_EXCL);
    console.log(destination);
  } finally {
    await context.close();
  }
}

try {
  const [output, prompt, ...references] = process.argv.slice(2);
  if (output === "login" && prompt === undefined) await openLogin();
  else if (output === "--help" || output === "-h") console.log(usage);
  else if (output && prompt)
    await generate(
      output,
      prompt,
      references.map((path) => resolve(path)),
    );
  else throw Error(usage);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
