import { $, element } from "./dom.ts";
import { shrineFiles } from "./scene-files.ts";
import { scenePicture } from "./scene-loading.ts";
import markup from "./shrine.html?raw";
import "./styles/shrine.css";

export const shrine = document.createElement("dialog");
shrine.id = "shrine";
shrine.setAttribute("aria-label", "めるちゃも神社");
shrine.oncancel = (event) => event.preventDefault();

// The same petals on reload, independent of both the draw and the dialogue.
function decorate() {
  shrine.innerHTML = markup;
  for (const [name, path] of Object.entries(shrineFiles.pictures)) {
    const slot = element(HTMLImageElement, "#shrine ." + name);
    const image = scenePicture(path);
    image.alt = slot.alt;
    image.className = name;
    slot.replaceWith(image);
  }
  const dust = element(".dust", shrine);
  let seed = 478;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 56; n++) {
    const i = document.createElement("i");
    const petal = n % 3 === 0;
    if (petal) i.className = "petal";
    const x = n % 2 ? random() * 24 : 76 + random() * 24;
    i.style.setProperty("--x", x + "%");
    i.style.setProperty("--y", random() * 98 + "%");
    i.style.setProperty(
      "--w",
      (petal ? 2 + random() * 3 : 0.35 + random() * 1.2) + "cqw",
    );
    i.style.setProperty("--r", random() * 360 + "deg");
    i.style.setProperty("--d", random() * -8 + "s");
    dust.append(i);
  }
}

export async function prepareShrine() {
  if (!shrine.isConnected) {
    $("cabinet").append(shrine);
    decorate();
  }
  await Promise.allSettled(
    [...shrine.querySelectorAll("img")].map((image) => image.decode()),
  );
}

// A preview has no commit callback and never touches the player's wager.
export function showShrine(
  gift = false,
  commit?: (step: "gift" | "blessed") => boolean,
  animate = true,
) {
  if (!shrine.isConnected) void prepareShrine();
  const pray = element(HTMLButtonElement, "#shrine-pray");
  const back = element(HTMLButtonElement, "#shrine-back");
  function display(prayed: boolean, flash = false) {
    shrine.toggleAttribute("data-gift", prayed);
    shrine.toggleAttribute("data-flash", flash);
    pray.disabled = prayed;
    pray.setAttribute("aria-hidden", String(prayed));
    element(".name", shrine).setAttribute("aria-hidden", String(prayed));
    element(".gift", shrine).inert = !prayed;
    back.disabled = !prayed;
    if (!shrine.open) shrine.showModal();
    (prayed ? back : pray).focus({ preventScroll: true });
  }
  pray.onclick = () => {
    if (!commit || commit("gift")) display(true, true);
  };
  back.onclick = () => {
    if (!commit || commit("blessed")) shrine.close();
  };
  display(gift);
  if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    element(".panel", shrine).animate(
      [
        { opacity: 0, transform: "translateY(5%) scale(.95)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 520, easing: "ease-out" },
    );
}
