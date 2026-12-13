import { debugBuild } from "../build.ts";
import { sessionOrigin } from "./session-origin.ts";
import { passage } from "./normal.ts";
import { openLive } from "./results.ts";
import { resetGifts } from "./gifts.ts";
import type {
  GameState,
  LockColor,
  Party,
  Random,
  Role,
  SessionActor,
  SessionCut,
  Spin,
} from "./types.ts";

export interface CZPreset {
  kind: Party;
  game: number;
  result: "auto" | "miss" | "now" | "late" | "passed" | "revive";
  lock: "auto" | 0 | 1 | 2 | 3;
  color: "auto" | LockColor;
  actor: "auto" | SessionActor;
}

// The request is local to this game instance. Only the resolved spin is saved.
const requests = new WeakMap<GameState, CZPreset>();
export function prepareCZ(s: GameState, preset: CZPreset) {
  if (debugBuild) requests.set(s, { ...preset });
}
export function takeCZ(s: GameState) {
  const preset = requests.get(s);
  if (!preset) return undefined;
  requests.delete(s);
  const origin = sessionOrigin(s);
  const revive = preset.result === "revive";
  const extra = preset.kind === "extra" || revive;
  const length = extra ? 10 : 8;
  const game = Number.isInteger(preset.game) ? preset.game : 1;
  s.mode = extra ? "extra" : "cz";
  s.left = revive ? 1 : Math.max(1, length + 1 - Math.max(1, game));
  s.high = !extra && preset.kind === "high";
  s.passed = s.czAnnounced = preset.result === "passed";
  s.czActor = "";
  s.upperTicket = s.upper = false;
  s.phase = s.bonusType = "";
  s.hold = s.legend = s.cue = s.stamps = null;
  s.boost = s.points = 0;
  resetGifts(s);
  if (extra) {
    if (!s.live) {
      s.earned = s.chain = 0;
      openLive(s);
    }
  } else {
    s.live = null;
    s.since = Math.min(s.since, (s.ceiling ?? 850) - s.left);
  }
  return { ...preset, origin };
}

function atCeiling(s: GameState) {
  return s.mode === "cz" && s.since + 1 >= (s.ceiling ?? 850);
}

export function sessionDraw(
  s: GameState,
  role: Role,
  rng: Random,
  preset?: CZPreset,
): { event: "pass" | ""; revive?: boolean } {
  if (s.passed || atCeiling(s)) return { event: "pass" };
  const result = preset?.result;
  if (result === "revive") return { event: "pass", revive: true };
  if (result === "now" || result === "late" || preset?.lock === 3)
    return { event: "pass" };
  if (result === "miss") return { event: "" };
  const event = passage(s, role, rng);
  if (!event && s.mode === "extra" && s.left === 1 && rng() < 0.125)
    return { event: "pass", revive: true };
  return { event };
}

function firstColor(freeze: boolean, r: number): LockColor {
  if (!freeze) return r < 0.79 ? "white" : "blue";
  return r < 0.32 ? "white" : r < 0.72 ? "blue" : r < 0.9 ? "green" : "red";
}
function secondColor(freeze: boolean, r: number): LockColor {
  if (!freeze) return r < 0.7 ? "blue" : "green";
  return r < 0.22 ? "blue" : r < 0.47 ? "green" : r < 0.6 ? "white" : "red";
}
function actorFor(previous: SessionActor | "", freeze: boolean, rng: Random) {
  if (!previous) return rng() < 0.5 ? "M" : "N";
  if (rng() < (freeze ? 0.75 : 0.08)) return previous;
  return previous === "M" ? "N" : "M";
}

function buildUp(s: GameState, spin: Spin, rng: Random): 0 | 1 | 2 {
  if (s.left === 1) return rng() < 0.4 ? 2 : 1;
  if (s.passed || spin.common) return 0;
  const { role } = spin;
  const weak = role === "cherry" || role === "melon" || role === "chance";
  const active =
    s.mode === "extra"
      ? role === "replay"
      : role === "bell" || (s.high && role === "replay");
  if (!weak && !active) return 0;
  const roll = rng();
  if (weak) return roll < 0.23 ? 2 : roll < 0.68 ? 1 : 0;
  return roll < 0.05 ? 2 : roll < 0.24 ? 1 : 0;
}

// Decide the whole cut once on lever ON. Stops only advance this sequence.
export function sessionEffect(
  s: GameState,
  spin: Spin,
  rng: Random,
  revive: boolean,
  preset?: CZPreset,
) {
  if (s.czAnnounced || !["pass", "", "legend", "at"].includes(spin.event))
    return;
  const strong = spin.role === "strong" || spin.role === "middleCherry";
  const last = s.left === 1 || atCeiling(s);
  if (s.passed && !strong && !last) return;
  const win = !!spin.event;
  const instant =
    win &&
    (last ||
      strong ||
      preset?.result === "now" ||
      preset?.lock === 3 ||
      (preset?.result !== "late" && rng() < 0.56));
  // The optional one-shot lamp has already told this player about the win.
  const lamp = win && !s.passed && s.signal === "win";
  const reveal = revive ? "revive" : instant || lamp ? "now" : "none";
  const depth =
    preset && preset.lock !== "auto"
      ? preset.lock
      : instant
        ? 3
        : buildUp(s, spin, rng);
  if (!depth && reveal === "none") return;
  const cut: SessionCut = { reveal };
  spin.session = cut;
  if (!depth) return;
  spin.lock = depth;
  const freeze = depth === 3;
  const actor = preset?.actor;
  cut.actor =
    actor && actor !== "auto" ? actor : actorFor(s.czActor, freeze, rng);
  cut.echo = cut.actor === s.czActor;
  const color = preset?.color === "auto" ? undefined : preset?.color;
  cut.first = color ?? firstColor(freeze && !revive, rng());
  if (depth >= 2) cut.second = color ?? secondColor(freeze && !revive, rng());
}

export function settleSession(s: GameState, spin: Spin) {
  s.czActor = spin.session?.actor ?? "";
  if (spin.event !== "pass") return;
  s.passed = true;
  if (spin.session?.reveal === "now" || spin.session?.reveal === "revive") {
    s.czAnnounced = true;
    s.message = s.mode === "extra" ? "上位ライブ決定！" : "ライブ出演決定！";
  }
}
