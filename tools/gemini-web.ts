import { execFileSync } from "node:child_process";
import { constants } from "node:fs";
import { copyFile, mkdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, expect } from "@playwright/test";
import type { Download, Page } from "@playwright/test";

const url = "https://gemini.google.com/app";
const profile = join(
  homedir(),
  "Library/Application Support/melslot/gemini-web",
);
const usage = `Usage:
  npm run gemini:web -- login
  npm run gemini:web -- <output stem> <prompt> [reference image ...]
  npm run gemini:web -- music <output stem> <prompt> [reference image ...]
    [--length short|full] [--vocals auto|vocals|instrumental]

The image or MP3 is saved with its downloaded file extension.
Music defaults to short and auto vocals.`;
const imageTimeout = 300_000;
const musicTimeout = 600_000;

interface MusicOptions {
  length: string;
  vocals: string;
}

const musicLengths = new Map([
  ["short", "短め"],
  ["full", "標準"],
]);
const musicVocals = new Map([
  ["auto", "カスタム"],
  ["vocals", "ボーカルあり"],
  ["instrumental", "インストゥルメンタル"],
]);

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

async function selectTool(page: Page, music?: MusicOptions) {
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
  if (music) {
    const model = page.getByRole("button", { name: /^モード選択ツールを開く/ });
    await model.waitFor();
    // Helium can generate both lengths in the Japanese music UI.
    if (!(await model.innerText()).includes("ヘリウム")) {
      await model.click();
      await page.getByRole("menuitemradio", { name: /ヘリウム/ }).click();
      await expect(model).toContainText("ヘリウム");
    }
  }
  const selected = page.getByRole("button", {
    name: music ? "音楽の選択を解除" : "画像の選択を解除",
  });
  if (!(await selected.isVisible())) {
    await page.getByRole("button", { name: "アップロードとツール" }).click();
    const item = page.getByRole("menuitemcheckbox", {
      name: music ? "音楽を作成" : "画像を作成",
      exact: true,
    });
    if (music && !(await item.isVisible())) {
      await page.getByRole("menuitem", { name: "その他のツール" }).hover();
    }
    await item.click();
    await selected.waitFor();
  }
  if (music) {
    await page.getByRole("button", { name: /^長さ/ }).click();
    await page
      .getByRole("menuitemradio", {
        name: musicLengths.get(music.length),
        exact: true,
      })
      .click();
    await page.getByRole("button", { name: /^ボーカル/ }).click();
    await page
      .getByRole("menuitemradio", {
        name: musicVocals.get(music.vocals),
        exact: music.vocals !== "auto",
      })
      .click();
  }
  return composer;
}

async function generate(
  output: string,
  prompt: string,
  references: string[],
  music?: MusicOptions,
) {
  if (!prompt.trim()) throw Error("The prompt must not be empty.");
  const extension = music ? /\.(mp3|mp4|wav)$/i : /\.(png|jpe?g|webp)$/i;
  if (extension.test(output))
    throw Error("Specify the output path without a file extension.");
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
    const composer = await selectTool(page, music);
    if (references.length) {
      await page
        .locator(
          music
            ? 'input[type=file][accept="image/*,video/*"]'
            : 'input[type=file][accept="image/*"]',
        )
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
    const download = music
      ? await downloadMusic(page)
      : await downloadImage(page);
    await saveDownload(download, output, music);
  } finally {
    await context.close();
  }
}

async function downloadImage(page: Page) {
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
  return download;
}

async function downloadMusic(page: Page) {
  console.error("Prompt sent. Waiting for the generated music...");
  const response = page.locator("model-response").last();
  const button = response.getByRole("button", {
    name: "トラックをダウンロード",
    exact: true,
  });
  await button
    .or(response.getByRole("button", { name: "良い回答" }))
    .first()
    .waitFor({ timeout: musicTimeout });
  await expect(
    button,
    "Gemini did not return a downloadable music track",
  ).toBeVisible({
    timeout: 30_000,
  });
  await button.click();
  const mp3 = page.getByRole("menuitem", { name: "音声のみ MP3 トラック" });
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60_000 }),
    mp3.click(),
  ]);
  return download;
}

async function saveDownload(
  download: Download,
  output: string,
  music?: MusicOptions,
) {
  const extension = extname(download.suggestedFilename()).toLowerCase();
  const supported = music ? /^\.mp3$/ : /^\.(png|jpe?g|webp)$/;
  if (!supported.test(extension))
    throw Error(`Unexpected download format: ${extension}`);
  const destination = resolve(`${output}${extension}`);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(await download.path(), destination, constants.COPYFILE_EXCL);
  console.log(destination);
}

try {
  const [output, prompt, ...references] = process.argv.slice(2);
  if (output === "login" && prompt === undefined) await openLogin();
  else if (output === "--help" || output === "-h") console.log(usage);
  else if (output === "music") {
    const { values, positionals } = parseArgs({
      args: process.argv.slice(3),
      allowPositionals: true,
      options: {
        length: { type: "string", default: "short" },
        vocals: { type: "string", default: "auto" },
      },
    });
    const [musicOutput, musicPrompt, ...musicReferences] = positionals;
    if (
      !musicOutput ||
      !musicPrompt ||
      !musicLengths.has(values.length) ||
      !musicVocals.has(values.vocals)
    )
      throw Error(usage);
    await generate(
      musicOutput,
      musicPrompt,
      musicReferences.map((path) => resolve(path)),
      {
        length: values.length,
        vocals: values.vocals,
      },
    );
  } else if (output && prompt)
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
