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
  const register = () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* Play online when storage is restricted. */
    });
  };
  // The cabinet may finish loading its fonts after the load event has fired.
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
