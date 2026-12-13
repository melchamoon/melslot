// cacheName, prefix and files are injected by build-cache.js
const urls = new Set(
  files.map((file) => new URL(file, self.registration.scope).href),
);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          files.map(
            (file) =>
              new Request(new URL(file, self.registration.scope), {
                cache: "reload",
              }),
          ),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
async function respond(request, url) {
  const cache = await caches.open(cacheName);
  const response = await cache.match(url);
  if (!response) return fetch(request);
  // Safari requests video metadata and frames in separate byte ranges.
  const range = request.headers.get("Range");
  if (!range) return response;
  const match = range.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return fetch(request);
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
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestURL = new URL(event.request.url);
  if (event.request.mode === "navigate") requestURL.search = "";
  const url =
    requestURL.href === self.registration.scope
      ? new URL("index.html", self.registration.scope).href
      : requestURL.href;
  if (urls.has(url)) event.respondWith(respond(event.request, url));
});
