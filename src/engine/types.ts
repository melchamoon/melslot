import type { DailyStage } from "../daily-stage.ts";
import type { Quality } from "../picture-quality.ts";
import type { Setting } from "./settings.ts";
import type { BonusAmount } from "./bonus-amount.ts";
import type { Climb } from "./climb.ts";
import type { Park } from "./park.ts";
import type { Award, Omen, Pledge } from "./pledge.ts";
import type { BoostPhase } from "./boost.ts";
import type { TalkChoice } from "../talks.ts";
import type { TalkHistory } from "../talk-draw.ts";
import type { Scenery } from "../scenery.ts";
import type { Premiere } from "../premiere.ts";
import type { Readout } from "../scene-readout.ts";
import type { SessionOrigin } from "./session-origin.ts";
import type { DebugPreferences } from "../debug/preferences.ts";
import type {
  bonusTypes,
  flags,
  modes,
  outcomes,
  phases,
  roles,
} from "./rules.ts";
import type { ceilings } from "./ceiling.ts";
import type { Instrument } from "./instruments.ts";
export type { Instrument } from "./instruments.ts";
import type { emptyMeter } from "./counters.ts";

export type Role = keyof typeof roles;
export type HoldStory = "count" | "answer" | "unison";
export type StoryLevel = 1 | 3 | 4;
export type Technique = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type JudgeKind = "bonus" | "double" | "blue";
export interface JudgeRight {
  floor: "bonus" | "double";
  boost?: 1 | 2;
  middle?: true;
}
export interface LiveJudge extends JudgeRight {
  redOnly?: true;
  skillSeven?: "red" | "blue";
  step: "win" | "ready" | "seven";
  kind?: JudgeKind;
  setting: Setting;
  drive?: true;
}
export type Verdict =
  | {
      won: true;
      session?: SessionSignal;
      story?: HoldStory;
      rim?: StoryLevel | 5;
      move?: Technique;
      guaranteed?: true;
      kind: Party | "judge" | "opening" | "upper" | Bonus | "legend";
      clip: Clip;
    }
  | {
      won: false;
      story?: HoldStory;
      rim?: StoryLevel | 5;
      move?: Technique;
      guaranteed?: true;
      kind: Party | "song" | "hold";
      continued?: boolean;
      stamp?: true;
    };
export type Seven = "red" | "blue";
/** How to complete a bell with a stop order: the reels in turn, and the seven
    to aim at with the first of them. */
export interface BellAnswer {
  order: number[];
  seven: Seven;
}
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
export type Meter = ReturnType<typeof emptyMeter>;
export type Meters = Record<number, Meter>;
export type { Setting } from "./settings.ts";

export interface SessionSignal {
  kind: Party;
}
export type SessionColor = "blue" | "green" | "red" | "rainbow";
export interface Hold {
  // A story carries an entitlement only. LIVE JUDGE picks the seven later.
  right?: JudgeRight;
  peak?: StoryLevel;
  cutIn?: "none" | "normal" | "red";
  move?: Technique;
  pursuit?: true;
  revival?: "win";
  story?: HoldStory;
  guaranteed?: true;
  vMissed?: true;
  middle?: true;
  total?: 2 | 3 | 4;
  left: 1 | 2 | 3 | 4;
  part: number;
}
// A staged failure can carry the original right across the failure lever.
export interface Rematch {
  story: HoldStory;
  part: number;
  right?: JudgeRight;
}
export interface RushDraw {
  pursuit?: true;
  right?: JudgeRight;
  hold?: Hold;
  final?: boolean;
  up?: boolean;
}
export type StLamp =
  { kind: "lamp"; part: number; level: 1 | 2 } | { kind: "double" };
