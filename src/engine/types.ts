import type { BonusAmount } from "./bonus-amount.ts";
import type { Park } from "./park.ts";
import type { BoostPhase } from "./boost.ts";
import type { Readout } from "../scene-readout.ts";
import type { SessionOrigin } from "./session-origin.ts";
import type { DebugPreferences } from "../debug/preferences.ts";
import type { AtTrack } from "../tracks.ts";
import type {
  bonusTypes,
  flags,
  modes,
  moviesModes,
  outcomes,
  phases,
  roles,
  signalModes,
  subtitleModes,
} from "./rules.ts";
import type { ceilings } from "./normal.ts";
import type { instruments } from "../chart.ts";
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
  setting: Setting;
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
export type Bonus = JudgeKind;
export type BonusNotice = Extract<Verdict, { won: true }> & {
  kind: "judge" | "opening" | Bonus | "legend";
};
export interface BonusResult {
  kind: Exclude<BonusNotice["kind"], "judge">;
  clip: Clip;
  paid: number;
  games: number;
}
export type Flag = keyof typeof flags;
export type Random = () => number;
export type Mode = (typeof modes)[number];
export type Instrument = (typeof instruments)[number];
export type Clip =
  | Instrument
  | "duo"
  | "live"
  | "session"
  | "encore"
  | Bonus
  | "premium"
  | "legend"
  | "finale";
export type Party = "cz" | "high" | "extra";
export type Outcome = (typeof outcomes)[number];
export type Grade = "perfect" | "great" | "good";
export type Meter = ReturnType<typeof emptyMeter>;
export type Meters = Record<number, Meter>;
export type Setting = 1 | 2 | 3 | 4 | 5 | 6;

// The lever freeze of every session.
export type FreezeColor = "blue" | "yellow" | "green" | "red" | "rainbow";
export interface Hold {
  // A story carries an entitlement only. LIVE JUDGE picks the seven later.
  right?: JudgeRight;
  peak?: StoryLevel;
  onWin?: StoryLevel;
  cut?: FinalCut;
  cutRoll?: number;
  story?: HoldStory;
  guaranteed?: true;
  middle?: true;
  // Local presets only: the game behind the failure card always wins.
  overturn?: true;
  total?: 2 | 3 | 4 | 5 | 6;
  left: 1 | 2 | 3 | 4 | 5 | 6;
  part: number;
}
// The failure card's game still belongs to the lost story. It draws like
// a story game, with no new story, and spends the story's single ST game.
export interface Rematch {
  story: HoldStory;
  part: number;
  overturn?: true;
}
export interface RushDraw {
  right?: JudgeRight;
  hold?: Hold;
  final?: boolean;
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
  points: Points | null;
  openingSkill?: Skill;
  afterFinale?: boolean;
  // A V ticket can skip all ten extra games. Store its 1/32 at the lever.
  ticketDrive?: boolean;
  // A lost last game of wagakki that comes back with a rainbow freeze.
  revive?: boolean;
  // Shown on this lever: the freeze decided by the previous game's role.
  freeze?: FreezeColor;
  // Decided on this lever from this role. It plays on the next lever.
  nextFreeze?: FreezeColor;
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
  subtitles: (typeof subtitleModes)[number];
  moviesMode: (typeof moviesModes)[number];
  signal: (typeof signalModes)[number];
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
  ceiling: (typeof ceilings)[number] | null;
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
  phase: (typeof phases)[number];
  points: number;
  boxes: Gift[];
  accel: 0 | 1 | 2;
  accelLeft: number;
  skills: number[];
  doubleNext: boolean;
  hold: Hold | null;
  rematch: Rematch | null;
  chain: number;
  upper: boolean;
  high: boolean;
  passed: boolean;
  czAnnounced: boolean;
  czFreeze: FreezeColor | "";
  upperTicket: boolean;
  track: Instrument;
  resume: number;
  earned: number;
  best: number;
  live: Live | null;
  lives: LiveSummary[];
  retry: boolean;
  bonusType: (typeof bonusTypes)[number];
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
