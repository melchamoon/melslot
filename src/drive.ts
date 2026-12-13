import { element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { currentLegend } from "./engine/legend.ts";

const drive = element("#drive");
const lights = element("#segments");
const total = element("#driveTotal");
const cabinet = element("main");
const motion = matchMedia("(prefers-reduced-motion:reduce)");
const keys = Array.from({ length: 7 }, () => {
  const note = document.createElement("i");
  lights.append(note);
  return note;
});
let round: number | null;
export function showDrive(s: GameState) {
  const enabled = currentLegend(s);
  drive.hidden = !enabled;
  cabinet.classList.toggle("legend", enabled);
  if (!enabled || !s.legend) {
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
