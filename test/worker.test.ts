import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { afterEach, test } from "node:test";
import { install } from "../tools/worker.ts";

const home = "https://game.test/play/";
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
type Site = Record<string, string>;
const list = (site: Site) =>
  Object.entries(site).map(([path, text]): [string, string] => [
    path,
    sha(text),
  ]);

/** The Cache Storage of one browser, which outlives every worker. */
function storage() {
  const stores = new Map<string, Map<string, Response>>();
  const open = (name: string) => {
    const entries = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, entries);
    return {
      match: async (url: string, options?: { ignoreSearch?: boolean }) => {
        const plain = (key: string) => key.split("?")[0];
        const key = options?.ignoreSearch
          ? [...entries.keys()].find((entry) => plain(entry) === plain(url))
          : url;
        return key === undefined ? undefined : entries.get(key)?.clone();
      },
      put: async (url: string, response: Response) =>
        void entries.set(url, response),
      delete: async ({ url }: { url: string }) => entries.delete(url),
      keys: async () => [...entries.keys()].map((url) => ({ url })),
    };
  };
  return {
    stores,
    api: {
      open: async (name: string) => open(name),
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    },
  };
}

const addressOf = (input: RequestInfo | URL) =>
  input instanceof Request ? input.url : String(input);
const { fetch: realFetch } = globalThis;
afterEach(() => {
  globalThis.fetch = realFetch;
  Reflect.deleteProperty(globalThis, "caches");
});

/** Runs workers with one Cache Storage, and with a server that may be gone. */
function browser(caches = storage()) {
  Object.assign(globalThis, { caches: caches.api });
  const requests: string[] = [];
  let served: Site | "silent" | undefined;
  globalThis.fetch = async (input, options) => {
    const path = addressOf(input).slice(home.length) || "index.html";
    requests.push((options?.cache ?? "page") + " " + path);
    if (served === "silent")
      await new Promise((_, reject) => {
        const wait = setTimeout(reject, 10_000);
        options?.signal?.addEventListener("abort", () => {
          clearTimeout(wait);
          reject(TypeError("aborted"));
        });
      });
    if (!served || served === "silent") throw TypeError("offline");
    const text =
      path === "files.json" ? JSON.stringify(list(served)) : served[path];
    return new Response(text, { status: text === undefined ? 404 : 200 });
  };
  function start() {
    const handlers = new Map<string, (event: object) => void>();
    const calls: string[] = [];
    const pages = [{}];
    const scope = {
      registration: { scope: home },
      clients: {
        claim: async () => void calls.push("claim"),
        matchAll: async () => pages,
      },
      skipWaiting: async () => void calls.push("skipWaiting"),
      addEventListener: (name: string, run: (event: object) => void) =>
        handlers.set(name, run),
    };
    Reflect.apply(install, undefined, [scope]);
    const wait = async (name: string, event: object) => {
      const jobs: Promise<unknown>[] = [];
      handlers.get(name)!({
        ...event,
        waitUntil: (job: Promise<unknown>) => jobs.push(job),
        respondWith: (job: Promise<unknown>) => jobs.push(job),
      });
      return Promise.all(jobs);
    };
    return {
      calls,
      pages,
      install: () => wait("install", {}),
      activate: () => wait("activate", {}),
      /** Asked by a page that runs a program and has loaded some files. */
      async save(program: string, ...loaded: string[]) {
        let left: unknown;
        const ports = [{ postMessage: (value: unknown) => (left = value) }];
        await wait("message", {
          data: {
            program: home + program,
            loaded: loaded.map((path) => home + path),
          },
          ports,
        });
        return left;
      },
      async read(path: string, range?: string) {
        const request = new Request(home + path, {
          headers: range ? { Range: range } : {},
        });
        const [response] = await wait("fetch", { request });
        assert.ok(response instanceof Response);
        return response.text();
      },
    };
  }
  return {
    ...caches,
    requests,
    start,
    serve: (site: Site | "silent" | undefined) => {
      served = site;
      requests.length = 0;
    },
  };
}

