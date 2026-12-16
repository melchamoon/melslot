import type {
  Clip,
  Flag,
  GameState,
  Instrument,
  JudgeKind,
} from "../../../src/engine/types.ts";
import type { Page } from "@playwright/test";

export type Action = Flag | "";
// A natural draw can use different rolls for the role and its conversion.
export type Roll = number | readonly [role: number, following: number];
export function splitRoll(roll: Roll) {
  return typeof roll === "number" ? ([roll, roll] as const) : roll;
}
export type Chapter = [name: string, music: string | null];
export type Finale = "hush" | "gather" | "last";
export interface Options {
  rng?: Roll;
  pre?: number;
  tick?: number;
  end?: number;
  rests?: number[];
  input?: "buttons" | "panel" | "lever";
  scene?: string;
  launch?: Chapter | null;
  clip?: Clip | "";
  practiceArt?: Instrument;
  proof?: Record<number, string>;
  score?: boolean;
  promise?: boolean;
  ending?: Finale;
  resultShot?: boolean;
}
export interface Timeline {
  play: (flag: Action, options?: Options) => Promise<GameState>;
  mark: (name: string, music: string | null, time?: number) => void;
  wait: (ms: number) => Promise<void>;
  visibleTitle: (pattern: RegExp) => Promise<void>;
  revealDrive: () => Promise<GameState>;
  choose: (kind: JudgeKind) => Promise<GameState>;
}
export interface Controls extends Omit<
  Timeline,
  "choose" | "visibleTitle" | "revealDrive"
> {
  page: Page;
  snapshot: () => Promise<GameState>;
  tap: (selector: string, delay?: number) => Promise<number>;
  setFlag: (flag: Action, rng?: Roll, scene?: string) => Promise<void>;
  effects: {
    key: string;
    time: number;
    cap?: number;
    trigger?: "seven-landing" | "blue-add";
  }[];
}
export type Evidence = {
  kind: string;
  time: number;
} & Record<string, unknown>;
