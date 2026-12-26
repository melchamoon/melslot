import type { GameState, Outcome, SessionSignal, Verdict } from "./types.ts";
export function sessionWin({ mode, shrine }: GameState, event: Outcome) {
  return (
    (mode === "cz" || mode === "extra") &&
    (event === "pass" ||
      event === "legend" ||
      (mode === "cz" &&
        (event === "at" || (event === "judge" && shrine?.step === "blessed"))))
  );
}
export function pendingSession(v: Verdict | null) {
  return v?.won ? !!v.session : !!v && ["cz", "high", "extra"].includes(v.kind);
}
function restoreSignal({ kind }: SessionSignal): SessionSignal {
  if (!["cz", "high", "extra"].includes(kind))
    throw Error("invalid session signal");
  return { kind };
}
export function restoreSession(s: GameState, saved: GameState) {
  const spin = s.spin;
  const old = Reflect.get(saved, "czFreeze");
  if (spin) {
    const won = s.parody?.route !== "session" && sessionWin(s, spin.event);
    if (old !== undefined) {
      Reflect.deleteProperty(spin, "freeze");
      Reflect.deleteProperty(spin, "nextFreeze");
      if (won && !spin.signal)
        spin.signal = {
          kind: s.mode === "extra" ? "extra" : s.high ? "high" : "cz",
        };
    }
    if (spin.signal) {
      spin.signal = restoreSignal(spin.signal);
      if (
        !won ||
        spin.signal.kind !==
          (s.mode === "extra" ? "extra" : s.high ? "high" : "cz")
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
    };
  for (const win of [v, spin?.verdict, s.resultNotice, s.bonusNotice]) {
    if (!win?.won || !win.session) continue;
    win.session = restoreSignal(win.session);
    if (
      win.kind !== "legend" &&
      !(
        win.kind === "judge" &&
        win.session.kind !== "extra" &&
        s.judge?.redOnly
      ) &&
      win.kind !== (win.session.kind === "extra" ? "upper" : "opening")
    )
      throw Error("invalid session destination");
  }
}
