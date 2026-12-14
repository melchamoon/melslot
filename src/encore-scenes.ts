import { $, element } from "./dom.ts";
import type { GameState, Instrument } from "./engine/types.ts";
import { asset } from "./files.ts";
import { concertOrder } from "./concert-map.ts";
import { concert } from "./concert.ts";
import { gameOnStage, lastBeat } from "./st-last.ts";
import { lastLights } from "./st-last-view.ts";
import "./styles/encore-scenes.css";

const cabinet = element("main");
const loadGrace = 900;
const deck = $("backdrop");
let sequence: ReturnType<typeof createSequence> | undefined;

// Count the game currently on screen from the published segment length.
// A settled stop and MAX BET still belong to the previous lever. No clock,
// additional saved state or random draw is needed in reduced motion.
function stillGroup(s: GameState) {
  const length = s.phase === "st" ? 10 : s.phase === "intro" ? 20 : 50;
  // A story keeps the same remaining game on screen until its finale.
  const played = length - gameOnStage(s);
  return Math.floor(Math.max(0, played) / 3);
}

function createSequence(lead: Instrument, encore: boolean) {
  const duration = encore ? 3400 : 4000;
  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  root.className = encore ? "st-scenes" : "rush-scenes";
  deck.append(root);
  const house = concert(deck);
  const ending = lastLights(deck);
  const order = concertOrder(lead, encore);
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
  let group = -1;
  let preferred = 0;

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
    house.focus(name);
    ending.focus(name);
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
  function obscured() {
    return (
      covered ||
      cabinet.inert ||
      !!document.querySelector("#stStory:not([hidden])")
    );
  }
  function refresh() {
    const state = still ? "still" : obscured() ? "paused" : "running";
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
    for (let offset = 0; offset < shots.length; offset++) {
      const first = (preferred + offset) % shots.length;
      if (shots[first].ready) return display(first);
      // A timed sequence can catch up on its next cut. A still is tied to
      // the saved game, so only a failed decode can replace its first shot.
      if (!shots[first].failed && (!slow || (still && offset === 0))) return;
    }
  }
  const deadline = window.setTimeout(() => {
    slow = true;
    loaded();
  }, loadGrace);
  for (const shot of shots) {
    const { photo, name } = shot;
    photo.src = asset("assets/" + (encore ? "st-" : "") + name + ".jpg");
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
    encore,
    update(s: GameState, busy: boolean, reduce: boolean) {
      covered = busy;
      still = reduce || s.moviesMode === "off";
      root.toggleAttribute("data-light", s.moviesMode === "major");
      const animate =
        !still && s.moviesMode === "all" && !cabinet.hasAttribute("data-calm");
      house.update(s.phase, animate);
      refresh();
      ending.update(
        animate && root.dataset.state === "running"
          ? lastBeat(s.phase, gameOnStage(s), s.spin?.stopped.length ?? 3)
          : undefined,
      );
      const next = stillGroup(s);
      if (group < 0 || !still) {
        group = next;
        preferred = still ? next % shots.length : 0;
      }
      // A new still is allowed only at a real lever. A delayed download
      // cannot replace an existing picture while the player is stopping.
      if (!s.spin || s.spin.stopped.length || group === next || obscured())
        return;
      group = next;
      preferred = group % shots.length;
      if (shots[preferred].ready && index !== preferred) display(preferred);
    },
    dispose() {
      done = true;
      observer.disconnect();
      clearTimeout(timer);
      clearTimeout(deadline);
      ending.clear();
      house.clear();
      root.remove();
    },
  };
}

// s is the projected LCD scene. Its last frame can outlive settlement by
// one lever, so never derive this decision from the new underlying mode.
export function showRushScenes(s: GameState, busy: boolean, reduce: boolean) {
  const active = s.mode === "rush";
  const encore = s.phase === "st";
  if (
    !active ||
    (sequence &&
      (sequence.encore !== encore || (sequence.lead !== s.track && !s.scene)))
  ) {
    sequence?.dispose();
    sequence = undefined;
  }
  if (!active) return;
  sequence ??= createSequence(s.track, encore);
  sequence.update(s, busy, reduce);
}
