import type { Flag } from "../engine/types.ts";
import { isFlag } from "../engine/rules.ts";

export interface DebugPreferences {
  force: Flag | "";
  autoSpeed: 1 | 2 | 4;
  autoLimit: number;
  autoPause: "never" | "cz" | "at" | "bonus" | "premium";
}
export const limits = [0, 10, 30, 100, 300, 1000];
export const pauses = {
  never: "停止しない",
  cz: "CZ・AT・大当たり",
  at: "AT・大当たり",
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
  return {
    force: typeof force === "string" && isFlag(force) ? force : "",
    autoSpeed: autoSpeed === 2 || autoSpeed === 4 ? autoSpeed : 1,
    autoLimit:
      typeof autoLimit === "number" && limits.includes(autoLimit)
        ? autoLimit
        : 0,
    autoPause: isPause(autoPause) ? autoPause : "never",
  };
}
