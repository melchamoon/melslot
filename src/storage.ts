import { debugBuild } from "./build.ts";
import { debugPreferences } from "./debug/preferences.ts";
import type { Levels, Snapshot } from "./engine/types.ts";
import { restoreGameState } from "./save-state.ts";

// Saves from before v2 used formats that are no longer migrated.
export const key = "melslot.v2";
const fallback = key + ".backup";
// Only a literal false mutes audio in imported JSON.
const unmuted = (value: unknown) => value !== false;

function decode(raw: string | null) {
  if (!raw) throw Error("missing save");
  return normalize(JSON.parse(raw));
}
function normalize(saved: Snapshot): Snapshot {
  if (!debugBuild && saved?.debug !== undefined) throw Error("local save");
  const s = restoreGameState(saved?.s);
  const levels: Partial<Levels> = {};
  for (const k of ["fx", "music"] as const) {
    const v = saved.levels?.[k];
    if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100)
      levels[k] = v;
  }
  return {
    s,
    levels,
    sound: unmuted(saved.sound),
    ...(debugBuild ? { debug: debugPreferences(saved) } : {}),
  };
}
export function restore(
  store: Pick<Storage, "getItem">,
  raw = store.getItem(key),
) {
  if (!raw && !store.getItem(fallback)) return null;
  try {
    return decode(raw);
  } catch {
    const recovered = decode(store.getItem(fallback));
    return { ...recovered, recovered: true };
  }
}
export function persist(store: Pick<Storage, "setItem">, data: Snapshot) {
  const raw = JSON.stringify(data);
  // Store the current spin independently so a bad primary entry can't reroll it.
  store.setItem(key, raw);
  try {
    store.setItem(fallback, raw);
  } catch {
    /* The primary write succeeded. */
  }
  return raw;
}

// Each tab tracks the exact primary record it last loaded or wrote.
export function tabSave(storage: () => Pick<Storage, "getItem" | "setItem">) {
  let lastRecord: string | null = null;
  return {
    load(onlyChanged = false) {
      const store = storage();
      const raw = store.getItem(key);
      if (onlyChanged && (!raw || raw === lastRecord)) return null;
      const saved = restore(store, raw);
      if (!saved || (onlyChanged && saved.recovered)) return null;
      lastRecord = raw;
      return saved;
    },
    save(data: Snapshot) {
      // A failed primary write must leave the last recognized record intact.
      lastRecord = persist(storage(), data);
    },
  };
}

export function writeTransfer(snapshot: Snapshot) {
  return JSON.stringify({
    format: debugBuild ? "melslot-local" : "melslot",
    version: 2,
    data: snapshot,
  });
}
export function readTransfer(text: string) {
  const file = JSON.parse(text);
  if (
    (file?.format !== "melslot" &&
      (!debugBuild || file?.format !== "melslot-local")) ||
    file.version !== 2 ||
    !file.data?.s ||
    typeof file.data.s !== "object" ||
    Array.isArray(file.data.s)
  )
    throw Error("invalid file");
  return normalize(file.data);
}
