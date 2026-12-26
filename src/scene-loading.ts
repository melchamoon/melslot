import { asset } from "./files.ts";
import { soundsLoaded } from "./sound-queue.ts";
import { fetchAhead, forgetAhead } from "./sound-files.ts";

export interface SceneFiles {
  pictures: Record<string, string>;
  audio?: string;
  fonts?: readonly string[];
}

const faces = new Map<string, Promise<void>>();
export function sceneFont(name: string) {
  const known = faces.get(name);
  if (known) return known;
  const face = new FontFace(
    name,
    'url("' + asset("fonts/" + name + ".woff2") + '")',
  );
  const job = face.load().then((loaded) => {
    document.fonts.add(loaded);
  });
  faces.set(name, job);
  job.catch(() => faces.delete(name));
  return job;
}

// Retain only the current candidates. Let the browser discard decoded pixels
// until the foreground asks for them. A miss never prevents the real request.
const retained = new Map<string, HTMLImageElement>();
export function scenePicture(path: string) {
  const image = retained.get(path) ?? new Image();
  image.fetchPriority = "high";
  if (!image.src) image.src = asset(path);
  return image;
}

function warmPicture(path: string) {
  return new Promise<void>((resolve) => {
    const image = new Image();
    retained.set(path, image);
    image.fetchPriority = "low";
    image.onload = () => resolve();
    image.onerror = () => {
      if (retained.get(path) === image) retained.delete(path);
      resolve();
    };
    image.src = asset(path);
  });
}

let wanted = new Map<string, () => Promise<unknown>>();
const tried = new Set<string>();
let busy = false;
async function drain() {
  if (busy) return;
  busy = true;
  try {
    while (wanted.size) {
      await soundsLoaded();
      const next = [...wanted].find(([key]) => !tried.has(key));
      if (!next) break;
      const [key, load] = next;
      tried.add(key);
      await load().catch(() => undefined);
    }
  } finally {
    busy = false;
  }
}

// Call when the scene changes. Replace the tail instead of adding every
// place the player has visited to the queue.
export function planScenes(scenes: SceneFiles[], audible: boolean) {
  const next = new Map<string, () => Promise<unknown>>();
  for (const { pictures, audio, fonts } of scenes) {
    for (const path of Object.values(pictures))
      next.set(path, () => warmPicture(path));
    for (const name of fonts ?? [])
      next.set("font:" + name, () => sceneFont(name));
    if (audible && audio)
      next.set(audio, () => fetchAhead(asset(audio), "low"));
  }
  for (const path of wanted.keys()) {
    if (next.has(path)) continue;
    tried.delete(path);
    retained.delete(path);
    forgetAhead(asset(path));
  }
  wanted = next;
  void drain();
}
