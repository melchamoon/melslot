import { debugBuild } from "./build.ts";

/**
 * Asks a worker to save what it still lacks, beginning with the files that this
 * page has loaded. It answers with the number of files left, or with nothing
 * when it cannot go on. From the program, it knows the version of this page.
 */
function save(worker: ServiceWorker) {
  return new Promise<number | null>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }: MessageEvent<number | null>) => resolve(data);
    const loaded = performance.getEntriesByType("resource");
    worker.postMessage(
      { program: import.meta.url, loaded: loaded.map(({ name }) => name) },
      [port2],
    );
  });
}

// A browser ends a worker that is busy for minutes. Many short turns save the
// whole game even over a slow line, and closing the page only pauses them.
async function saveGame(worker: ServiceWorker) {
  if (worker.state === "installing")
    await new Promise((resolve) => {
      worker.addEventListener("statechange", resolve, { once: true });
    });
  let left: number | null = 1;
  while (left && worker.state !== "redundant") left = await save(worker);
  if (left === null)
    window.addEventListener("online", () => void saveGame(worker), {
      once: true,
    });
}

/** Keeps the whole game on the device, for play without a connection. */
export async function registerServiceWorker() {
  // Only the production build saves itself.
  if (
    !import.meta.env.PROD ||
    debugBuild ||
    !("serviceWorker" in navigator) ||
    location.protocol === "file:"
  )
    return;
  try {
    const registration = await navigator.serviceWorker.register("./sw.js");
    registration.addEventListener("updatefound", () => {
      if (registration.installing) void saveGame(registration.installing);
    });
    const { installing, waiting, active } = registration;
    const worker = installing ?? waiting ?? active;
    if (worker) await saveGame(worker);
  } catch {
    /* Play online when storage is restricted. */
  }
}
