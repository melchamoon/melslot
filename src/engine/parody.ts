import type { DailyPlace } from "../daily-stage.ts";
import { lengths } from "./parody-lengths.ts";
import { sessionEntry } from "./session-run.ts";
import { roles } from "./rules.ts";
import { livePointLimit } from "./live-points.ts";
import type { GameState, Role, Verdict } from "./types.ts";

export type ParodyId = keyof typeof lengths;
export const byPlace = {
  night: "notebook",
  arcade: "versus",
  duo: "rpg",
  walk: "downhill",
  diner: "gekiga",
  instruments: "stick",
  records: "cardduel",
  store: "golden",
  river: "nantoka",
  outing: "stairs",
  "night-park": "sniper",
  "training-room": "sentai",
} as const satisfies Record<
  DailyPlace | "night-park" | "training-room",
  ParodyId
>;

export interface Parody {
  id: ParodyId;
  turn: number;
  route: "normal" | "session" | "st" | "pt" | "mai";
}
export function lastTurn(p: Parody) {
  return p.turn === lengths[p.id];
}
function normalId(s: GameState): ParodyId {
  if (s.cue) return "finale";
  if (s.park?.left && !s.park.hidden) return byPlace["night-park"];
  if (s.boostView === "stage") return byPlace["training-room"];
  return byPlace[s.daily.place];
}

function destination(
  s: GameState,
  verdict: Verdict | null,
  consumes: boolean,
): Parody["route"] | "stock" | "existing" | "off" {
  if (!s.setting && (s.mode === "normal" || s.mode === "cz")) return "off";
  if (
    s.pledge ||
    sessionEntry(verdict) ||
    verdict?.kind === "upper" ||
    s.mode === "finale"
  )
    return "stock";
  if (s.judge || s.amount || s.mode === "legend" || verdict?.kind === "opening")
    return "existing";
  if (s.parody) return "stock";
  if (s.mode === "normal") return "normal";
  if (s.mode === "cz" || s.mode === "extra") return "session";
  if (s.mode === "rush") return s.hold || s.rematch ? "existing" : "st";
  // At most four consuming spins before the fifth lever, including this one.
  const needed = (lengths.shop - 2 + Number(consumes)) * roles.bell[1];
  if (s.left <= needed) return "stock";
  if (s.bonusType === "legend") return "mai";
  return s.points >= livePointLimit ? "stock" : "pt";
}

function routeId(s: GameState, route: Parody["route"]) {
  return route === "normal"
    ? normalId(s)
    : route === "session"
      ? "finale"
      : route === "st"
        ? "shinken"
        : "shop";
}

// Predict from public state only. Never draw or inspect a pending result.
export function nextParody(s: GameState) {
  if (s.parody) return undefined;
  const route = destination(s, null, false);
  if (route === "stock" || route === "off" || route === "existing")
    return undefined;
  return routeId(s, route);
}

// Only an accepted spin visits here. A saved right substitutes for the
// lottery effect, never for the reel symbols, payline or role statistics.
export function drawParody(
  s: GameState,
  role: Role,
  verdict: Verdict | null,
  consumes: boolean,
  idle: boolean,
  interrupt: boolean,
) {
  if (interrupt) {
    delete s.parody;
    return false;
  }
  const previous = s.parody;
  if (previous) {
    if (lastTurn(previous)) delete s.parody;
    else s.parody = { ...previous, turn: previous.turn + 1 };
  }
  if (idle || (!s.cherryStock && role !== "middleCherry")) return false;
  const route = destination(s, verdict, consumes);
  const fresh = role === "middleCherry";
  if (route === "existing" || route === "off") return false;
  if (route === "stock") {
    if (fresh) {
      s.cherryStock = (s.cherryStock ?? 0) + 1;
      return true;
    }
    return false;
  }
  if (!fresh && s.cherryStock) {
    s.cherryStock--;
    if (!s.cherryStock) delete s.cherryStock;
  }
  const id = routeId(s, route);
  s.parody = { id, route, turn: 1 };
  return false;
}
export function restoreParody(s: GameState, saved: GameState) {
  const { parody: p, cherryStock: n } = saved;
  if (n !== undefined) {
    if (!Number.isSafeInteger(n) || n < 1 || n > s.games + Number(!!s.spin))
      throw Error("invalid cherry stock");
    s.cherryStock = n;
  }
  if (
    s.spin?.stocked !== undefined &&
    (!n || s.spin.role !== "middleCherry" || !Object.is(s.spin.stocked, true))
  )
    throw Error("invalid cherry deposit");
  if (!p) return;
  const { id, turn, route } = p;
  if (
    typeof id !== "string" ||
    !Object.hasOwn(lengths, id) ||
    !Number.isInteger(turn) ||
    turn < 1 ||
    turn > lengths[id] ||
    !(route === "normal"
      ? id !== "shop" && id !== "shinken"
      : route === "st"
        ? id === "shinken"
        : route === "session"
          ? id === "finale"
          : (route === "mai" || route === "pt") && id === "shop")
  )
    throw Error("invalid parody");
  s.parody = { id, turn, route };
}
