import { $, element } from "./dom.ts";
import { playAdditionSound, playSample, stopSample } from "./audio.ts";
import { gainIntroSeconds } from "./sample-bank.ts";
import { applySkill } from "./engine/gifts.ts";
import type { GameState, Gift } from "./engine/types.ts";
import { parts, skillParts } from "./engine/skills.ts";
import { level } from "./engine/rush.ts";
import { letterMark } from "./letter-marks.ts";
import { chest } from "./gift-chest.ts";
import { symbolSource } from "./symbols.ts";

function lampImage(part: number) {
  const image = new Image();
  image.src = symbolSource(skillParts[part].symbol);
  image.alt = "";
  return image;
}
const lamps = [...$("skills").querySelectorAll<HTMLElement>("[data-part]")];
for (let i = 0; i < skillParts.length; i++) {
  lamps[i].replaceChildren(lampImage(i));
}
lamps[skillParts.length].replaceChildren(letterMark("W"));
export function paintSkills(skills: GameState) {
  for (let i = 0; i < lamps.length; i++) {
    const value =
      i < skillParts.length ? level(skills, i) : skills.doubleNext ? 2 : 0;
    const el = lamps[i];
    if (el.dataset.level !== String(value)) {
      el.dataset.level = String(value);
      const label =
        i < skillParts.length
          ? parts[i] + " Lv." + value
          : skills.doubleNext
            ? "次回ダブル以上"
            : "ダブル消灯";
      el.setAttribute("aria-label", label);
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
function absorbSkill(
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

export function revealGifts(
  gifts: Gift[],
  delay: number,
  preview: GameState,
  land: () => void,
) {
  const stage = document.createElement("div");
  stage.id = "giftReveal";
  stage.setAttribute("role", "status");
  stage.style.setProperty("--gift-delay", delay + "ms");
  $("gifts").style.setProperty("--gift-delay", delay + "ms");
  stage.style.setProperty("--zoom", zoom + "ms");
  stage.style.setProperty("--open-lid", delay + openLid + "ms");
  stage.style.setProperty("--duration", openingDuration + "ms");
  stage.style.setProperty("--emerge", delay + emerge + "ms");
  stage.style.setProperty("--flight", flight + "ms");
  const meter = $("points");
  const prizes = new Map<HTMLElement, HTMLElement>();
  for (const [i, { tone, reward }] of gifts.entries()) {
    const item = document.createElement("div");
    item.dataset.tone = tone;
    item.style.setProperty(
      "--offset",
      (i - (gifts.length - 1) / 2) * 30 + "cqw",
    );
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
      prizes.set(prize, element("b", meter));
    } else {
      // Project in opening order, including a duplicate V that becomes W.
      const skill = applySkill(preview, reward);
      const part = skill.kind === "double" ? skillParts.length : skill.part;
      const lamp = lamps[part];
      prize.append(lamp.firstElementChild!.cloneNode(true));
      prize.style.setProperty(
        "--light",
        getComputedStyle(lamp).getPropertyValue("--light"),
      );
      prize.toggleAttribute(
        "data-v",
        skill.kind === "lamp" && skill.level === 2,
      );
      prize.setAttribute(
        "aria-label",
        skill.kind === "double"
          ? "次回ダブル以上"
          : parts[part] + " Lv." + skill.level,
      );
      prizes.set(prize, lamp);
    }
    item.append(prize);
  }
  meter.after(stage);
  let introStarted = false;
  const sound = window.setTimeout(
    () => {
      if (prizes.size) {
        // Wait until the lamp row has finished its scene entrance.
        // Measure the untransformed chest slot, so a scaled cabinet keeps its aim.
        for (const [prize, target] of prizes) {
          const slot = prize.parentElement!;
          const from = slot.getBoundingClientRect();
          const to = target.getBoundingClientRect();
          const unit = from.width / 30;
          const dx =
            (to.left + to.width / 2 - from.left - from.width / 2) / unit;
          const dy =
            (to.top + to.height / 2 - from.top - from.height / 2) / unit;
          if (target.parentElement === meter) {
            slot.style.setProperty("--dx", dx + "cqw");
            slot.style.setProperty("--dy", dy + "cqw");
          } else if (!stage.closest("[data-calm]")) {
            absorbSkill(prize, dx, dy, to.width / (unit * 12));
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
      for (const target of prizes.values()) target.dataset.received = "";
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
      for (const target of prizes.values()) delete target.dataset.received;
      stage.remove();
    },
  };
}
