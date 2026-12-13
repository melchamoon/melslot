import { currentLegend } from "./engine/legend.ts";

const drive = document.querySelector("#drive");
const lights = document.querySelector("#segments");
const total = document.querySelector("#driveTotal");
const cabinet = document.querySelector("main");
const motion = matchMedia("(prefers-reduced-motion:reduce)");
const keys = Array.from({ length: 7 }, () => {
  const note = document.createElement("i");
  lights.append(note);
  return note;
});
let round;
export function showDrive(s) {
  const enabled = currentLegend(s);
  drive.hidden = !enabled;
  cabinet.classList.toggle("legend", enabled);
  if (!enabled) {
    round = null;
    return;
  }
  const { value, total: amount, gains } = s.legend;
  const count = s.mode === "legend" ? 7 - s.left : 7;
  for (const [i, note] of keys.entries()) {
    note.className = i < count ? "clear" : i === count ? "active" : "";
  }
  lights.setAttribute("aria-label", count + " / 7");
  total.textContent = amount.toLocaleString("ja-JP") + " 枚";
  if (gains !== round) {
    round = gains;
    if (!s.spin && value && s.moviesMode !== "off" && !motion.matches) {
      total.animate([{ transform: "scale(1.35)" }, { transform: "scale(1)" }], {
        duration: 250,
        easing: "ease-out",
      });
      if (value >= 300)
        cabinet.animate(
          [
            { boxShadow: "0 0 9cqw #ffd22c,0 0 4cqw #ff304b" },
            { boxShadow: "0 0 0 transparent" },
          ],
          { duration: 850 },
        );
    }
  }
}
