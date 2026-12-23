// During a SKY stage a reel stops when the finger comes down, not when it
// leaves. The answer to the third stop waits for as long as it stays down.
const keys = new Set(["1", "2", "3", " "]);
// A release can get lost, for example to a system gesture.
const longest = 8000;
const down = new Map<string, number>();

export function pressed() {
  const now = performance.now();
  return [...down.values()].some((since) => now - since < longest);
}

export function bindPress(
  /** The elements that stop each reel. */
  targets: readonly (readonly HTMLElement[])[],
  /** Keeps the pointer. The button is disabled by its own stop. */
  holder: HTMLElement,
  active: () => boolean,
  halt: (reel: number) => void,
) {
  const lift = (event: PointerEvent) => down.delete("p" + event.pointerId);
  for (const [reel, elements] of targets.entries())
    for (const element of elements) {
      element.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || !active()) return;
        down.set("p" + event.pointerId, performance.now());
        try {
          holder.setPointerCapture(event.pointerId);
        } catch {
          // The pointer has already gone.
          lift(event);
        }
        halt(reel);
      });
      // A long press asks for the answer, not for the menu of the picture.
      element.addEventListener("contextmenu", (event) => {
        if (down.size || active()) event.preventDefault();
      });
    }
  for (const type of ["pointerup", "pointercancel"] as const)
    window.addEventListener(type, lift, true);
  holder.addEventListener("lostpointercapture", lift);
  const reset = () => down.clear();
  window.addEventListener("blur", reset);
  document.addEventListener("visibilitychange", reset);
  // Listen ahead of the cabinet keys, which stop the reel at once.
  document.addEventListener(
    "keydown",
    ({ key, repeat }) => {
      if (!repeat && keys.has(key) && active())
        down.set("k" + key, performance.now());
    },
    true,
  );
  document.addEventListener("keyup", ({ key }) => down.delete("k" + key), true);
}
