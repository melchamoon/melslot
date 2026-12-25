import { lean } from "./pace.ts";

/**
 * Behind a moving band, every lamp takes several full passes of the graphics
 * chip. A chip that is short of time gets lamps that brighten in turn instead.
 * Both look the same at the start of a round, so nothing jumps there.
 */
export function easeLamps(cabinet: HTMLElement, housing: HTMLElement) {
  const settle = () => cabinet.toggleAttribute("data-lean", lean());
  settle();
  housing.addEventListener("animationiteration", ({ animationName }) => {
    if (/^lamp-(wave|breath-)/.test(animationName)) settle();
  });
}
