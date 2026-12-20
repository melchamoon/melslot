import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { chromium, type BrowserContext } from "@playwright/test";

const args = [
  "--run-all-compositor-stages-before-draw",
  "--disable-threaded-animation",
  "--disable-threaded-scrolling",
  "--force-device-scale-factor=2",
  "--disable-compositor-frame-rate-limit",
];

// BeginFrame control is available in Linux Chromium headless shell.
export async function openFrameBrowser() {
  if (process.platform === "linux") {
    const browser = await chromium.launch({ headless: true, args });
    return { browser, close: () => browser.close() };
  }
  const version = execFileSync(
    "node",
    ["-p", "require('playwright/package.json').version"],
    { encoding: "utf8" },
  ).trim();
  const image = "mcr.microsoft.com/playwright:v" + version + "-noble";
  const name = "melslot-introduction-" + randomUUID();
  const wsPath = "/" + randomUUID();
  const close = () => {
    execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" });
  };
  execFileSync(
    "docker",
    [
      "run",
      "-d",
      "--rm",
      "--name",
      name,
      "--shm-size=1g",
      "-p",
      "127.0.0.1::9222",
      "-v",
      resolve("node_modules") + ":/repo/node_modules:ro",
      "--entrypoint",
      "node",
      image,
      "--input-type=module",
      "-e",
      `import { chromium } from '/repo/node_modules/playwright/index.mjs';
    const server = await chromium.launchServer({ headless: true, args: ${JSON.stringify(args)},
      host: '0.0.0.0', port: 9222, wsPath: ${JSON.stringify(wsPath)} });
    console.log(server.wsEndpoint());`,
    ],
    { stdio: "ignore" },
  );
  try {
    const address = execFileSync("docker", ["port", name, "9222/tcp"], {
      encoding: "utf8",
    }).trim();
    let browser;
    for (let attempt = 0; attempt < 100; attempt++) {
      const logs = execFileSync("docker", ["logs", name], { encoding: "utf8" });
      if (logs.includes(wsPath)) {
        browser = await chromium.connect("ws://" + address + wsPath);
        break;
      }
      await new Promise((done) => setTimeout(done, 100));
    }
    if (!browser) throw Error("Linux frame browser did not start");
    return {
      browser,
      close: async () => {
        try {
          await browser.close();
        } finally {
          close();
        }
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}

export async function framePage(context: BrowserContext) {
  const session = await context.browser()!.newBrowserCDPSession();
  try {
    const { browserContextIds } = await session.send(
      "Target.getBrowserContexts",
    );
    if (browserContextIds.length !== 1)
      throw Error("Expected one capture context");
    const ready = context.waitForEvent("page");
    await session.send("Target.createTarget", {
      url: "about:blank",
      browserContextId: browserContextIds[0],
      enableBeginFrameControl: true,
    });
    const page = await ready;
    return { page, client: await context.newCDPSession(page) };
  } finally {
    await session.detach();
  }
}
