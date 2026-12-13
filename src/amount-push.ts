// Only the illuminated PUSH button repeats. A normal click, keyboard
// activation, or assistive technology still counts as a single press.
type Surface = Pick<
  HTMLElement,
  "isConnected" | "hidden" | "setPointerCapture" | "addEventListener"
> & {
  ownerDocument: EventTarget & {
    hidden: boolean;
    defaultView: EventTarget | null;
  };
  getBoundingClientRect: () => Pick<
    DOMRect,
    "left" | "right" | "top" | "bottom"
  >;
};

export function bindAmountPush(
  button: Surface,
  active: () => boolean,
  push: () => void,
) {
  const doc = button.ownerDocument;
  const events = new AbortController();
  const options = { signal: events.signal };
  let pointer: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function release() {
    clearTimeout(timer);
    pointer = null;
  }
  function enabled() {
    return button.isConnected && !doc.hidden && !button.hidden && active();
  }
  function repeat() {
    if (pointer === null || !enabled()) {
      release();
      return;
    }
    push();
    if (enabled()) timer = setTimeout(repeat, 70);
    else release();
  }
  button.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0 || pointer !== null || !enabled())
        return;
      pointer = e.pointerId;
      button.setPointerCapture(pointer);
      push();
      if (enabled()) timer = setTimeout(repeat, 270);
      else release();
    },
    options,
  );
  button.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== pointer) return;
      const r = button.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        release();
    },
    options,
  );
  for (const type of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    button.addEventListener(
      type,
      (e) => {
        if (pointer === e.pointerId) release();
      },
      options,
    );
  button.addEventListener(
    "click",
    (e) => {
      // The pointer gesture already counted on pointerdown.
      if (!e.detail && pointer === null && enabled()) push();
    },
    options,
  );
  button.addEventListener("contextmenu", (e) => e.preventDefault(), options);
  doc.addEventListener("visibilitychange", release, options);
  doc.defaultView?.addEventListener("blur", release, options);
  doc.defaultView?.addEventListener("pagehide", release, options);
  return () => {
    release();
    events.abort();
  };
}
