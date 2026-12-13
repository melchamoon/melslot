import dial from "./bonus-order.svg?raw";
import "./styles/bonus-order.css";

// Keep each paint server local to its reel, including in the single-file build.
// Only the active digit and palette change after mounting the three plates.
document.querySelectorAll("#bonusOrder > span").forEach((node, i) => {
  const svg = dial.trim().replaceAll("dial-", "order-" + i + "-");
  node.innerHTML = "<b></b>" + svg.replace(/>\s+</g, "><");
});
