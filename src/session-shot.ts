import type { GameState, SessionActor } from "./engine/types.ts";

export function sessionRoom(s: Pick<GameState, "mode" | "high">) {
  if (s.mode === "extra") return "paper";
  if (s.mode === "cz") return s.high ? "high" : "studio";
  return null;
}

export type SessionRoom = NonNullable<ReturnType<typeof sessionRoom>>;

// The performers swap places on the Japanese stage. Only use the visible
// actor and the lock currently on screen, never the remaining locks or win.
export function sessionShot(
  room: SessionRoom,
  actor: SessionActor,
  stage: number,
) {
  const left = (actor === "M") === (room === "paper");
  const lead = left ? "left" : "right";
  const shot = stage === 1 ? "solo" : stage === 2 ? "reply" : "together";
  return { shot, lead };
}