const first = {
  "one.js": "first program",
  "song.mp3": "la la",
  "room.jpg": "room",
  "index.html": "one",
};
const second = {
  "two.js": "second program",
  "song.mp3": "la la",
  "room.jpg": "new room",
  "index.html": "two",
};

await test("保存したファイルは通信せずに使い、通信がなくても遊べる", async () => {
  const { start, serve, requests } = browser();
  serve(first);
  const worker = start();
  assert.equal(await worker.read("room.jpg"), "room");
  assert.equal(await worker.save("one.js"), 0);
  assert.deepEqual(requests, [
    "page room.jpg",
    "no-cache files.json",
    "force-cache one.js",
    "force-cache song.mp3",
    "force-cache room.jpg",
    "force-cache index.html",
  ]);
  for (const site of [first, undefined]) {
    serve(site);
    // The browser ends an idle worker and starts it again.
    for (const next of [worker, start()]) {
      assert.equal(await next.read(""), "one");
      assert.equal(await next.read("song.mp3"), "la la");
      assert.equal(await next.read("song.mp3", "bytes=3-4"), "la");
    }
    assert.deepEqual(requests, ["no-cache index.html", "no-cache index.html"]);
  }
});

await test("新しい Service Worker は、開いているページが閉じるのを待たずに交代する", async () => {
  const worker = browser().start();
  await worker.install();
  await worker.activate();
  assert.deepEqual(worker.calls, ["skipWaiting", "claim"]);
});

await test("ページが読み込み済みのファイルを先に保存し、入口のページは最後に残す", async () => {
  const { start, serve, requests } = browser();
  serve(first);
  assert.equal(await start().save("one.js", "room.jpg", "index.html"), 0);
  assert.deepEqual(requests, [
    "no-cache files.json",
    "force-cache room.jpg",
    "force-cache one.js",
    "force-cache song.mp3",
    "force-cache index.html",
  ]);
});

await test("途中で切れた保存は、保存済みのファイルを取り直さずに続きから再開する", async () => {
  const { start, serve, requests, stores } = browser();
  serve(undefined);
  assert.equal(await start().save("one.js"), null);
  serve(first);
  const network = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    if (addressOf(input).endsWith("room.jpg")) throw TypeError("offline");
    return network(input, options);
  };
  assert.equal(await start().save("one.js"), null);
  globalThis.fetch = network;
  requests.length = 0;
  assert.equal(await start().save("one.js"), 0);
  assert.deepEqual(requests, [
    "no-cache files.json",
    "force-cache room.jpg",
    "force-cache index.html",
  ]);
  // The files and their list.
  assert.equal([...stores.values()][0].size, 5);
});

await test("保存済みの版があっても、開き直すとサーバーにある新しい版に替わる", async () => {
  const { start, serve, requests, stores } = browser();
  serve(first);
  const worker = start();
  await worker.save("one.js");
  serve(second);
  assert.equal(await worker.read(""), "two");
  for (const next of [worker, start()]) {
    assert.equal(await next.read("two.js"), "second program");
    assert.equal(await next.read("room.jpg"), "new room");
    assert.equal(await next.read("song.mp3"), "la la");
  }
  assert.deepEqual(requests, [
    "no-cache index.html",
    "no-cache files.json",
    "page two.js",
    "page room.jpg",
    "page two.js",
    "page room.jpg",
  ]);
  requests.length = 0;
  assert.equal(await worker.save("two.js"), 0);
  assert.deepEqual(requests, [
    "no-cache files.json",
    "force-cache two.js",
    "force-cache room.jpg",
    "force-cache index.html",
  ]);
  assert.equal([...stores.values()][0].size, 5);
  serve(undefined);
  assert.equal(await worker.read(""), "two");
  assert.equal(await worker.read("room.jpg"), "new room");
});

