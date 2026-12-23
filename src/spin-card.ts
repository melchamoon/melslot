import type { GameState, Spin } from "./engine/types.ts";
import { clearCard } from "./title-card.ts";

export function spinCard() {
  let active:
    | {
        node: HTMLElement;
        spin: Spin;
        expires: ReturnType<typeof setTimeout>;
        release?: () => void;
      }
    | undefined;

  function dismiss() {
    if (!active) return;
    const { node, expires, release } = active;
    active = undefined;
    clearTimeout(expires);
    clearCard(node);
    // The card can end during a redraw. Resume after that redraw returns.
    if (release) queueMicrotask(release);
  }

  return {
    get holdingReels() {
      return !!active?.release;
    },
    mount(
      root: HTMLElement,
      node: HTMLElement,
      spin: Spin,
      ms: number,
      release?: () => void,
    ) {
      dismiss();
      root.append(node);
      active = { node, spin, expires: setTimeout(dismiss, ms), release };
    },
    sync(spin: GameState["spin"], covered: boolean) {
      if (active && (covered || active.spin !== spin)) dismiss();
    },
  };
}
