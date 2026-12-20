import type { Draft } from "./draw-fields.ts";
import { describe } from "./draw-plans.ts";
import type { Flag } from "../engine/types.ts";
import { isFlag } from "../engine/rules.ts";

export interface DebugPreferences {
  force: Flag | "";
  fixedStory?: true;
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
  debug?: Partial<Record<keyof DebugPreferences, unknown>>;
}
function isPause(v: unknown): v is DebugPreferences["autoPause"] {
  return typeof v === "string" && Object.hasOwn(pauses, v);
}
// Reconstruct from the same bounds and option lists as the local UI.
// Never copy saved strings or unknown keys directly to form markup.
function restored(flag: Flag, raw: unknown): Draft | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const migrated =
    (flag === "cz" || flag === "high" || flag === "extra") &&
    Reflect.get(raw, "freeze") === "yellow"
      ? { ...raw, freeze: "green" }
      : raw;
  const { plan, data } = describe(flag, migrated);
  if (
    !plan ||
    !Object.keys(data).every((key) => Reflect.get(migrated, key) === data[key])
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
  // Never resume a running auto.
  const props =
    saved?.debug && typeof saved.debug === "object" ? saved.debug : {};
  const autoSpeed = "autoSpeed" in props ? props.autoSpeed : 1;
  const autoLimit = "autoLimit" in props ? props.autoLimit : 0;
  const autoPause = "autoPause" in props ? props.autoPause : "never";
  const force = saved?.debug?.force;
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
    ...(props.fixedStory === true ? { fixedStory: true as const } : {}),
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
