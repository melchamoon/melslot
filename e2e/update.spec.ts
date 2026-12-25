import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname } from "node:path";
import { test, expect } from "./fixtures.ts";

const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};
const logo = "assets/loading-logo.svg";

/** The files of the build, with a page and a picture that name their version. */
function release(name: string) {
  const changed = new Map([
    [
      "index.html",
      readFileSync("dist/index.html", "utf8").replace("<title>", "$&" + name),
    ],
    [logo, readFileSync("dist/" + logo, "utf8") + "<!--" + name + "-->"],
  ]);
  const files: [string, string][] = JSON.parse(
    readFileSync("dist/files.json", "utf8"),
  );
  const listed = files
    // Films and songs take long to save and work like any other file.
    .filter(([path]) => !/\.(?:mp4|mp3|encore)$/.test(path))
    .map(([path, hash]) => {
      const text = changed.get(path);
      return [
        path,
        text ? createHash("sha256").update(text).digest("hex") : hash,
      ];
    });
  return changed.set("files.json", JSON.stringify(listed));
}

test("新しい版を配信すると、1回の再読み込みで切り替わり、通信がなくても新しい版で始まる", async ({
  page,
}) => {
  test.setTimeout(120_000);
  let current = release("初版");
  const server = createServer((request, response) => {
    const path = request.url!.slice(1).split("?")[0] || "index.html";
    try {
      const body = current.get(path) ?? readFileSync("dist/" + path);
      response.setHeader("Content-Type", types[extname(path)] ?? "");
      response.setHeader("Cache-Control", "max-age=0, must-revalidate");
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw Error("missing port");
  // The logo is saved under its own name, so the text tells its version.
  const versions = () =>
    page.evaluate(async (path) => {
      const found: string[] = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys())
          if (/\/index\.html\?|loading-logo/.test(request.url)) {
            // The worker may delete an old file in the meantime.
            const text = await (await cache.match(request))?.text();
            if (text) found.push(/初版|改訂版/.exec(text)![0]);
          }
      }
      const shown = await (await fetch(path)).text();
      return { saved: found, shown: /初版|改訂版/.exec(shown)![0] };
    }, logo);
  try {
    await page.goto(`http://127.0.0.1:${address.port}/`);
    await expect
      .poll(versions, { timeout: 40_000 })
      .toEqual({ saved: ["初版", "初版"], shown: "初版" });

    current = release("改訂版");
    await page.reload();
    await expect(page).toHaveTitle(/^改訂版/, { timeout: 1 });
    expect((await versions()).shown).toBe("改訂版");
    // Once the new version is whole, nothing is left of the old one.
    await expect
      .poll(versions, { timeout: 40_000 })
      .toEqual({ saved: ["改訂版", "改訂版"], shown: "改訂版" });

    server.closeAllConnections();
    await new Promise((resolve) => {
      server.close(resolve);
    });
    await page.reload();
    await expect(page).toHaveTitle(/^改訂版/);
    await expect(page.locator("#cabinet")).not.toHaveAttribute("inert");
    await page.click("#lowerPanel");
    await expect(page.locator(".spinning")).toHaveCount(3);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
