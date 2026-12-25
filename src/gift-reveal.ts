import { $, element } from "./dom.ts";
import { playAdditionSound, playSample, stopSample } from "./audio.ts";
import { gainIntroSeconds } from "./sample-bank.ts";
import { applyStLamp } from "./engine/gifts.ts";
import type { GameState, Gift } from "./engine/types.ts";
import { stLampParts } from "./engine/st-lamps.ts";
import { level } from "./engine/rush.ts";
import { drawLamp } from "./gift-lamp.ts";
import { chest } from "./gift-chest.ts";

const lamps = [...$("stLamps").querySelectorAll<HTMLElement>("[data-part]")];
export function paintStLamps(stLamps: GameState, fresh = true) {
  for (let i = 0; i < lamps.length; i++) {
    const value =
      i < stLampParts.length ? level(stLamps, i) : stLamps.doubleNext ? 2 : 0;
    const el = lamps[i];
    const animate = fresh && !el.closest("[hidden], [data-calm]");
    if (el.dataset.level !== String(value)) {
      drawLamp(el, i, value);
      const shield = el.querySelector(".gift-shield");
      if (shield && animate) {
        shield.setAttribute("data-appear", "");
        shield.addEventListener(
          "animationend",
          () => shield.removeAttribute("data-appear"),
          { once: true },
        );
      }
    } else if (!animate) {
      el.querySelector(".gift-shield")?.removeAttribute("data-appear");
    }
  }
}
const zoom = 380;
const openLid = zoom + 330;
const emerge = openLid + 130;
const flight = 870;
export const openingDuration = emerge + flight + 320;
// Build the whole transform after measuring the destination. Even a chest
// directly above its lamp takes a visible detour to the left.
function absorbStLamp(
  prize: HTMLElement,
  dx: number,
  dy: number,
  scale: number,
) {
  const pose = (x: number, y: number, size: number) =>
    `translate(${x}cqw, ${y}cqw) scale(${size})`;
  const path: Keyframe[] = [
    { offset: 0, transform: pose(0, 1, 0.15), opacity: 0, easing: "ease-out" },
    { offset: 0.28, transform: pose(0, -15, 1.1), opacity: 1 },
  ];
  const bend = Math.max(0, 12 + Math.min(0, dx));
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const t = u * u * (3 - 2 * u);
    const x = dx * t * (2 - t) - bend * 4 * t * (1 - t);
    const y = -14 + (dy + 14) * t * t;
    path.push({
      offset: 0.38 + 0.5 * u,
      transform: pose(x, y, 1 - (1 - scale) * t * t),
      opacity: 1,
    });
  }
  path.push({ offset: 1, transform: pose(dx, dy, 0.09), opacity: 1 });
  const delay = gainIntroSeconds * 1000;
  prize.animate(path, { duration: flight, delay, fill: "both" });
  for (const lag of [35, 70, 105]) {
    const mote = document.createElement("i");
    mote.className = "gift-mote";
    prize.before(mote);
    mote.animate(
      path.map(({ offset, transform }) => ({
        offset,
        transform,
        opacity: offset && offset >= 0.56 && offset < 1 ? 0.9 : 0,
      })),
      { duration: flight, delay: delay + lag, fill: "both" },
    );
  }
}

/** Each chest leaves the ring at its own time, and all of them open together. */
export function revealGifts(
  gifts: Gift[],
  launches: number[],
  preview: GameState,
  land: () => void,
) {
  const first = launches[0];
  const delay = launches[launches.length - 1];
  const end = delay + openingDuration;
  const veil = document.createElement("div");
  veil.id = "giftVeil";
  veil.style.setProperty("--first", first + "ms");
  veil.style.setProperty("--opening", end - first + "ms");
  const stage = document.createElement("div");
  stage.id = "giftReveal";
  stage.setAttribute("role", "status");
  stage.style.setProperty("--zoom", zoom + "ms");
  stage.style.setProperty("--open-lid", delay + openLid + "ms");
  stage.style.setProperty("--leave", end - 300 + "ms");
  stage.style.setProperty("--emerge", delay + emerge + "ms");
  stage.style.setProperty("--flight", flight + "ms");
  const meter = $("points");
  // The ring may be full by the time the prize gets there.
  const ring = () =>
    meter.classList.contains("full") ? element("b", meter) : $("gifts");
  const prizes = new Map<HTMLElement, () => HTMLElement>();
  const received: HTMLElement[] = [];
  for (const [i, { tone, reward }] of gifts.entries()) {
    const item = document.createElement("div");
    item.dataset.tone = tone;
    item.style.setProperty(
      "--offset",
      (i - (gifts.length - 1) / 2) * 30 + "cqw",
    );
    item.style.setProperty("--launch", launches[i] + "ms");
    item.innerHTML = chest(tone);
    stage.append(item);
    if (!reward) {
      item.setAttribute("aria-label", "空の宝箱");
      const smoke = document.createElement("span");
      smoke.className = "gift-smoke";
      for (let j = 0; j < 6; j++) smoke.append(document.createElement("i"));
      item.append(smoke);
      continue;
    }
    const prize = document.createElement("span");
    prize.className = "gift-icon";
    prize.setAttribute("role", "img");
    if (reward === "max") {
      prize.textContent = "MAX";
      prize.setAttribute("aria-label", "ライブポイント満タン");
      prizes.set(prize, ring);
    } else {
      // Project in opening order, including a duplicate V that becomes W.
      const stLamp = applyStLamp(preview, reward);
      const part = stLamp.kind === "double" ? stLampParts.length : stLamp.part;
      const lamp = lamps[part];
      drawLamp(prize, part, stLamp.kind === "double" ? 2 : stLamp.level);
      prizes.set(prize, () => lamp);
    }
    item.append(prize);
  }
  meter.dataset.opening = "";
  meter.before(veil);
  meter.after(stage);
  let introStarted = false;
  const sound = window.setTimeout(
    () => {
      if (prizes.size) {
        // Wait until the lamp row has finished its scene entrance.
        // Measure the untransformed chest slot, so a scaled cabinet keeps its aim.
        for (const [prize, destination] of prizes) {
          const target = destination();
          const slot = prize.parentElement!;
          const from = slot.getBoundingClientRect();
          const to = target.getBoundingClientRect();
          const unit = from.width / 30;
          const dx =
            (to.left + to.width / 2 - from.left - from.width / 2) / unit;
          const dy =
            (to.top + to.height / 2 - from.top - from.height / 2) / unit;
          if (destination === ring) {
            slot.style.setProperty("--dx", dx + "cqw");
            slot.style.setProperty("--dy", dy + "cqw");
          } else if (!stage.closest("[data-calm]")) {
            absorbStLamp(prize, dx, dy, to.width / (unit * 12));
          }
        }
        introStarted = true;
        playAdditionSound("overlayResultSmallA");
      } else playSample("giftMiss");
    },
    delay + emerge - (prizes.size ? gainIntroSeconds * 1000 : 0),
  );
  const arrival = window.setTimeout(
    () => {
      land();
      stage.dataset.landed = "";
      for (const destination of prizes.values()) {
        const target = destination();
        target.dataset.received = "";
        received.push(target);
      }
    },
    delay + emerge + flight,
  );
  return {
    remove() {
      clearTimeout(sound);
      clearTimeout(arrival);
      if (introStarted && !stage.hasAttribute("data-landed")) {
        stopSample("overlayResultSmallA");
        stopSample("overlayIntroAHalf");
      }
      for (const target of received) delete target.dataset.received;
      delete meter.dataset.opening;
      veil.remove();
      stage.remove();
    },
  };
}
