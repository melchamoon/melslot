import { holdMedals } from "../cabinet-readout.ts";

// The first spin already credited the award. Reveal the live readout on
// arrival so later payouts and any other gains are included exactly once.
export function returnToBonus(
  screen: HTMLElement,
  last: HTMLCanvasElement,
  tag: HTMLCanvasElement,
  medals: boolean,
) {
  const layer = document.createElement("div");
  layer.id = "shopReturn";
  layer.setAttribute("aria-hidden", "true");
  last.removeAttribute("id");
  layer.append(last);
  screen.append(layer);
  const calm =
    screen.closest("[data-calm]") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fade = last.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: calm ? 180 : 320,
    fill: "forwards",
  });
  const target = screen.querySelector<HTMLElement>(
    medals ? "#count .medal-digits" : "#points.full b",
  );
  if (calm || !target) {
    fade.onfinish = () => layer.remove();
    return () => layer.remove();
  }

  const bounds = layer.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const x = to.left + to.width / 2 - bounds.left;
  const y = to.top + to.height / 2 - bounds.top;
  const light = document.createElement("div");
  layer.append(light, tag);
  light.animate(
    [{ opacity: 0 }, { opacity: 0.94, offset: 0.36 }, { opacity: 0 }],
    420,
  );

  // Match the final price tag's position and tilt in the 1600 × 900 film.
  const start = "translate(80cqw,49.35cqw) rotate(-0.055rad)";
  const arrival = 720;
  const flight = tag.animate(
    [
      { transform: start, opacity: 0 },
      { transform: start, opacity: 1, offset: 0.17, easing: "ease-out" },
      {
        transform: "translate(53cqw,34cqw) scale(1.18)",
        offset: 0.53,
        easing: "ease-in",
      },
      {
        transform: "translate(53cqw,34cqw) scale(1.13)",
        offset: 0.68,
        easing: "ease-in",
      },
      { transform: `translate(${x}px,${y}px) scale(.22)`, opacity: 1 },
    ],
    { duration: arrival },
  );
  // As in DUAL BONUS, keep only the flying medals out of LAST.
  let pending = medals;
  if (pending) holdMedals(500);
  function land() {
    if (pending) holdMedals(0);
    pending = false;
  }
  flight.onfinish = land;
  const pop = target.animate(
    [
      { opacity: medals ? 1 : 0, scale: 1 },
      { opacity: 1, scale: 1.24, offset: 0.26 },
      { opacity: 1, scale: 1 },
    ],
    { duration: 340, delay: arrival, fill: "backwards" },
  );
  const glow = document.createElement("div");
  glow.style.left = x + "px";
  glow.style.top = y + "px";
  layer.append(glow);
  const flash = glow.animate(
    [
      { opacity: 0, scale: 0.35 },
      { opacity: 1, scale: 0.65, offset: 0.22 },
      { opacity: 0, scale: 1.2 },
    ],
    { duration: 440, delay: arrival - 100 },
  );
  flash.onfinish = () => layer.remove();
  return () => {
    land();
    pop.cancel();
    layer.remove();
  };
}
