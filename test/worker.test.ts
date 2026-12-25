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

const { fetch: realFetch } = globalThis;
afterEach(() => {
  globalThis.fetch = realFetch;
  Reflect.deleteProperty(globalThis, "caches");
});

/** Runs a worker for one version of the site, with a server that may be gone. */
function browser(caches = storage()) {
  Object.assign(globalThis, { caches: caches.api });
  const requests: string[] = [];
  let served: Site | undefined;
  globalThis.fetch = async (input, options) => {
    const url = input instanceof Request ? input.url : String(input);
    const path = url.slice(home.length) || "index.html";
    requests.push((options?.cache ?? "page") + " " + path);
    if (!served) throw TypeError("offline");
    const text = served[path];
    return new Response(text, { status: text === undefined ? 404 : 200 });
  };
  function start(site: Site) {
    const handlers = new Map<string, (event: object) => void>();
    const registration = {
      scope: home,
      installing: null as object | null,
      waiting: null as object | null,
    };
    const scope = {
      registration,
      clients: { claim: async () => {} },
      addEventListener: (name: string, run: (event: object) => void) =>
        handlers.set(name, run),
    };
    Reflect.apply(install, undefined, [scope, list(site)]);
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
      registration,
      activate: () => wait("activate", {}),
      async save(...loaded: string[]) {
        let left: unknown;
        const ports = [{ postMessage: (value: unknown) => (left = value) }];
        await wait("message", {
          data: loaded.map((path) => home + path),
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
    serve: (site: Site | undefined) => (served = site),
  };
}

const first = { "song.mp3": "la la", "room.jpg": "room", "index.html": "one" };
const second = { ...first, "room.jpg": "new room", "index.html": "two" };

await test("全部を保存し終えるまでは通信を優先し、終わると保存済みだけで動く", async () => {
  const { start, serve, requests } = browser();
  serve(first);
  const worker = start(first);
  await worker.activate();
  assert.equal(await worker.read("room.jpg"), "room");
  assert.equal(await worker.save(), 0);
  assert.deepEqual(requests.slice(1), [
    "force-cache song.mp3",
    "force-cache room.jpg",
    "force-cache index.html",
  ]);
  serve(undefined);
  requests.length = 0;
  assert.equal(await worker.read(""), "one");
  assert.equal(await worker.read("song.mp3"), "la la");
  assert.equal(await worker.read("song.mp3", "bytes=3-4"), "la");
  assert.deepEqual(requests, []);
});

await test("ページが読み込み済みのファイルを先に保存し、入口のページは最後に残す", async () => {
  const { start, serve, requests } = browser();
  serve(first);
  assert.equal(await start(first).save("room.jpg", "index.html"), 0);
  assert.deepEqual(requests, [
    "force-cache room.jpg",
    "force-cache song.mp3",
    "force-cache index.html",
  ]);
});

await test("途中で切れた保存は、保存済みのファイルを取り直さずに続きから再開する", async () => {
  const { start, serve, requests, ...rest } = browser();
  serve({ "song.mp3": "la la" });
  assert.equal(await start(first).save(), null);
  serve(first);
  requests.length = 0;
  // The browser has ended the worker in the meantime.
  const worker = start(first);
  assert.equal(await worker.save(), 0);
  assert.deepEqual(requests, [
    "force-cache room.jpg",
    "force-cache index.html",
  ]);
  assert.equal([...rest.stores.values()][0].size, 3);
});

await test("更新では変わったファイルだけを取得し、使い終えた版だけを消す", async () => {
  const { start, serve, requests, stores } = browser();
  serve(first);
  const old = start(first);
  await old.save();
  serve(second);
  requests.length = 0;
  const next = start(second);
  next.registration.waiting = {};
  assert.equal(await next.save(), 0);
  assert.deepEqual(requests, [
    "force-cache room.jpg",
    "force-cache index.html",
  ]);
  // The page on screen still belongs to the old version.
  serve(undefined);
  assert.equal(await old.read("room.jpg"), "room");
  assert.equal(await old.read(""), "one");
  next.registration.waiting = null;
  await next.activate();
  assert.equal(await next.read("room.jpg"), "new room");
  assert.equal([...stores.values()][0].size, 3);
});

await test("更新の保存が終わる前に通信が切れても、前の版で遊べる", async () => {
  const { start, serve } = browser();
  serve(first);
  await start(first).save();
  serve({ ...second, "index.html": "three" });
  const next = start(second);
  // The server has moved on once more, so this version can never be whole.
  assert.equal(await next.save(), null);
  await next.activate();
  serve(undefined);
  assert.equal(await next.read(""), "one");
  assert.equal(await next.read("song.mp3"), "la la");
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
  const worker = start(second);
  await worker.activate();
  assert.ok(stores.has(cache));
  assert.equal(await worker.save(), 0);
  assert.deepEqual(requests, [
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
  const worker = start(second);
  assert.equal(await worker.save(), 0);
  assert.equal(requests.length, 6);
  serve(undefined);
  assert.equal(await worker.read("room.jpg"), "new room");
});
