import { type TalkChoice, talks, validChoice } from "../talks.ts";
import { tiles } from "./catalog.ts";
import type { Draft } from "./draw-fields.ts";
import { restored } from "./preferences.ts";
import { type TalkRoute, talkRoutes } from "./talk-stage.ts";

// What was reserved last, so the same check can run again with one press.
// It belongs to this browser and never travels with the save.
export type Recent =
  | { draw: string; details?: Draft }
  | { talk: TalkChoice & { route: TalkRoute } };
export const recentKey = "mel.debug.recent";
const kept = 6;

function valid(value: unknown): Recent | undefined {
  if (!value || typeof value !== "object") return undefined;
  if ("draw" in value && typeof value.draw === "string") {
    const tile = tiles.get(value.draw);
    if (!tile) return undefined;
    if (!("details" in value) || value.details === undefined)
      return { draw: tile.key };
    const details = restored(tile.flag, value.details);
    return details && { draw: tile.key, details };
  }
  if (!("talk" in value) || !validChoice(value.talk)) return undefined;
  const { id, ending } = value.talk;
  const saved: unknown = Reflect.get(value.talk, "route");
  const route = talkRoutes(talks.get(id)!).find(
    ([name]) => name === saved,
  )?.[0];
  if (route === undefined) return undefined;
  return { talk: { id, ...(ending ? { ending } : {}), route } };
}
function read(): Recent[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
    return Array.isArray(list)
      ? list.map(valid).filter((entry) => entry !== undefined)
      : [];
  } catch {
    return [];
  }
}
const identity = (entry: Recent) =>
  "draw" in entry ? entry.draw : "talk:" + entry.talk.id;

let list: Recent[] | undefined;
export const recents = () => (list ??= read());
export function remember(entry: Recent) {
  const id = identity(entry);
  list = [entry, ...recents().filter((old) => identity(old) !== id)].slice(
    0,
    kept,
  );
  try {
    localStorage.setItem(recentKey, JSON.stringify(list));
  } catch {
    // A full or blocked storage only shortens the memory to this page.
  }
}
export function lastDetails(draw: string) {
  const entry = recents().find((old) => "draw" in old && old.draw === draw);
  return entry && "draw" in entry ? entry.details : undefined;
}
