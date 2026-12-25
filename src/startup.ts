import { $ } from "./dom.ts";

declare global {
  /** From index.html. The standalone build has no files to wait for. */
  var stopStartupBar: (() => void) | undefined;
}

export const startupScreen = $("startupLoading");
/** Where the stylesheet asks for no motion, there is nothing to wait for. */
const played = () =>
  Promise.allSettled(
    startupScreen.getAnimations().map(({ finished }) => finished),
  );

/** Settles once the loading screen has been in sight for a moment. */
export const startupSeen = played;

/** Fills the bar as far as the game has come, from 0 to 100. */
export function fillStartup(percent: number) {
  startupScreen.classList.add("counting");
  startupScreen.style.setProperty("--progress", String(Math.floor(percent)));
  startupScreen.style.setProperty("--filled", String(percent));
}

/** After a load this short, in milliseconds, nobody has to wait for a jump. */
const brief = 1000;
const firstPaint = () =>
  performance.getEntriesByName("first-contentful-paint")[0]?.startTime ??
  performance.now();

/**
 * The two jump out of the picture, and the cabinet appears behind them. After a
 * brief load the picture only fades, and the cabinet can be played at once.
 */
export async function leaveStartup(began = firstPaint()) {
  globalThis.stopStartupBar?.();
  if (startupScreen.classList.contains("counting")) fillStartup(100);
  startupScreen.classList.toggle("brief", performance.now() - began < brief);
  startupScreen.classList.add("leaving");
  await played();
  startupScreen.remove();
}
