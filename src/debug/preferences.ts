import type { Draft } from "./draw-fields.ts";
import { describe } from "./draw-plans.ts";
import type { Flag } from "../engine/types.ts";
import { isFlag } from "../engine/rules.ts";
import { type TalkChoice, validChoice } from "../talks.ts";
import {
  type ClimbLuck,
  isClimbLuck,
  isSkyLuck,
  type PayNote,
  payNote,
  type SkyLuck,
} from "./stages.ts";

export interface DebugPreferences {
  force: Flag | "";
  skipParkGate?: true;
  fixedStory?: true;
  details?: Draft;
  judge?: Draft;
  // A talk of one game can also be booked with a third stop to practice.
  talk?: TalkChoice & { practice?: true };
  inFlight?: { flag: Flag; details: Draft };
  /** A setting of the menu, like those of the auto below. */
  skyLuck?: SkyLuck;
  climbLuck?: ClimbLuck;
  payNote?: PayNote;
  autoSpeed: (typeof autoSpeeds)[number];
  autoLimit: number;
  autoPause: "never" | "cz" | "at" | "bonus" | "premium";
}
export const autoSpeeds = [1, 2, 4, 8, 16, 32] as const;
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
export function restored(flag: Flag, raw: unknown): Draft | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const { plan, data } = describe(flag, raw);
  if (
    !plan ||
    Object.keys(raw).length !== Object.keys(data).length ||
    !Object.keys(data).every((key) => Reflect.get(raw, key) === data[key])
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
    ...(props.skipParkGate === true ? { skipParkGate: true as const } : {}),
    ...(props.fixedStory === true ? { fixedStory: true as const } : {}),
    ...(details ? { details } : {}),
    ...(active ? { inFlight: active } : {}),
    ...(judge ? { judge } : {}),
    ...(isSkyLuck(props.skyLuck) ? { skyLuck: props.skyLuck } : {}),
    ...(isClimbLuck(props.climbLuck) ? { climbLuck: props.climbLuck } : {}),
    ...(payNote(props.payNote) ? { payNote: payNote(props.payNote) } : {}),
    ...(!selected && validChoice(props.talk)
      ? {
          talk: {
            id: props.talk.id,
            ...(props.talk.ending ? { ending: props.talk.ending } : {}),
            ...(Reflect.get(props.talk, "practice") === true
              ? { practice: true as const }
              : {}),
          },
        }
      : {}),
    autoSpeed: autoSpeeds.find((speed) => speed === autoSpeed) ?? 1,
    autoLimit:
      typeof autoLimit === "number" && limits.includes(autoLimit)
        ? autoLimit
        : 0,
    autoPause: isPause(autoPause) ? autoPause : "never",
  };
}
