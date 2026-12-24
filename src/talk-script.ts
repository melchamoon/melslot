import { type Expression, isExpression } from "./expression.ts";

// One conversation per line. Blocks are the lever and the three stops, in
// the order they are pressed:
//   name ~tone #group *weight %picture,picture | lever | first | second | third
// The pictures are those of the place that the words fit. None means all.
// A block is "M:mood@picture words", "=" to keep the previous block, or "-"
// to clear the screen. Omitted blocks at the end are kept. "||" starts the
// next game of an invitation, and "/" adds a short reaction by the partner.
// A line starting with ">" replaces the third stop: "> name *weight | block".
// A line starting with "!" is the third stop that leads to practice, one block
// for each game it can follow: "! block" or "! first game || second game".
const speakers = ["M", "N", "MN"] as const;
export type Speaker = (typeof speakers)[number];
interface Voice {
  speaker: Speaker;
  text: string;
  mood?: Expression;
}
export interface Beat {
  speaker: Speaker | "";
  text: string;
  mood?: Expression;
  art?: string;
  aside?: Voice;
}
interface Ending {
  id: string;
  weight: number;
  beat: Beat;
}
export type Tone = "calm" | "near" | "hot";
export interface Talk {
  id: string;
  pool: string;
  group: string;
  weight: number;
  tone: Tone;
  // The pictures of its place this talk fits. Without them it fits them all.
  pictures?: readonly string[];
  turns: Beat[][];
  endings: Ending[];
  practice: Beat[];
}

const blocks = 4;
const silence: Beat = { speaker: "", text: "" };

function voice(source: string): Voice & Pick<Beat, "art"> {
  const match = /^(MN|M|N)(?::(\w+))?(?:@([\w-]+))? (.+)$/.exec(source);
  if (!match) throw Error("invalid line: " + source);
  const [, name, mood, art, text] = match;
  const speaker = speakers.find((who) => who === name);
  if (!speaker) throw Error("invalid speaker: " + source);
  if (mood !== undefined && !isExpression(mood))
    throw Error("invalid expression: " + source);
  return { speaker, text, ...(mood ? { mood } : {}), ...(art ? { art } : {}) };
}
function beat(source: string, previous: Beat): Beat {
  if (source === "=") return previous;
  if (source === "-") return silence;
  const [words, partner] = source.split(" / ");
  const { art } = previous;
  return {
    // A picture stays until the talk replaces it or clears the screen.
    ...(art ? { art } : {}),
    ...voice(words),
    ...(partner ? { aside: voice(partner) } : {}),
  };
}
function turn(source: string) {
  const beats: Beat[] = [];
  for (const block of source.split(" | "))
    beats.push(beat(block, beats.at(-1) ?? silence));
  if (beats.length > blocks) throw Error("too many stops: " + source);
  while (beats.length < blocks) beats.push(beats[beats.length - 1]);
  return beats;
}
function weigh(tags: readonly string[]) {
  const tag = tags.find((word) => word.startsWith("*"));
  return tag ? Number(tag.slice(1)) : 1;
}
function pictures(tags: readonly string[]) {
  const tag = tags.find((word) => word.startsWith("%"));
  return tag ? { pictures: tag.slice(1).split(",") } : {};
}
function tone(tags: readonly string[]): Tone {
  return tags.includes("~hot")
    ? "hot"
    : tags.includes("~near")
      ? "near"
      : "calm";
}

export function readTalks(pool: string, prefix: string, script: string) {
  const talks: Talk[] = [];
  for (const row of script.trim().split("\n")) {
    if (row.startsWith("! ")) {
      const { turns, practice } = talks[talks.length - 1];
      for (const [game, block] of row.slice(2).split(" || ").entries())
        practice.push(beat(block, turns[game][blocks - 2]));
      continue;
    }
    const cut = row.indexOf(" | ");
    const [name, ...tags] = row.slice(0, cut).split(" ");
    const source = row.slice(cut + 3);
    if (name === ">") {
      const talk = talks[talks.length - 1];
      const [id, ...rest] = tags;
      const beats = talk.turns[0];
      talk.endings.push({
        id,
        weight: weigh(rest),
        beat: beat(source, beats[blocks - 2]),
      });
      continue;
    }
    const id = prefix + name;
    talks.push({
      id,
      pool,
      // Talks sharing a subject across places never follow each other.
      group: tags.find((word) => word.startsWith("#")) ?? id,
      weight: weigh(tags),
      tone: tone(tags),
      ...pictures(tags),
      turns: source.split(" || ").map(turn),
      endings: [],
      practice: [],
    });
  }
  return talks;
}
