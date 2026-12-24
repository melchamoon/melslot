import { pendingSession } from "./engine/session-signal.ts";
import type { SceneView } from "./scene-view.ts";
import type { GameState } from "./engine/types.ts";
import type { Beat, Speaker } from "./talk-script.ts";
import { latest } from "./engine/results.ts";
import { playingResult } from "./verdict-still.ts";
import { leftVictory } from "./engine/reels.ts";
import { inPractice, practiceChange, songEnded } from "./engine/practice.ts";
import { stageVoices } from "./st-voices.ts";
import { screenPlace } from "./story.ts";
import { parkDisplay, type ParkTone } from "./engine/park.ts";
import { parkCall, parkLine } from "./night-park.ts";
import { invitation, rareInvite } from "./training-room.ts";
import { shownOmen } from "./engine/pledge.ts";
import { rareRole } from "./engine/rules.ts";
import { inviting, storyBeat, talkPool } from "./talk-pool.ts";
import { omenArt, omenLine } from "./omen-lines.ts";
import { pledgeLine, vowArt } from "./pledge-lines.ts";
import { practiceBeat, talkArt, talkBeat, validChoice } from "./talks.ts";

export interface Line extends Beat {
  strong: boolean;
  park?: ParkTone;
}
function line(text = "", speaker: Speaker | "" = "", strong = false): Line {
  return { text, speaker, strong };
}
type Exchange = readonly ["M" | "N", string, string];
// This is presentation only. A reply follows the second stop, even on a
// restored spin. Choosing a line never advances the lottery's random stream.
const scenes = {
  extra: [
    ["M", "太鼓で合図を送るね！", "三味線で返すよ。"],
    ["N", "三味線の音、聴こえる？", "うん。太鼓、重ねるね！"],
    ["M", "太鼓のふちで刻むよ。", "そこに一の糸を重ねる！"],
    ["N", "三の糸、鳴らすよ！", "和太鼓もいっしょに！"],
  ],
  ...stageVoices,
  bonus: [
    ["M", "今の、両足で踏めた！", "今のキック、響いたよ！"],
    ["N", "次の小節、見て！", "まだ上に行けるね！"],
  ],
  // With a full gauge there is nothing left to gain, so only enjoy the show.
  bonusFull: [
    ["M", "今の一打、気持ちいい！", "奥の席まで届いてるよ。"],
    ["N", "指が勝手に走ってく！", "そのまま、好きに弾いて！"],
    ["M", "見て、客席が跳ねてる！", "床まで揺れてるね。"],
    ["N", "このソロ、まだ続けたい。", "いいよ、リズムは守るから！"],
    ["M", "いまの決め、揃ったね！", "目、合わせてなかったのに。"],
    ["N", "める、ずっと笑ってる。", "だって、ずっと楽しいもん！"],
  ],
} as const satisfies Record<string, readonly Exchange[]>;

// The dialogue reserved for the current rare role can be displaced by
// a running story or a result belonging to an earlier wager.
export function rareNavigation(s: GameState): boolean {
  const spin = s.spin;
  if (
    !spin ||
    spin.nav ||
    spin.idle ||
    (!rareRole(spin.role) && spin.role !== "middleCherry")
  )
    return false;
  const park = parkDisplay(s);
  if (
    s.pledge ||
    s.judge ||
    s.amount ||
    s.verdict ||
    playingResult(s) ||
    s.mode === "finale" ||
    s.mode === "legend" ||
    (park && (park.quiet || park.tone === "normal")) ||
    s.hold?.story ||
    practiceChange(s)
  )
    return true;
  if (park) return false;
  // A fresh boost tease already announces the rare role. Its following
  // exchanges and the songs keep their words and turn red instead.
  if (inviting(s)) return spin.boostView !== "first" && !rareInvite(spin);
  if (s.mode === "normal" && s.cue && !inPractice(s.cue))
    return !rareRole(spin.role);
  return !storyBeat(s);
}

// Any of the song's exchanges can come before these, so they only react.
const bridges = {
  drum: ["このまま、乗ってくよ！", "次の頭、合わせるね！"],
  guitar: ["リフが返ってきた！", "まだ弦が震えてる…"],
  duo: ["ナギ、息ぴったり！", "最後は、同じ音で！"],
};

// These replies need information from the spin (including missed roles) that
// is gone after settlement. Only published words can return from a save.
const published = new Set<string>();
for (const scene of Object.values(scenes))
  for (const [lead, , reply] of scene)
    published.add((lead === "M" ? "N" : "M") + reply);

function talkStrong(s: GameState) {
  const { spin } = s;
  if (!spin) return false;
  const pool = talkPool(s);
  return (
    pool === "breaks" ||
    spin.role === "strong" ||
    (!!pool?.startsWith("song.") && rareRole(spin.role))
  );
}

// The words on screen when the last reel stops stay until the next lever.
export function closingReply(s: GameState): GameState["reply"] {
  const spin = s.spin;
  if (
    spin?.stopped.length !== 2 ||
    spin.idle ||
    playingResult(s) ||
    s.judge ||
    s.amount
  )
    return undefined;
  const game = s.games + 1;
  // The song has its own caption between two games.
  if (
    spin.talk &&
    (!spin.pledge || spin.omen) &&
    !talkPool(s)?.startsWith("song.")
  )
    return { game, ...spin.talk, strong: talkStrong(s) };
  const { text, speaker, strong } = playLine(s);
  if ((speaker !== "M" && speaker !== "N") || !published.has(speaker + text))
    return undefined;
  return { game, speaker, text, strong };
}

