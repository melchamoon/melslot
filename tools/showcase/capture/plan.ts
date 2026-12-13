import type {
  Clip,
  Flag,
  GameState,
  Instrument,
  JudgeKind,
} from "../../../src/engine/types.ts";
import type { Page } from "@playwright/test";

export type Action = Flag | "";
export type Chapter = [name: string, music: string | null];
export type Finale = "hush" | "gather" | "last";
export interface Options {
  rng?: number;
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
  choose: (kind: JudgeKind) => Promise<GameState>;
}
export interface Controls extends Omit<Timeline, "choose" | "visibleTitle"> {
  page: Page;
  snapshot: () => Promise<GameState>;
  tap: (selector: string, delay?: number) => Promise<number>;
  setFlag: (flag: Action, rng?: number, scene?: string) => Promise<void>;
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
  pictureAt?: number;
} & Record<string, unknown>;
