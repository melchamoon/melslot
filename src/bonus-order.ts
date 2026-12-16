import { clearStopLights } from "./controls.ts";
import { $ } from "./dom.ts";
import dial from "./bonus-order.svg?raw";
import "./styles/bonus-order.css";

// Keep each paint server local to its reel, including in the single-file build.
// Each plate is mounted once and moved back here after its glint.
const order = $("bonusOrder");
order.querySelectorAll("span").forEach((node, i) => {
  const svg = dial.trim().replaceAll("dial-", "order-" + i + "-");
  node.innerHTML = "<b></b>" + svg.replace(/>\s+</g, "><");
});

// The navigation group can be hidden on stop three while the last rim fades.
const trails = document.createElement("div");
trails.id = "orderTrails";
trails.setAttribute("aria-hidden", "true");
order.after(trails);
function clearOrderMotion() {
  delete order.dataset.motion;
  clearStopLights();
}
document.addEventListener("visibilitychange", clearOrderMotion);
$("panel").addEventListener("toggle", clearOrderMotion);
matchMedia("(prefers-reduced-motion: reduce)").addEventListener(
  "change",
  clearOrderMotion,
);