await test("前の版のページが開いている間は、前の版のファイルを消さない", async () => {
  const { start, serve } = browser();
  serve(first);
  const worker = start();
  await worker.save("one.js");
  serve(second);
  // The page on screen does not change until it is loaded again.
  assert.equal(await worker.save("one.js"), 0);
  assert.equal(await worker.read("room.jpg"), "room");
  assert.equal(await worker.read("one.js"), "first program");
  // One of two pages has been loaded again.
  worker.pages.push({});
  assert.equal(await worker.read(""), "two");
  assert.equal(await worker.save("two.js"), 0);
  assert.equal(await worker.read("room.jpg"), "new room");
  assert.equal(await worker.read("one.js"), "first program");
  worker.pages.pop();
  assert.equal(await worker.save("two.js"), 0);
  await assert.rejects(async () => {
    serve(undefined);
    await worker.read("one.js");
  });
});

await test("ページが3秒届かなければ、保存済みの版をそろえて返す", async () => {
  const { start, serve } = browser();
  serve(first);
  const worker = start();
  await worker.save("one.js");
  serve("silent");
  const started = performance.now();
  assert.equal(await worker.read(""), "one");
  assert.ok(performance.now() - started < 5000);
  assert.equal(await worker.read("room.jpg"), "room");
});

await test("新しい版の保存が終わる前に通信が切れても、前の版で遊べる", async () => {
  const { start, serve } = browser();
  serve(first);
  const worker = start();
  await worker.save("one.js");
  serve(second);
  await worker.read("");
  const network = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    if (addressOf(input).endsWith("index.html")) throw TypeError("offline");
    return network(input, options);
  };
  assert.equal(await worker.save("two.js", "room.jpg"), null);
  globalThis.fetch = network;
  serve(undefined);
  assert.equal(await worker.read(""), "one");
  assert.equal(await worker.read("one.js"), "first program");
  assert.equal(await worker.read("room.jpg"), "room");
});

await test("配信が切り替わる途中でページと一覧が食い違えば、保存済みの版を使う", async () => {
  const { start, serve } = browser();
  serve(first);
  const worker = start();
  await worker.save("one.js");
  serve(second);
  const network = globalThis.fetch;
  globalThis.fetch = async (input, options) =>
    addressOf(input).endsWith("files.json")
      ? new Response(JSON.stringify(list(first)))
      : network(input, options);
  assert.equal(await worker.read(""), "one");
  assert.equal(await worker.read("room.jpg"), "room");
  globalThis.fetch = network;
  assert.equal(await worker.read(""), "two");
});

await test("以前の形式で保存した版から、同じ内容のファイルを引き継ぐ", async () => {
  const { start, serve, requests, stores } = browser();
  const cache = "melslot-" + home + "-0123456789abcdef";
  stores.set(
    cache,
    new Map(
      Object.entries(first).map(([path, text]) => [
        home + path,
        new Response(text),
      ]),
    ),
  );
  serve(second);
  const worker = start();
  // The page of the old version stays until it is loaded again.
  assert.equal(await worker.read("one.js"), "first program");
  assert.equal(await worker.read(""), "two");
  assert.ok(stores.has(cache));
  requests.length = 0;
  assert.equal(await worker.save("two.js"), 0);
  assert.deepEqual(requests, [
    "no-cache files.json",
    "force-cache two.js",
    "force-cache room.jpg",
    "force-cache index.html",
  ]);
  assert.ok(!stores.has(cache));
});

await test("ブラウザが古い内容を返したファイルは、取り直して確かめる", async () => {
  const { start, serve, requests } = browser();
  serve(second);
  const network = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const response = await network(input, options);
    return options?.cache === "force-cache" ? new Response("stale") : response;
  };
  const worker = start();
  assert.equal(await worker.save("two.js"), 0);
  assert.equal(requests.length, 9);
  serve(undefined);
  assert.equal(await worker.read("room.jpg"), "new room");
});