function restoredReply(reply: NonNullable<GameState["reply"]>) {
  const { game, strong } = reply;
  if (typeof strong !== "boolean") return undefined;
  if ("id" in reply) {
    if (!validChoice(reply)) return undefined;
    const { id, ending } = reply;
    return { game, id, ...(ending ? { ending } : {}), strong };
  }
  const { speaker, text } = reply;
  return published.has(speaker + text)
    ? { game, speaker, text, strong }
    : undefined;
}

export function keepReply(s: GameState, reply: GameState["reply"]) {
  delete s.reply;
  // Both outcomes keep the final exchange until the result lever.
  const session = pendingSession(s.verdict);
  if (
    !reply ||
    reply.game !== s.games ||
    !s.games ||
    s.spin ||
    (s.verdict && !session) ||
    playingResult(s) ||
    s.bonusResult ||
    s.judge ||
    s.amount ||
    s.amountResult ||
    s.legend?.value ||
    s.scene?.legend?.value ||
    (!session && s.mode === "bonus" && s.message) ||
    latest(s) ||
    (s.hold?.guaranteed && s.hold.left === s.hold.total)
  )
    return;
  const kept = restoredReply(reply);
  if (kept) s.reply = kept;
}

// Pictures the rest of this conversation can show, for fetching ahead.
export function comingArt(s: GameState) {
  const shown = shownOmen(s);
  if (shown) return omenArt(shown);
  const omen = s.spin?.omen ?? s.pledge?.omen;
  if (!omen && (s.spin?.pledge || s.pledge)) return vowArt;
  const invite = invitation(s);
  const choice = invite ?? s.spin?.talk;
  const names = choice ? talkArt(choice) : [];
  if (parkDisplay(s)?.tone === "special") names.push("park");
  // Every stay in the training room can end on the raised sticks.
  if (screenPlace(s) === "training-room") names.push("count");
  // The next lever may already need the first of them.
  if (omen) names.push(...omenArt(omen));
  return names;
}

export function playLine(s: SceneView): Line {
  const promise = omenLine(s) ?? pledgeLine(s);
  if (promise) return { ...line(), ...promise };
  if (s.mode === "finale" || s.mode === "legend" || s.spin?.nav || songEnded(s))
    return line();
  return s.practiceNext ? practiceCall(s) : currentLine(s);
}

// This takes the place of a conversation's last line, so it goes on from the
// words at the second stop. After a silent game it is only a call. A plain
// speech bubble makes no promise about the coming challenge.
function practiceCall(s: SceneView): Line {
  const training = screenPlace(s) === "training-room";
  const park = parkDisplay(s);
  const held = s.reply?.game === s.games && "id" in s.reply ? s.reply.id : "";
  return {
    ...line(training ? "せーの、合わせてみよ！" : "よし、練習いこう！", "M"),
    ...(training ? { art: "count" } : {}),
    ...(park
      ? parkCall(park)
      : (invitation(s)?.practice ?? practiceBeat(held))),
    strong: true,
  };
}

function currentLine(s: GameState): Line {
  const spin = s.spin;
  const park = parkDisplay(s);
  if (park)
    return park.quiet ? line() : parkLine(park, spin?.stopped.length ?? 3);
  if (inviting(s))
    return {
      ...line(),
      ...invitation(s)?.beat,
      strong: spin ? rareInvite(spin) : !!s.boostRare,
    };
  if (s.hold?.story && (spin || s.hold.left !== s.hold.total)) return line();
  if (practiceChange(s)) return line();
  if (!spin && s.mode === "normal" && s.cue && !inPractice(s.cue)) {
    if (s.cue.left === 3) return line("演奏成功でセッションへ！");
    return line(
      bridges[s.cue.track][2 - s.cue.left],
      s.cue.left === 2 ? "M" : "N",
    );
  }
  if (!spin) {
    const held = s.reply;
    if (held?.game !== s.games) return line();
    const { strong } = held;
    if ("id" in held) return { ...line(), ...talkBeat(held, 3), strong };
    return line(held.text, held.speaker, strong);
  }
  if (spin.talk)
    return {
      ...line(),
      ...talkBeat(spin.talk, spin.stopped.length),
      strong: talkStrong(s),
    };
  if (!s.hold && leftVictory(s, spin)) return line();
  const scene = storyBeat(s);
  const spoken: Partial<Record<string, readonly Exchange[]>> = scenes;
  const variations = scene && spoken[scene];
  if (!variations) return line();
  const index =
    s.games + (s.mode === "rush" ? Number(s.track === "guitar") : s.since % 3);
  const [speaker, opening, reply] = variations[index % variations.length];
  const red =
    s.mode === "rush"
      ? !!spin.rush?.hold?.guaranteed
      : (spin.role === "strong" && scene !== "bonusFull") ||
        (scene === "extra" && rareRole(spin.role));
  return spin.stopped.length < 2
    ? line(opening, speaker, red)
    : line(reply, speaker === "M" ? "N" : "M", red);
}
