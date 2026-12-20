import { mountRim } from "./st-rim.ts";
import { element } from "./dom.ts";
import { freezeArt } from "./freeze-art.ts";
import type { Plan } from "./freeze-plan.ts";
import "./styles/freeze.css";

export function freezeScreen(plan: Plan) {
  const canvas = document.createElement("canvas");
  const screen = document.createElement("div");
  screen.className = "freeze-screen";
  screen.append(canvas);
  let reflect: ReturnType<typeof mountRim>;
  let sweep: Animation | undefined;
  function setRim(color: Plan["color"]) {
    const levels = { blue: 1, green: 3, red: 4, rainbow: 5 };
    const next = String(levels[color]);
    if (screen.dataset.stLevel === next) return;
    const rising = Number(next) > Number(screen.dataset.stLevel ?? 0);
    screen.dataset.stLevel = next;
    sweep?.cancel();
    if (rising && !screen.closest("[data-calm]")) sweep = reflect();
  }
  const paint = freezeArt(canvas, plan);
  element(".lcd").append(screen);
  function lock(color: Plan["color"]) {
    if (!screen.hasAttribute("data-locked")) {
      screen.toggleAttribute("data-locked", true);
      screen.classList.add("st-rim-panel");
      reflect = mountRim(screen);
    }
    setRim(color);
  }
  function result() {
    screen.removeAttribute("data-locked");
    screen.dataset.result = plan.won ? "win" : "miss";
    if (plan.won) setRim("rainbow");
  }
  function remove() {
    sweep?.cancel();
    screen.remove();
  }
  return { screen, paint, lock, result, setRim, remove };
}
