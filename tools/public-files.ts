import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Exclude only Finder metadata and AppleDouble sidecars. A legitimate
// dot-directory (e.g. .well-known) must still be copied and cached.
export function publishable(path: string) {
  return !path
    .split(/[\\/]/)
    .some((name) => name === ".DS_Store" || name.startsWith("._"));
}

// Finder can also add files to dist after Vite has finished copying.
export function distributionFiles(dir: string) {
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
    (path) => publishable(path) && statSync(join(dir, path)).isFile(),
  );
}
