import type { GameState } from "./types.ts";

// A direct CZ or park preview starts in the requested zone before the first stop. An
// uncommitted draw can therefore change more than the current roll.
// Keep a strict allowlist: balances, wagers, history and settings are never
// copied from an imported roll.
function zone(s: GameState) {
  return {
    mode: s.mode,
    left: s.left,
    high: s.high,
    passed: s.passed,
    czAnnounced: s.czAnnounced,
    czActor: s.czActor,
    upperTicket: s.upperTicket,
    upper: s.upper,
    phase: s.phase,
    bonusType: s.bonusType,
    hold: s.hold,
    legend: s.legend,
    cue: s.cue,
    stamps: s.stamps,
    boost: s.boost,
    park: s.park,
    boostView: s.boostView,
    secret: s.secret,
    returning: s.returning,
    points: s.points,
    boxes: s.boxes,
    accel: s.accel,
    accelLeft: s.accelLeft,
    earned: s.earned,
    chain: s.chain,
    live: s.live,
    since: s.since,
    ceiling: s.ceiling,
    retry: s.retry,
    centers: s.centers,
    positions: s.positions,
    lastRole: s.lastRole,
    common: s.common,
    pay: s.pay,
    lastClip: s.lastClip,
    message: s.message,
  };
}
export type SessionOrigin = ReturnType<typeof zone>;

export function sessionOrigin(s: GameState): SessionOrigin {
  return structuredClone(zone(s));
}

export function restoreSession(s: GameState, origin: SessionOrigin) {
  const keys = Object.keys(zone(s));
  // Session snapshots created before the park did not copy these fields.
  const prior = {
    park: null,
    boostView: "",
    secret: s.secret,
    returning: s.returning,
    ...(origin as Partial<SessionOrigin>),
  };
  if (
    !origin ||
    typeof origin !== "object" ||
    !keys.every((key) => Object.hasOwn(prior, key))
  )
    throw Error("invalid session origin");
  for (const key of keys) Reflect.set(s, key, Reflect.get(prior, key));
}
