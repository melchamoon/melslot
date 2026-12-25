import { isBonusMusic } from "./bonus-track.ts";
import { arrived, effectsURL, fetchAhead, loadEffects } from "./sound-files.ts";
import { openMeter } from "./sound-meter.ts";
import { loopURL, type Music, score, scoreURL } from "./zone-music.ts";
import { isPart } from "./zone-score.ts";

interface Plan {
  /** The song of the scene on screen. */
  mode: Music;
  music: boolean;
  effects: boolean;
}
interface Step {
  name: "song" | "effects" | "zones";
  url: string;
  /** Its share of the meter, in megabytes. A rough figure will do. */
  size: number;
  load: () => Promise<unknown>;
}

// One file at a time, in the order the player needs them. A slow line would
// spread itself thin over all of them, and every one would come late.
function steps({ mode, music, effects }: Plan) {
  const list: Step[] = [];
  const zones: Step = {
    name: "zones",
    url: scoreURL(),
    size: 8.4,
    load: score,
  };
  // A bonus fetches its own song, and only at the moment that may reveal it.
  if (music && !isBonusMusic(mode)) {
    if (isPart(mode)) list.push(zones);
    else {
      const url = loopURL(mode);
      list.push({ name: "song", url, size: 1, load: () => fetchAhead(url) });
    }
  }
  if (effects)
    list.push({
      name: "effects",
      url: effectsURL(),
      size: 8,
      load: loadEffects,
    });
  if (music && !list.includes(zones)) list.push(zones);
  return list;
}

const done = new Set<string>();
const failed = new Set<string>();
let plan: Plan | undefined;
let running: Promise<void> | undefined;

const next = () =>
  plan && steps(plan).find(({ name }) => !done.has(name) && !failed.has(name));

/** From 0 to 1, or nothing while the sound is off. */
function progress() {
  if (!plan) return undefined;
  let total = 0;
  let loaded = 0;
  for (const { name, url, size } of steps(plan)) {
    total += size;
    loaded += size * (done.has(name) ? 1 : arrived(url));
  }
  return loaded / total;
}

function retry() {
  window.removeEventListener("online", retry);
  clearTimeout(timer);
  failed.clear();
  loadSounds(plan);
}
let timer: ReturnType<typeof setTimeout> | undefined;

async function run() {
  const close = openMeter(progress);
  for (let step = next(); step; step = next()) {
    try {
      await step.load();
      done.add(step.name);
    } catch {
      failed.add(step.name);
      // The line can be back before the other files have had their turn.
      window.addEventListener("online", retry);
    }
  }
  close();
  running = undefined;
  if (failed.size) timer = setTimeout(retry, 15000);
}

/** Loads what the plan lacks. Without a plan, the file on its way is the last. */
export function loadSounds(wanted: Plan | undefined) {
  plan = wanted;
  if (!running && next()) running = run();
}
/** Settles once the line is free again. */
export const soundsLoaded = () => running ?? Promise.resolve();
