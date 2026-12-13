import { $ } from "./dom.ts";

// Do not defer input. In particular, releasing a finger after the signal
// goes out must not turn a press during the show into the first reel stop.
export function revealGuard() {
  const sound = $("sound");
  let locked = false;
  let held = false;
  const mute = (e: Event) =>
    e.target instanceof Node && sound.contains(e.target);
  function block(e: Event) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (event.isPrimary) held = locked && !mute(event);
      if (locked && !mute(event)) block(event);
    },
    true,
  );
  window.addEventListener(
    "click",
    (event) => {
      if (mute(event)) return;
      if (locked || (held && event.detail > 0)) block(event);
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (!locked || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Tab") return;
      // Space remains the cabinet key even after tapping the volume icon.
      if (mute(event) && event.key === "Enter" && !event.repeat)
        event.stopImmediatePropagation();
      else block(event);
    },
    true,
  );

  return (busy: boolean) => {
    if (locked === busy) return;
    locked = busy;
    for (const id of ["data", "menu", "attack", "lever", "lowerPanel"] as const)
      $(id).disabled = busy;
  };
}
