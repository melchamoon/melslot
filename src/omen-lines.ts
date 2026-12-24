import { type Omen, pledgeTurn, shownOmen } from "./engine/pledge.ts";
import type { GameState } from "./engine/types.ts";
import type { Beat } from "./talk-script.ts";

type Words = Beat & { strong?: true };
interface Turn {
  // Without a picture the words belong to the screen already there.
  art?: string;
  // Spoken from the lever, then answered at the second stop.
  lead: Words;
  reply: Words;
}
interface Script {
  turns: readonly [Turn, Turn, Turn];
  // The large letters at the last stop. The win is certain by then, so they
  // never ask how it will end.
  vow: string;
}

const mel = (text: string, mood: Beat["mood"] = "joy"): Words => ({
  speaker: "M",
  text,
  mood,
});
const nagi = (text: string, mood: Beat["mood"] = "talk"): Words => ({
  speaker: "N",
  text,
  mood,
});
const loud = (words: Words): Words => ({ ...words, strong: true });

// Every link starts with the last sound of the one before, and the fourth
// always ends in "ら" for the live. The reels show them in plain kana.
const chain = (
  opening: string,
  second: string,
  third: string,
  fourth: string,
): Script => ({
  turns: [
    { lead: mel("しりとりしよ！　" + opening), reply: nagi(second) },
    { lead: mel(third), reply: nagi(fourth, "smug") },
    {
      lead: mel("ら……、ら……！", "focus"),
      reply: nagi("もう、決まってるよね。", "smug"),
    },
  ],
  vow: "「ら」は、ライブ！",
});

const scripts: Record<Omen, Script> = {
  phone: {
    turns: [
      {
        art: "omen-phone",
        lead: mel("あれ、電話だ！", "surprise"),
        reply: nagi("出てみて。"),
      },
      {
        art: "omen-call",
        lead: loud(mel("えっ、ステージが空いた！？", "surprise")),
        reply: nagi("走ろう。", "focus"),
      },
      {
        art: "cut-duo",
        lead: mel("間に合ったー……！", "laugh"),
        reply: nagi("……今、呼ばれた。", "joy"),
      },
    ],
    vow: "出番だ、行こう！",
  },
  beat: {
    turns: [
      {
        lead: mel("なんだか、ドキドキしてきた！"),
        reply: nagi("……実は、私も。", "shy"),
      },
      {
        art: "omen-tap",
        lead: mel("足が、止まらない！", "laugh"),
        reply: nagi("リズム、合ってる。", "smug"),
      },
      {
        art: "glance",
        lead: loud(mel("もう、がまんできない！")),
        reply: nagi("うん。もう限界。", "joy"),
      },
    ],
    vow: "鳴らしに行こう！",
  },
  sync: {
    turns: [
      { lead: mel("……あっ。", "surprise"), reply: nagi("……あ。", "surprise") },
      {
        art: "invite-eyes",
        lead: mel("もしかして、同じこと考えてる？"),
        reply: nagi("たぶん、同じ。", "smug"),
      },
      {
        art: "glance",
        lead: mel("じゃあ、せーので言おう！"),
        reply: nagi("いいよ。せーの。", "joy"),
      },
    ],
    vow: "今すぐ、ライブだ！",
  },
  stick: {
    turns: [
      {
        lead: nagi("……める、髪。"),
        reply: mel("えっ、何かついてる？", "surprise"),
      },
      {
        art: "stick",
        lead: nagi("スティック、ささってる。"),
        reply: loud(mel("予備、ここにあったー！", "laugh")),
      },
      {
        art: "glance",
        lead: mel("三本あれば、無敵だね！"),
        reply: nagi("……二本でいいよ。", "smug"),
      },
    ],
    vow: "この勢いで、ライブだ！",
  },
  "chain-drum": chain("ドラム！", "む……無敵。", "客席！", "きらきら。"),
  "chain-song": chain("リズム！", "む……夢中。", "歌！", "宝。"),
  "chain-sound": chain("音！", "と……友だち。", "チケット！", "扉。"),
  shortcut: {
    turns: [
      {
        lead: mel("ナギ、近道見つけた！"),
        reply: nagi("……どこへの？", "doubt"),
      },
      {
        art: "omen-map",
        lead: mel("地図だと、合ってるのに……。", "doubt"),
        reply: nagi("ここ、どこ？", "doubt"),
      },
      {
        art: "omen-curtain",
        lead: loud(mel("あれ？　ここって……！", "surprise")),
        reply: nagi("……舞台袖だ。", "surprise"),
      },
    ],
    vow: "着いた先は、ライブだ！",
  },
};

const links: Partial<Record<Omen, readonly string[]>> = {
  "chain-drum": ["どらむ", "むてき", "きゃくせき", "きらきら"],
  "chain-song": ["りずむ", "むちゅう", "うた", "たから"],
  "chain-sound": ["おと", "ともだち", "ちけっと", "とびら"],
};

export const omenVow = (omen: Omen) => scripts[omen].vow;
export const omenArt = (omen: Omen) =>
  scripts[omen].turns.flatMap(({ art }) => art ?? []);

export function omenLine(s: GameState): Words | undefined {
  const omen = shownOmen(s);
  if (!omen) return undefined;
  const { art, lead, reply } = scripts[omen].turns[pledgeTurn(s) - 1];
  const words = s.scene?.pledge
    ? ({ speaker: "", text: "" } as const)
    : (s.spin?.stopped.length ?? 3) < 2
      ? lead
      : reply;
  return { ...words, ...(art ? { art } : {}) };
}

// The links said so far. They leave with the last stop.
export function omenLinks(s: GameState): readonly string[] {
  const omen = shownOmen(s);
  const words = omen && links[omen];
  if (!words || s.scene?.pledge) return [];
  const said = 2 * pledgeTurn(s) - Number((s.spin?.stopped.length ?? 3) < 2);
  return words.slice(0, said);
}
