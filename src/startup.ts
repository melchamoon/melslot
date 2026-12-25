import { $ } from "./dom.ts";

export const startupScreen = $("startupLoading");
/** Where the stylesheet asks for no motion, there is nothing to wait for. */
const played = () =>
  Promise.allSettled(
    startupScreen.getAnimations().map(({ finished }) => finished),
  );

/** Settles once the loading screen has been in sight for a moment. */
export const startupSeen = played;

/** The two jump out of the picture, and the cabinet appears behind them. */
export async function leaveStartup() {
  startupScreen.classList.add("leaving");
  await played();
  startupScreen.remove();
}
