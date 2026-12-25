import { element } from "./dom.ts";

/** A fast line is through before anybody would read it. */
const patience = 1000;

/** Says how much of the sounds has arrived, without getting in the way of play. */
export function openMeter(read: () => number | undefined) {
  const born = performance.now();
  let meter: HTMLElement | undefined;
  let shown = 0;
  const hide = () => {
    meter?.remove();
    meter = undefined;
  };
  const timer = setInterval(() => {
    if (performance.now() - born < patience) return;
    const part = read();
    if (part === undefined) return hide();
    // A file that starts over must not take the figure back.
    shown = Math.max(shown, Math.floor(part * 100));
    if (!meter) {
      meter = document.createElement("div");
      meter.id = "soundMeter";
      meter.setAttribute("role", "progressbar");
      meter.setAttribute("aria-label", "音をロード中");
      element("main").append(meter);
    }
    meter.textContent = "音をロード中 " + shown + "%";
    meter.setAttribute("aria-valuenow", String(shown));
    meter.style.setProperty("--loaded", shown + "%");
  }, 250);
  return () => {
    clearInterval(timer);
    hide();
  };
}
