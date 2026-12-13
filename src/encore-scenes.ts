import { $, element } from "./dom.ts";
import type { GameState, Instrument } from "./engine/types.ts";
import { asset } from "./files.ts";
import "./styles/encore-scenes.css";

const cabinet = element("main");
const duration = 3400;
const loadGrace = 900;
const deck = $("backdrop");
let sequence: ReturnType<typeof createSequence> | undefined;

function createSequence(lead: Instrument) {
  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  root.className = "st-scenes";
  deck.append(root);
  const order = [lead, lead === "drum" ? "guitar" : "drum", "duet"];
  const shots = order.map((name) => {
    const photo = new Image();
    photo.alt = "";
    photo.dataset.shot = name;
    photo.decoding = "async";
    return { name, photo, ready: false, failed: false };
  });
  let index = -1;
  let due = 0;
  let remaining = duration;
  let timer: number | undefined;
  let slow = false;
  let done = false;
  let covered = false;
  let still = false;

  // Keep the outgoing picture opaque while its replacement fades in above
  // it. If the next image is late, leave the current one on screen.
  function display(next: number) {
    const { photo, name } = shots[next];
    const last = root.lastElementChild;
    if (root.childElementCount > 1) root.firstElementChild?.remove();
    photo.classList.toggle("arrive", !!last && !still);
    if (still) last?.remove();
    root.append(photo);
    root.dataset.shot = name;
    index = next;
    remaining = duration;
    schedule();
  }
  root.onanimationend = (event) => {
    if (
      event.animationName !== "st-arrive" ||
      event.target !== root.lastElementChild
    )
      return;
    if (root.childElementCount > 1) root.firstElementChild?.remove();
  };
  function advance() {
    timer = undefined;
    remaining = 0;
    for (let step = 1; step < shots.length; step++) {
      const next = (index + step) % shots.length;
      if (shots[next].ready) return display(next);
    }
  }
  function schedule() {
    if (timer !== undefined || index < 0 || root.dataset.state !== "running")
      return;
    due = performance.now() + remaining;
    timer = window.setTimeout(advance, remaining);
  }
  function refresh() {
    const paused =
      covered ||
      cabinet.inert ||
      !!document.querySelector("#stStory:not([hidden])");
    const state = still ? "still" : paused ? "paused" : "running";
    if (root.dataset.state === state) return;
    root.dataset.state = state;
    if (state === "running") return schedule();
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      remaining = Math.max(0, due - performance.now());
    }
    if (still && root.childElementCount > 1) {
      root.firstElementChild?.remove();
      root.lastElementChild?.classList.remove("arrive");
    }
  }
  const observer = new MutationObserver(refresh);
  observer.observe(cabinet, { attributes: true, attributeFilter: ["inert"] });

  // Wait briefly for the chosen instrument, then accept any usable picture.
  // A rejected decode only drops that cut. The underlying AT still remains.
  function loaded() {
    if (done) return;
    if (index >= 0) {
      if (!remaining) schedule();
      return;
    }
    const first = shots.findIndex(
      (shot) => shot.ready || (!shot.failed && !slow),
    );
    if (first >= 0 && shots[first].ready) display(first);
  }
  const deadline = window.setTimeout(() => {
    slow = true;
    loaded();
  }, loadGrace);
  for (const shot of shots) {
    const { photo, name } = shot;
    photo.src = asset("assets/st-" + name + ".jpg");
    void photo.decode().then(
      () => {
        shot.ready = true;
        loaded();
      },
      () => {
        shot.failed = true;
        loaded();
      },
    );
  }
  return {
    lead,
    update(busy: boolean, mode: GameState["moviesMode"], reduce: boolean) {
      covered = busy;
      still = reduce || mode === "off";
      root.toggleAttribute("data-light", mode === "major");
      refresh();
    },
    dispose() {
      done = true;
      observer.disconnect();
      clearTimeout(timer);
      clearTimeout(deadline);
      root.remove();
    },
  };
}

// s is the projected LCD scene. Its last frame can outlive settlement by
// one lever, so never derive this decision from the new underlying mode.
export function showEncore(s: GameState, busy: boolean, reduce: boolean) {
  const active = s.mode === "rush" && s.phase === "st";
  if (!active || (sequence && sequence.lead !== s.track && !s.scene)) {
    sequence?.dispose();
    sequence = undefined;
  }
  if (!active) return;
  sequence ??= createSequence(s.track);
  sequence.update(busy, s.moviesMode, reduce);
}
