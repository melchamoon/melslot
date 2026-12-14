import { debugBuild } from "./build.ts";

// Only the production build caches itself for offline play.
export function registerServiceWorker() {
  if (
    !import.meta.env.PROD ||
    debugBuild ||
    !("serviceWorker" in navigator) ||
    location.protocol === "file:"
  )
    return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* Play online when storage is restricted. */
    });
  });
}
