import { $ } from "./dom.ts";
import { asset } from "./files.ts";

const deck = $("backdrop");
const cuts = ["sing", "tambourine", "ice-cream"] as const;
const duration = 4000;
let sequence: ReturnType<typeof karaoke> | undefined;

function karaoke() {
  let index = -1;
  let remaining = duration;
  let due = 0;
  let timer: number | undefined;
  let paused = true;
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
    shots[index]?.image.remove();
    index = next;
    deck.append(shots[index].image);
  }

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
    if (paused || timer !== undefined || index < 0) return;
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
    update(pause: boolean) {
      paused = pause;
      if (!paused) schedule();
      else if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
        remaining = Math.max(0, due - performance.now());
      }
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      shots[index]?.image.remove();
    },
  };
}

export function showPrologue(active: boolean, paused: boolean) {
  if (active) {
    sequence ??= karaoke();
    sequence.update(paused);
  } else if (sequence) {
    sequence.dispose();
    sequence = undefined;
  }
}
