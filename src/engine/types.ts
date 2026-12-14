import type { BonusAmount } from "./bonus-amount.ts";
import type { Park } from "./park.ts";
import type { BoostPhase } from "./boost.ts";
import type { Readout } from "../scene-readout.ts";
import type { SessionOrigin } from "./session-origin.ts";
import type { DebugPreferences } from "../debug/preferences.ts";
import type { AtTrack } from "../tracks.ts";
import type { amounts, flags, roles } from "./rules.ts";
import type { emptyMeter } from "./counters.ts";

export type Role = keyof typeof roles;
export type HoldStory = "count" | "answer" | "unison";
export type StoryLevel = 1 | 2 | 3 | 4 | 5;
export type FinalCut = "none" | "normal" | "red";
export type JudgeKind = "bonus" | "double" | "blue";
export interface JudgeRight {
  floor: "bonus" | "double";
  boost?: 1 | 2;
  middle?: true;
}
export interface LiveJudge extends JudgeRight {
  step: "win" | "live" | "ready" | "seven";
  kind?: JudgeKind;
  setting?: Setting;
}
export type Verdict =
  | {
      won: true;
      story?: HoldStory;
      guaranteed?: true;
      kind: Party | "judge" | "opening" | "upper" | Bonus | "legend";
      clip: Clip;
    }
  | {
      won: false;
      story?: HoldStory;
      guaranteed?: true;
      kind: Party | "song" | "hold";
      continued?: boolean;
      stamp?: true;
    };
export type Bonus = keyof typeof amounts;
export type BonusNotice = Extract<Verdict, { won: true }> & {
  kind: "judge" | "opening" | Bonus | "legend";
};
export interface BonusResult {
  kind: Exclude<BonusNotice["kind"], "judge">;
  clip: Clip;
  paid: number;
  games: number;
  partial?: true;
}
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
  | "judge"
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

export type SessionActor = "M" | "N";
export type LockColor = "white" | "blue" | "green" | "red";
export interface SessionCut {
  reveal: "none" | "now" | "revive";
  actor?: SessionActor;
  echo?: boolean;
  first?: LockColor;
  second?: LockColor;
}
export interface Attack {
  kind: "blue" | "countdown";
  step: number;
  notes: number[];
}
export interface Hold {
  // A live story carries an entitlement only. prize is for legacy saves
  // and direct developer presets that already picked a specific bonus.
  pending?: true;
  right?: JudgeRight;
  peak?: StoryLevel;
  onWin?: StoryLevel;
  cut?: FinalCut;
  cutRoll?: number;
  story?: HoldStory;
  guaranteed?: true;
  middle?: true;
  total?: 2 | 3 | 4 | 5 | 6;
  left: 1 | 2 | 3 | 4 | 5 | 6;
  prize: Exclude<Bonus, "premium"> | "";
  part: number;
}
export interface RushDraw {
  right?: JudgeRight;
  hold?: Hold;
  final?: boolean;
  event?: Hold["prize"];
  up?: boolean;
}
export type Skill =
  { kind: "lamp"; part: number; level: 1 | 2 } | { kind: "double" };
export interface Gift {
  tone: "white" | "red" | "special" | "max";
  reward: Skill | "max" | null;
}
export interface Points {
  gain: number;
  gifts: Gift[];
  accelerate?: boolean;
}
export type Hint = 0 | 1 | 2 | 3;
export type Route = "short" | "skip" | "retry";
export interface Cue {
  card?: boolean;
  course?: {
    target: 8 | 16;
    route: Route;
    marks: Hint[];
    previous?: Hint[];
    continued?: "skip" | "retry";
    fixedTrack?: Instrument | "duo";
    nextHint?: Hint;
  };
  track: Instrument | "duo";
  prize: "cz" | "high" | "";
  left: number;
}

// The lever captures the wager and the entire random outcome once. All
// fields needed at the third stop must survive a reload during the spin.
export interface Spin {
  verdict?: Verdict;
  setting: Setting;
  betCost: number;
  forced: boolean;
  role: Role;
  event: Outcome;
  centers: number[];
  stopped: number[];
  nav: number[] | null;
  track: Instrument;
  rush: RushDraw | null;
  attack: Attack | null;
  points: Points | null;
  openingSkill?: Skill;
  afterFinale?: boolean;
  // A V ticket can skip all ten extra games. Store its 1/32 at the lever.
  ticketDrive?: boolean;
  upperDrawn?: boolean;
  lock?: 1 | 2 | 3;
  session?: SessionCut;
  sessionOrigin?: SessionOrigin;
  common?: boolean;
  value?: number;
  repeat?: boolean;
  cue?: Cue | null;
  park?: Park;
  boost?: number;
  boostView?: BoostPhase;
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
export interface SceneHold {
  parkTurn?: number;
  storyLevel?: StoryLevel;
  story?: HoldStory;
  guaranteed?: true;
  readout?: Readout;
  mode: Mode;
  phase: GameState["phase"];
  since: number;
  upper: boolean;
  bonusType: GameState["bonusType"];
  left: number;
  cue?: Cue;
  legend?: NonNullable<GameState["legend"]>;
}
export interface GameState extends Preferences {
  scene?: SceneHold;
  // A public line on the idle reels, never a second copy of a draw.
  reply?: { game: number; text: string; strong: boolean };
  coins: number;
  loan: number;
  games: number;
  at: number;
  hits: number;
  cz: number;
  since: number;
  ceiling: number | null;
  returning: boolean;
  park: Park | null;
  boost: number;
  boostView: BoostPhase;
  secret: boolean;
  common: boolean;
  mode: Mode;
  left: number;
  centers: number[];
  positions: number[];
  lastRole: Role | "";
  verdict: Verdict | null;
  // The previous result remains visible through settlement, even when
  // the next award is already pending in verdict.
  resultNotice: Verdict | null;
  bonusNotice: BonusNotice | null;
  bonusProgress: BonusResult | null;
  bonusResult: BonusResult | null;
  judge: LiveJudge | null;
  amount: BonusAmount | null;
  amountResult: {
    kind: "blue";
    value: number;
    last?: number;
  } | null;
  replay: boolean;
  pay: number;
  spin: Spin | null;
  message: string;
  setting: Setting;
  phase: "" | "intro" | "main" | "st";
  points: number;
  boxes: Gift[];
  accel: 0 | 1 | 2;
  accelLeft: number;
  skills: number[];
  doubleNext: boolean;
  hold: Hold | null;
  attack: Attack | null;
  chain: number;
  upper: boolean;
  high: boolean;
  passed: boolean;
  czAnnounced: boolean;
  czActor: SessionActor | "";
  upperTicket: boolean;
  legacyUpgrade: boolean;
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
  cue: Cue | null;
  bet: boolean;
  scores: Scores;
  records: Partial<Record<Instrument, Performance & { best: number }>>;
  meters: Meters;
  read?: number;
}
export interface Snapshot {
  s: GameState;
  levels: Partial<Levels>;
  sound: boolean;
  recovered?: boolean;
  debug?: DebugPreferences;
}
