import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Page } from "@playwright/test";

const folder = "tools/cabinet";

function digest(paths: string[]) {
  const total = createHash("sha256");
  for (const path of paths)
    total.update(basename(path) + "\0").update(readFileSync(path));
  return total.digest("hex");
}

// Name everything that render.py would draw differently now. It leaves a
// record of the sources and of the images that it made from them.
export function staleCabinet() {
  const made: { sources: string; images: Record<string, string> } = JSON.parse(
    readFileSync(join(folder, "rendered.json"), "utf8"),
  );
  const sources = readdirSync(folder)
    .filter((name) => name.endsWith(".py") || name === "panel.jpg")
    .sort()
    .map((name) => join(folder, name));
  const stale = Object.entries(made.images)
    .filter(([name, hash]) => {
      try {
        return digest([join("public", name)]) !== hash;
      } catch {
        return true;
      }
    })
    .map(([name]) => name);
  return digest(sources) === made.sources ? stale : [folder, ...stale];
}

// The complete machine with its crown on a clear background. The page shows a
// debug build, because only that contains the pictures of the crown.
export async function shootCabinet(page: Page, path?: string) {
  const main = page.locator("main");
  await page.evaluate(() => {
    if (!document.querySelector("main[data-whole]"))
      document.querySelector<HTMLButtonElement>("#showWhole")!.click();
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
  });
  await page.locator("main[data-whole] .crest").waitFor({ state: "attached" });
  await page.waitForLoadState("networkidle");
  return main.screenshot({
    path,
    omitBackground: true,
    style: "html, body { background: none !important; }",
  });
}
