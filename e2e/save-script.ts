import { fileURLToPath } from "node:url";
import { build } from "vite";
import type { Page } from "@playwright/test";
import { productionPort } from "./ports.ts";

let script: Promise<string> | undefined;
export function saveScript() {
  return (script ??= bundle());
}

async function bundle() {
  const built = await build({
    configFile: false,
    logLevel: "silent",
    define: { TEST_PRODUCTION_PORT: JSON.stringify(String(productionPort)) },
    build: {
      write: false,
      minify: false,
      lib: {
        entry: fileURLToPath(new URL("./save-browser.ts", import.meta.url)),
        formats: ["iife"],
        name: "melslotTestSave",
      },
    },
  });
  if ("close" in built) throw Error("unexpected watch build");
  const output = (Array.isArray(built) ? built[0] : built).output;
  const chunk = output.find((part) => part.type === "chunk");
  if (!chunk) throw Error("missing test save script");
  return chunk.code;
}

// Page and context init scripts have no guaranteed relative execution order.
// Seed scripts include the codec so they can run before the context script.
export async function addSaveInitScript<T>(
  page: Page,
  fn: (arg: T) => void,
  arg: T,
) {
  return page.addInitScript({
    content: `${await saveScript()}\n(${fn.toString()})(${JSON.stringify(arg)});`,
  });
}
