import { $ } from "./dom.ts";
import { asset } from "./files.ts";

const deck = $("backdrop");
const cuts = ["sing", "tambourine", "ice-cream"] as const;
const duration = 12_000;
let sequence: ReturnType<typeof karaoke> | undefined;

function karaoke() {
  const root = document.createElement("div");
  root.className = "prologue-scenes";
  root.dataset.state = "paused";
  deck.append(root);
  let index = -1;
  let remaining = duration;
  let due = 0;
  let timer: number | undefined;
  let disposed = false;

  const shots = cuts.map((cut) => {
    const image = new Image();
    image.alt = "";
    image.className = "prologue-scene";
    image.dataset.cut = cut;
    image.src = asset("assets/prologue-" + cut + ".jpg");
    const shot = { image, ready: false, failed: false };
    void image.decode().then(
      () => {
        shot.ready = true;
        start();
      },
      () => {
        shot.failed = true;
        start();
      },
    );
    return shot;
  });

  function show(next: number) {
    // Keep the previous cut behind the one fading in, as in the live ST.
    if (root.childElementCount > 1) root.firstElementChild?.remove();
    const image = shots[next].image;
    image.classList.toggle("arrive", index >= 0);
    root.append(image);
    index = next;
  }

  root.onanimationend = (event) => {
    if (
      event.animationName === "st-arrive" &&
      event.target === root.lastElementChild &&
      root.childElementCount > 1
    )
      root.firstElementChild?.remove();
  };

  function nextShot() {
    for (let offset = 1; offset <= shots.length; offset++) {
      const next = (index + offset) % shots.length;
      if (shots[next].failed) continue;
      return shots[next].ready ? next : index;
    }
    return index;
  }

  function start() {
    if (disposed || index >= 0) return;
    const next = nextShot();
    if (next < 0) return;
    show(next);
    schedule();
  }

  function schedule() {
    if (root.dataset.state !== "running" || timer !== undefined || index < 0)
      return;
    due = performance.now() + remaining;
    timer = window.setTimeout(() => {
      timer = undefined;
      const next = nextShot();
      if (next !== index) show(next);
      remaining = duration;
      schedule();
    }, remaining);
  }

  return {
    restart() {
      clearTimeout(timer);
      timer = undefined;
      remaining = duration;
      index = -1;
      root.replaceChildren();
      start();
    },
    update(pause: boolean, still: boolean) {
      const state = still ? "still" : pause ? "paused" : "running";
      if (root.dataset.state === state) return;
      root.dataset.state = state;
      if (state === "running") return schedule();
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
        remaining = Math.max(0, due - performance.now());
      }
      if (still) {
        if (root.childElementCount > 1) root.firstElementChild?.remove();
        root.lastElementChild?.classList.remove("arrive");
      }
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      root.remove();
    },
  };
}

export function restartPrologue() {
  sequence?.restart();
}

export function showPrologue(active: boolean, paused: boolean, still: boolean) {
  if (active) {
    sequence ??= karaoke();
    sequence.update(paused, still);
  } else if (sequence) {
    sequence.dispose();
    sequence = undefined;
  }
}