export interface Gift {
  tone: "white" | "red" | "special" | "max";
  reward: StLamp | "max" | null;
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
  skillFlag?: import("../skills/progress.ts").ReservedFlag;
  stocked?: true;
  verdict?: Verdict;
  setting: Setting;
  betCost: number;
  forced: boolean;
  role: Role;
  event: Outcome;
  centers: number[];
  stopped: number[];
  /** Every bell but a common one has an answer. Only a bonus tells it. */
  answer?: BellAnswer;
  /** Aim assistance caught the first bell on the other half of the reel. */
  assistedBell?: true;
  nav: number[] | null;
  /** The game after a wrong first stop. It draws no prize and moves nothing. */
  idle?: true;
  track: Instrument;
  rush: RushDraw | null;
  points: Points | null;
  // The first game that pays a bonus. Its start title covers the words.
  opens?: true;
  afterFinale?: boolean;
  // A V ticket skips the festival challenge. Store its 1/32 at the lever.
  ticketDrive?: boolean;
  signal?: SessionSignal;
  sessionOrigin?: SessionOrigin;
  common?: boolean;
  // An award won in normal play without a practice. Paid three games later.
  pledge?: Award;
  // How a direct win or the ceiling will lead there. A middle cherry has none.
  omen?: Omen;
  value?: number;
  repeat?: boolean;
  cue?: Cue | null;
  park?: Park;
  boost?: number;
  boostView?: BoostPhase;
  // Which conversation leads to the training room. Fixed on its first lever.
  boostTalk?: string;
  // The conversation of this game. Painting never draws another one.
  talk?: TalkChoice;
  stamps?: number | null;
}

interface Live {
  game: number;
  anchor: number;
  missed?: number;
  spent: number;
  best: number;
}
export interface LiveSummary {
  end: number;
  games: number;
  paid: number;
  net: number;
  chain: number;
  upper: boolean;
  best: boolean;
}
export type Levels = Record<"music" | "fx", number>;
export interface SceneHold {
  parkTurn?: number;
  // The last picture of the promise, up to the reversal of the reels.
  pledge?: true;
  omen?: Omen;
  story?: HoldStory;
  guaranteed?: true;
  hotQuestion?: boolean;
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
export interface GameState {
  skills?: import("../skills/progress.ts").SkillProgress;
  shrine?: import("./shrine.ts").Shrine;
  parody?: import("./parody.ts").Parody;
  cherryStock?: number;
  run?: import("./session-run.ts").SessionRun;
  daily: DailyStage;
  vibrate: boolean;
  skipParody: boolean;
  scene?: SceneHold;
  // A public line on the idle reels, never a second copy of a draw.
  reply?: { game: number; strong: boolean } & (
    TalkChoice | { speaker: "M" | "N"; text: string }
  );
  // Conversations already shown. Optional, so older saves stay valid.
  talks?: TalkHistory;
  // The picture chosen on arriving at the place on screen.
  scenery?: Scenery;
  // The picture behind an announced bonus, for that card only.
  premiere?: Premiere;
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
  // A live has ended since the last reset, so the next first game opens in
  // the park. Optional, so older saves stay valid.
  liveEnded?: true;
  // The promise of a bonus already won. Optional, so older saves stay valid.
  pledge?: Pledge;
  boost: number;
  boostView: BoostPhase;
  boostTalk?: string;
  // The words above were answered by a rare role, so they stay red.
  boostRare?: true;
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
  // A replay can open the result without placing a paid bet.
  resultBet: boolean;
  bonusProgress: BonusResult | null;
  bonusResult: BonusResult | null;
  judge: LiveJudge | null;
  amount: BonusAmount | null;
  amountResult: {
    kind: "blue";
    value: number;
    last: 0;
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
  stLamps: number[];
  doubleNext: boolean;
  hold: Hold | null;
  rematch: Rematch | null;
  chain: number;
  upper: boolean;
  high: boolean;
  upperTicket: boolean;
  track: Instrument;
  resume: number;
  earned: number;
  best: number;
  live: Live | null;
  lives: LiveSummary[];
  bonusType: (typeof bonusTypes)[number];
  totalIn: number;
  totalOut: number;
  forced: number;
  extra: number;
  top: number;
  legends: number;
  /** `climb` exists from the win of DUAL DRIVE until its medals are paid. */
  legend: {
    total: number;
    gains: number;
    value: number;
    climb?: Climb;
  } | null;
  history: { g: number; label: string; diff: number }[];
  graph: number[];
  lastClip: Clip | "";
  finales: number;
  finaleDrive: boolean;
  stamps: number | null;
  cue: Cue | null;
  bet: boolean;
  /** Idle games still to come, one for each game whose first stop was not the
      left without navigation. Optional, so older saves stay valid. */
  penalty?: number;
  meters: Meters;
}
export interface Snapshot {
  s: GameState;
  levels: Partial<Levels>;
  sound: boolean;
  quality?: Quality;
  recovered?: boolean;
  debug?: DebugPreferences;
}
