/// <reference lib="webworker" />
// The build emits this function as a classic service worker. Keep all
// runtime dependencies inside its body or pass them as arguments.
export function install(
  scope: ServiceWorkerGlobalScope,
  /** Every file with its SHA-256, in the order to save them. The page is last. */
  files: [path: string, hash: string][],
) {
  const base = scope.registration.scope;
  const prefix = "melslot-" + base + "-";
  const storeName = prefix + "files";
  const hashes = new Map(
    files.map(([path, hash]) => [new URL(path, base).href, hash]),
  );
  // One store holds the files of every version. An update adds only what has
  // changed, and an interrupted one goes on where it stopped.
  const keyOf = (url: string) => url + "?" + hashes.get(url);
  const page = new URL("index.html", base).href;
  const roundMs = 20000;

  let whole = false;
  async function saved() {
    const store = await caches.open(storeName);
    whole ||= !!(await store.match(keyOf(page)));
    return whole;
  }

  async function verified(response: Response, hash: string | undefined) {
    const data = await response.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", data);
    const found = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    if (found !== hash) return undefined;
    // The body is already unpacked, so its other headers no longer apply.
    const type = response.headers.get("Content-Type") ?? "";
    return new Response(data, { headers: { "Content-Type": type } });
  }

  /** A copy that an earlier version has saved, whatever its content. */
  async function earlier(url: string) {
    for (const name of await caches.keys()) {
      if (!name.startsWith(prefix)) continue;
      const cache = await caches.open(name);
      const copy = await cache.match(url, { ignoreSearch: true });
      if (copy) return copy;
    }
    return undefined;
  }

  async function obtain(url: string) {
    const hash = hashes.get(url);
    const copy = await earlier(url);
    const kept = copy && (await verified(copy, hash));
    if (kept) return kept;
    // The page has just loaded many of the files. Take those from the browser's
    // own cache, unless they belong to another version.
    for (const cache of ["force-cache", "reload"] as const) {
      const response = await fetch(url, { cache, priority: "low" });
      const fresh = response.ok && (await verified(response, hash));
      if (fresh) return fresh;
    }
    throw Error("Another version is being served: " + url);
  }

  /** Once this version is whole and in use, nothing needs the older ones. */
  async function tidy() {
    const { installing, waiting } = scope.registration;
    if (installing || waiting) return;
    for (const name of await caches.keys())
      if (name.startsWith(prefix) && name !== storeName)
        await caches.delete(name);
    const store = await caches.open(storeName);
    const keys = new Set(Array.from(hashes.keys(), keyOf));
    for (const request of await store.keys())
      if (!keys.has(request.url)) await store.delete(request);
  }

  /** Saves files for a while and counts those that are left. */
  async function save(loaded: string[]) {
    const until = Date.now() + roundMs;
    const store = await caches.open(storeName);
    const kept = new Set((await store.keys()).map(({ url }) => url));
    // What the page has loaded costs nothing until the browser drops it.
    const turn = (url: string) =>
      url === page ? 2 : loaded.includes(url) ? 0 : 1;
    const missing = [...hashes.keys()]
      .filter((url) => !kept.has(keyOf(url)))
      .sort((a, b) => turn(a) - turn(b));
    let left = missing.length;
    for (const url of missing) {
      if (Date.now() > until) return left;
      await store.put(keyOf(url), await obtain(url));
      left--;
    }
    await tidy();
    return left;
  }

  let saving: Promise<number | null> | undefined;
  scope.addEventListener("message", (event) => {
    // Two pages share one round.
    saving ??= save(event.data)
      .catch(() => null)
      .finally(() => (saving = undefined));
    const [port] = event.ports;
    event.waitUntil(saving.then((left) => port.postMessage(left)));
  });
  scope.addEventListener("activate", (event) => {
    event.waitUntil(
      (async () => {
        if (await saved()) await tidy();
        await scope.clients.claim();
      })(),
    );
  });

  // Safari requests video metadata and frames in separate byte ranges.
  async function part(response: Response, range: string) {
    const match = range.match(/^bytes=(\d*)-(\d*)$/);
    if (!match) return response;
    const blob = await response.blob();
    const from = match[1]
      ? Number(match[1])
      : Math.max(0, blob.size - Number(match[2]));
    const to =
      match[1] && match[2]
        ? Math.min(Number(match[2]), blob.size - 1)
        : blob.size - 1;
    if (from > to || from >= blob.size)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + blob.size },
      });
    return new Response(blob.slice(from, to + 1), {
      status: 206,
      headers: {
        "Content-Type": blob.type,
        "Accept-Ranges": "bytes",
        "Content-Length": String(to - from + 1),
        "Content-Range": "bytes " + from + "-" + to + "/" + blob.size,
      },
    });
  }
  async function respond(request: Request, url: string) {
    const range = request.headers.get("Range");
    const answer = (copy: Response) => (range ? part(copy, range) : copy);
    const store = await caches.open(storeName);
    if (await saved()) {
      const copy = await store.match(keyOf(url));
      return copy ? answer(copy) : fetch(request);
    }
    // Until this version is whole, the server knows best which files belong
    // together. Without a connection, an earlier version can still be played.
    try {
      return await fetch(request);
    } catch (error) {
      const copy = (await store.match(keyOf(url))) ?? (await earlier(url));
      if (copy) return answer(copy);
      throw error;
    }
  }
  scope.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;
    const url = new URL(event.request.url);
    if (event.request.mode === "navigate") url.search = "";
    if (!url.href.startsWith(base)) return;
    event.respondWith(
      respond(event.request, url.href === base ? page : url.href),
    );
  });
}
