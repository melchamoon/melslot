import type { Draft } from "./draw-fields.ts";
import { describe } from "./draw-plans.ts";
import type { Flag } from "../engine/types.ts";
import { isFlag } from "../engine/rules.ts";

export interface DebugPreferences {
  force: Flag | "";
  details?: Draft;
  judge?: Draft;
  inFlight?: { flag: Flag; details: Draft };
  autoSpeed: 1 | 2 | 4;
  autoLimit: number;
  autoPause: "never" | "cz" | "at" | "bonus" | "premium";
}
export const limits = [0, 10, 30, 100, 300, 1000];
export const pauses = {
  never: "停止しない",
  cz: "セッション・ST・大当たり",
  at: "ST・大当たり",
  bonus: "大当たり",
  premium: "プレミア・特化ゾーン",
};

interface SavedOptions {
  s?: object;
  debug?: Partial<Record<keyof DebugPreferences, unknown>>;
  force?: unknown;
}
function isPause(v: unknown): v is DebugPreferences["autoPause"] {
  return typeof v === "string" && Object.hasOwn(pauses, v);
}
// Older presets could jump directly to the selected colour on the last lever.
// Only migrate lengths and remaining counts the previous editor actually offered.
function previousStory(raw: object, peak: number) {
  const total: unknown = Reflect.get(raw, "holdTotal");
  const left: unknown = Reflect.get(raw, "holdLeft");
  if (total === "auto") return left === undefined;
  return (
    typeof total === "string" &&
    /^[2-5]$/.test(total) &&
    Number(total) <= peak &&
    typeof left === "string" &&
    /^[1-5]$/.test(left) &&
    Number(left) <= Number(total)
  );
}
// Reconstruct from the same bounds and option lists as the local UI.
// Never copy saved strings or unknown keys directly to form markup.
function restored(flag: Flag, raw: unknown): Draft | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  if (flag === "boost" && !Object.hasOwn(raw, "boostPhase"))
    return restored(flag, { ...raw, boostPhase: "first" });
  // Old queues could hold a win until the last game of a CZ.
  if (flag === "cz" || flag === "high" || flag === "extra") {
    const result = Reflect.get(raw, "result");
    if (result === "late" || result === "passed")
      return restored(flag, {
        ...raw,
        result: "now",
        ...(result === "passed" ? { lock: "0" } : {}),
      });
  }
  // Saved ST reservations used the original fixed two-game HOLD.
  if (
    (flag === "hold" || flag === "at" || flag === "top") &&
    ["intro", "main", "st"].includes(String(Reflect.get(raw, "phase"))) &&
    Object.hasOwn(raw, "holdLeft") &&
    !Object.hasOwn(raw, "story") &&
    !Object.hasOwn(raw, "holdTotal")
  )
    return restored(flag, {
      ...raw,
      story: "auto",
      holdTotal: "2",
      holdV: "off",
    });
  const { plan, data } = describe(flag, raw);
  if (
    plan?.zone === "at" &&
    plan.hold?.peak &&
    previousStory(raw, plan.hold.peak)
  )
    return restored(flag, {
      ...raw,
      holdTotal: data.holdTotal,
      holdLeft: data.holdTotal,
    });
  // Older direct second-half reservations could only start with a white
  // first block. A partially saved or out-of-range block is still invalid.
  const legacy = !Object.keys(raw).some((key) => key.startsWith("markFirst"));
  if (
    !plan ||
    !Object.keys(data).every(
      (key) =>
        // Older presets used their turn count and had no cut-in selector.
        ((key === "holdPeak" || key === "holdCut") &&
          !Object.hasOwn(raw, key)) ||
        (legacy && key.startsWith("markFirst") && data[key] === "0") ||
        Reflect.get(raw, key) === data[key],
    )
  )
    return undefined;
  return data;
}
function inFlight(value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    !("flag" in value) ||
    !("details" in value)
  )
    return undefined;
  const { flag, details } = value;
  if (typeof flag !== "string" || !isFlag(flag)) return undefined;
  const data = restored(flag, details);
  return data ? { flag, details: data } : undefined;
}
export function debugPreferences(saved?: SavedOptions): DebugPreferences {
  // In older local saves, auto options lived on the state and the
  // one-shot flag was stored alongside it. Never resume a running auto.
  const props =
    saved?.debug && typeof saved.debug === "object"
      ? saved.debug
      : (saved?.s ?? {});
  const autoSpeed = "autoSpeed" in props ? props.autoSpeed : 1;
  const autoLimit = "autoLimit" in props ? props.autoLimit : 0;
  const autoPause = "autoPause" in props ? props.autoPause : "never";
  const force = saved?.debug?.force ?? saved?.force;
  const selected = typeof force === "string" && isFlag(force) ? force : "";
  const details = selected
    ? restored(selected, saved?.debug?.details)
    : undefined;
  const active = inFlight(saved?.debug?.inFlight);
  const judge = saved?.debug?.judge
    ? restored("judge", saved.debug.judge)
    : undefined;
  return {
    force: selected,
    ...(details ? { details } : {}),
    ...(active ? { inFlight: active } : {}),
    ...(judge ? { judge } : {}),
    autoSpeed: autoSpeed === 2 || autoSpeed === 4 ? autoSpeed : 1,
    autoLimit:
      typeof autoLimit === "number" && limits.includes(autoLimit)
        ? autoLimit
        : 0,
    autoPause: isPause(autoPause) ? autoPause : "never",
  };
}
