import type { Page } from "@playwright/test";

declare global {
  interface Window {
    heard: string[];
  }
}

// Runs inside the test page before its scripts. Every buffer start is
// recorded by its length, so two outcomes can be compared by ear.
export function listenForBuffers() {
  window.heard = [];
  const nodes = AudioBufferSourceNode.prototype;
  nodes.start = new Proxy(Reflect.get(nodes, "start"), {
    apply(start, source: AudioBufferSourceNode, args: number[]) {
      const ms = Math.round((source.buffer?.duration ?? 0) * 1000);
      window.heard.push(ms + (source.loop ? " loop" : ""));
      return Reflect.apply(start, source, args);
    },
  });
}

// Everything a player could see, and the sounds started since the last
// print. CSS animations run on real time even under a paused test clock,
// so an animated element is compared by its animations, not their phase.
export function screenPrint(page: Page) {
  return page.evaluate(() => {
    const seen: string[] = [];
    for (const el of document.body.querySelectorAll("*")) {
      if (el.closest("#debugPanel")) continue;
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (!box.width && !box.height) continue;
      if (style.display === "none" || style.visibility === "hidden") continue;
      // Where a reel stops depends on the moment of the key press. Its
      // payline marks are still compared.
      const reel = !!el.closest(".reel");
      // The BAR caption is part of the symbol, just like its image.
      if (reel && el.matches(".bar-label")) continue;
      const cabinetControl = el.id === "lowerPanel" || el.id === "lever";
      // The print canvas copies the source symbol’s pixel dimensions.
      const print = reel && el.matches("canvas.lit-print");
      const attrs = Array.from(el.attributes)
        .filter((a) => !print || !["width", "height"].includes(a.name))
        .filter(
          (a) =>
            !cabinetControl || !["data-action", "aria-label"].includes(a.name),
        )
        .filter(
          (a) =>
            !reel || !["data-id", "data-symbol", "src", "alt"].includes(a.name),
        )
        .map((a) => a.name + "=" + a.value);
      const moving = el
        .getAnimations()
        .map((a) =>
          a instanceof CSSAnimation
            ? a.animationName
            : a instanceof CSSTransition
              ? a.transitionProperty
              : a.id,
        );
      const text = Array.from(el.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent!.trim())
        .join("");
      seen.push(
        [
          el.tagName,
          ...attrs,
          text && "text=" + text,
          moving.length
            ? "moving=" + moving.join(",")
            : Number(style.opacity) > 0.01
              ? "shown"
              : "clear",
          "bg=" + style.backgroundImage,
        ].join(" "),
      );
    }
    return { seen, heard: window.heard.splice(0) };
  });
}
