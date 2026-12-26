import type { Setting } from "../engine/types.ts";
import { base } from "./base.ts";
import { role } from "./role.ts";
import { live } from "./live.ts";
export type SkillId =
  | "autoAim"
  | "waitCut"
  | "stageMove"
  | "aimMaster"
  | "autoPlay"
  | "moveSeat"
  | "readSetting"
  | "settingKey"
  | "goldKey"
  | "darkKey"
  | "flagBell"
  | "flagReplay"
  | "flagWeak"
  | "flagCherry"
  | "flagMelon"
  | "flagStrong"
  | "middleChance"
  | "flagMiddle"
  | "flagRed7"
  | "flagBlue7"
  | "flagDual"
  | "chargeCut"
  | "parkPromise"
  | "trainingInvite"
  | "extraPractice"
  | "perfectAttendance"
  | "superSession"
  | "openingBreak"
  | "giftBox"
  | "red7Double"
  | "blue7Up"
  | "rainbowShell"
  | "mineRevival"
  | "dualDriveUp"
  | "updraft"
  | "moonLanding"
  | "rocketStart"
  | "encoreBoost"
  | "festivalBoost"
  | "upperGift"
  | "grandFinale"
  | "doubleRainbow"
  | "relaunch"
  | "moonBlessing";
export type Speech = ["mel" | "nagi", number, string];
export interface SkillLevel {
  n: number;
  cost: number;
  note?: string;
  mark?: string;
  say?: Speech;
  moveAfter?: number;
  multiplier?: number;
  cut?: number;
  misses?: number;
}
export interface Skill {
  id: SkillId;
  name: string;
  branch: "base" | "role" | "live";
  at: [number, number];
  needs: Partial<Record<SkillId, number>>;
  about: string;
  levels: SkillLevel[];
  cond?: { count: "games" | "hits" | "blue"; text: string };
  toggle?: { on: string; off: string };
  charge?: number;
  duration?: number;
  win?: string;
  readsSetting?: boolean;
  settings?: Setting[];
  say?: Speech;
}
export const secrets = [
  { word: "STAR MINE", count: "blue" },
  { word: "グランドフィナーレ", count: "finale" },
  { word: "和楽器セッション", count: "extra" },
  { word: "上位ライブ", count: "top" },
  { word: "DUAL DRIVE", count: "dual" },
] as const;
export const skills = [...base, ...role, ...live];
export const byId = Object.fromEntries(skills.map((s) => [s.id, s]));
export function isSkillId(id: string): id is SkillId {
  return Object.hasOwn(byId, id);
}
