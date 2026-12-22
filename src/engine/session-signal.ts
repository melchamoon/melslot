import type {
  GameState,
  Outcome,
  SessionSignal,
  Timing,
  Verdict,
} from "./types.ts";
import { barPositions, stopCount } from "./reels.ts";

export const timings = [
  "lever",
  "first",
  "second",
  "third",
  "delay",
  "revive",
] as const;
export function sessionWin(mode: GameState["mode"], event: Outcome) {
  return (
    (mode === "cz" || mode === "extra") &&
    (event === "pass" ||
      event === "legend" ||
      (mode === "cz" && event === "at"))
  );
}
export function chooseTiming(r: number): Timing {
  return r < 0.15
    ? "lever"
    : r < 0.25
      ? "first"
      : r < 0.35
        ? "second"
        : r < 0.9
          ? "third"
          : "delay";
}
export function pendingSession(v: Verdict | null) {
  return v?.won ? !!v.session : !!v && ["cz", "high", "extra"].includes(v.kind);
}
export function sessionResult(v: Verdict | null | undefined) {
  return v?.won ? v.session : undefined;
}
export function lit(s: GameState, reversing: boolean, now = Date.now()) {
  if (s.bar) return true;
  const pending = sessionResult(s.verdict);
  if (pending) return pending.timing !== "revive" && (pending.due ?? 0) <= now;
  const spin = s.spin;
  return (
    !!spin?.signal &&
    !reversing &&
    spin.stopped.length >= timings.indexOf(spin.signal.timing)
  );
}
function validate(signal: SessionSignal, settled: boolean) {
  const { kind, timing, due } = signal;
  if (
    !["cz", "high", "extra"].includes(kind) ||
    !timings.includes(timing) ||
    (signal.chime !== undefined && typeof signal.chime !== "boolean") ||
    (timing === "revive" && kind !== "extra") ||
    (settled && timing === "delay"
      ? typeof due !== "number" ||
        !Number.isSafeInteger(due) ||
        due < 0 ||
        due > Date.now() + 500
      : due !== undefined)
  )
    throw Error("invalid session signal");
}
export function restoreSession(s: GameState, saved: GameState) {
  const spin = s.spin;
  const old = Reflect.get(saved, "czFreeze");
  if (spin) {
    const playing = s.mode === "cz" || s.mode === "extra";
    if (!playing && spin.intensity !== undefined)
      throw Error("invalid session intensity");
    const won = sessionWin(s.mode, spin.event);
    if (old !== undefined) {
      Reflect.deleteProperty(spin, "freeze");
      Reflect.deleteProperty(spin, "nextFreeze");
      if (won && !spin.signal)
        spin.signal = {
          kind: s.mode === "extra" ? "extra" : s.high ? "high" : "cz",
          timing: spin.revive ? "revive" : "third",
        };
    }
    if (spin.signal) {
      validate(spin.signal, false);
      if (
        !won ||
        spin.signal.kind !==
          (s.mode === "extra" ? "extra" : s.high ? "high" : "cz") ||
        !!spin.revive !== (spin.signal.timing === "revive")
      )
        throw Error("invalid session win");
    } else if (won) throw Error("missing session signal");
  }
  const v = s.verdict;
  if (
    old &&
    v?.won &&
    !v.session &&
    ["upper", "opening", "legend"].includes(v.kind)
  )
    v.session = {
      kind:
        v.kind === "upper" || saved.scene?.mode === "extra"
          ? "extra"
          : s.high
            ? "high"
            : "cz",
      timing: s.message.includes("復活") ? "revive" : "third",
    };
  for (const win of [v, spin?.verdict, s.resultNotice, s.bonusNotice]) {
    if (!win?.won || !win.session) continue;
    validate(win.session, true);
    if (
      win.kind !== "legend" &&
      win.kind !== (win.session.kind === "extra" ? "upper" : "opening")
    )
      throw Error("invalid session destination");
  }
  const bar = saved.bar;
  if (bar !== undefined) {
    if (
      !bar ||
      !spin ||
      !sessionResult(spin.verdict) ||
      !(spin.verdict?.kind === "opening"
        ? s.mode === "bonus" && s.bonusType === "opening"
        : spin.verdict?.kind === "upper"
          ? s.mode === "rush" && s.upper
          : s.mode === "legend") ||
      spin.stopped.length ||
      !Array.isArray(s.positions) ||
      !s.positions.every((p, i) => p === barPositions[i]) ||
      !Array.isArray(bar.from) ||
      bar.from.length !== 3 ||
      !bar.from.every((p) => Number.isInteger(p) && p >= 0 && p < stopCount) ||
      !Array.isArray(bar.stopped) ||
      new Set(bar.stopped).size !== bar.stopped.length ||
      !bar.stopped.every((i) => [0, 1, 2].includes(i)) ||
      (bar.landedAt !== undefined &&
        (!Number.isSafeInteger(bar.landedAt) ||
          bar.landedAt < 0 ||
          bar.landedAt > Date.now() ||
          bar.stopped.length !== 3))
    )
      throw Error("invalid BAR play");
    s.bar = bar;
  }
}
