import type { DebugPreferences } from "../debug/preferences.ts";
import type { AtTrack } from "../tracks.ts";
import type { amounts, flags, roles } from "./rules.ts";
import type { emptyMeter } from "./counters.ts";

export type Role = keyof typeof roles;
export type Bonus = keyof typeof amounts;
export type Flag = keyof typeof flags | Role;
export type Random = () => number;
export type Mode = "normal" | "cz" | "extra" | "rush" | "bonus" | "legend";
export type Instrument = "drum" | "guitar";
export type Clip =
  | Instrument
  | "duo"
  | "live"
  | "session"
  | "encore"
  | Bonus
  | "countdown"
  | "legend"
  | "finale";
export type Party = "cz" | "high" | "extra";
export type Outcome =
  | ""
  | Bonus
  | Party
  | "at"
  | "top"
  | "hold"
  | "pass"
  | "legend"
  | "finale"
  | "boost"
  | "prelude"
  | "stamp";
export type Grade = "perfect" | "great" | "good";
export type Meter = ReturnType<typeof emptyMeter>;
export type Meters = Record<number, Meter>;
export type Setting = 1 | 2 | 3 | 4 | 5 | 6;

export interface Attack {
  kind: "blue" | "double" | "countdown";
  step: number;
  notes: number[];
}
export interface Hold {
  left: 1 | 2;
  prize: Exclude<Bonus, "premium"> | "";
  part: number;
}
export interface RushDraw {
  hold?: Hold;
  final?: boolean;
  event?: Hold["prize"];
  up?: boolean;
  consume?: number | null;
}
export interface Points {
  gain: number;
  gifts: number[];
}
export interface Cue {
  track: Instrument | "duo";
  prize: "cz" | "high" | "";
  left: number;
}

// The lever captures the wager and the entire random outcome once. All
// fields needed at the third stop must survive a reload during the spin.
export interface Spin {
  setting: Setting;
  betCost: number;
  forced: boolean;
  role: Role;
  event: Outcome;
  centers: number[];
  stopped: number[];
  revealFrom?: number[];
  nav: number[] | null;
  track: Instrument;
  rush: RushDraw | null;
  attack: Attack | null;
  points: Points | null;
  afterFinale?: boolean;
  reverse?: boolean;
  lock?: 1 | 2 | 3;
  common?: boolean;
  value?: number;
  repeat?: boolean;
  cue?: (Cue & { card?: boolean }) | null;
  boost?: number;
  secret?: boolean;
  stamps?: number | null;
}

interface Performance extends Record<Grade, number> {
  combo: number;
}
interface Live extends Performance {
  game: number;
  anchor: number;
  missed?: number;
  spent: number;
  best: number;
  longest: number;
}
export interface LiveSummary {
  end: number;
  games: number | null;
  paid: number;
  net: number | null;
  chain: number;
  upper: boolean;
  best: boolean;
  longest: number;
  taps: number;
  perfect: number;
}
export interface Score {
  score: number;
  plays: number;
  max: number;
  full: boolean;
}
export type Scores = Partial<Record<string, Score>>;
export type Levels = Record<"music" | "fx", number>;
export interface Preferences {
  manualBet: boolean;
  vibrate: boolean;
  subtitles: "on" | "off";
  moviesMode: "all" | "major" | "off";
  signal: "normal" | "early" | "win";
  setlist: AtTrack | "auto";
  timing: number;
  rhythm: boolean;
  mirror: boolean;
  scrollRate: number;
}
export interface GameState extends Preferences {
  coins: number;
  loan: number;
  games: number;
  at: number;
  hits: number;
  cz: number;
  since: number;
  ceiling: number | null;
  returning: boolean;
  boost: number;
  secret: boolean;
  common: boolean;
  mode: Mode;
  left: number;
  centers: number[];
  positions: number[];
  lastRole: Role | "";
  replay: boolean;
  pay: number;
  spin: Spin | null;
  message: string;
  setting: Setting;
  phase: "" | "intro" | "main" | "st";
  points: number;
  skills: number[];
  doubleNext: boolean;
  hold: Hold | null;
  attack: Attack | null;
  chain: number;
  upper: boolean;
  high: boolean;
  passed: boolean;
  upperTicket: boolean;
  track: Instrument;
  resume: number;
  earned: number;
  best: number;
  live: Live | null;
  lives: LiveSummary[];
  retry: boolean;
  bonusType: Bonus | "legend" | "opening" | "";
  totalIn: number;
  totalOut: number;
  forced: number;
  extra: number;
  top: number;
  legends: number;
  legend: { total: number; gains: number; value: number; plus: boolean } | null;
  history: { g: number; label: string; diff: number }[];
  graph: number[];
  lastClip: Clip | "";
  movies: Partial<Record<Clip, number>>;
  stamps: number | null;
  cue: (Cue & { card?: boolean }) | null;
  bet: boolean;
  scores: Scores;
  records: Partial<Record<Instrument, Performance & { best: number }>>;
  meters: Meters;
  started?: number;
  read?: number;
}
export interface Snapshot {
  s: GameState;
  levels: Partial<Levels>;
  fast: boolean;
  sound: boolean;
  recovered?: boolean;
  debug?: DebugPreferences;
}
