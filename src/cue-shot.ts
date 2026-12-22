import type { playLine } from "./play-lines.ts";

export interface CueShot {
  kind: "listen" | "glance" | "hands" | "stick" | "count" | "park";
  beat:
    | "prepare"
    | "listen"
    | "meet"
    | "offer"
    | "found"
    | "raise"
    | "count"
    | "reply";
}

type Spoken = Pick<ReturnType<typeof playLine>, "speaker" | "text" | "park">;

// Work from the words already on screen. No wager, role, destination or
// hidden counter is available here. The first phrase only warms the image.
export function shotFor(
  { speaker, text, park }: Spoken,
  stops: number,
): CueShot | undefined {
  if (!speaker || !text || stops < 0) return undefined;
  if (park) {
    if (speaker !== "MN" || park !== "special") return undefined;
    return {
      kind: "park",
      beat: stops === 0 ? "prepare" : stops === 1 ? "count" : "reply",
    };
  }
  switch (speaker + text) {
    case "N今の音、聞こえた？":
    case "Nねえ、誰か口ずさんでる？":
      return { kind: "listen", beat: "prepare" };
    case "Mうん、タッ、タタン！":
    case "M耳、澄まして…":
    case "Mあれ、私たちの曲だ！":
      return { kind: "listen", beat: "listen" };
    case "M最後の一拍、覚えてる？":
    case "Nカウント、どうやって出す？":
    case "M顔、上げて。":
      return { kind: "glance", beat: "prepare" };
    case "N目が合ったら、でしょ？":
    case "M目が合ったら始めよう！":
      return { kind: "glance", beat: "meet" };
    case "Mナギ、手、冷たくない？":
      return { kind: "hands", beat: "prepare" };
    case "M私の手、貸そうか？":
      return { kind: "hands", beat: "offer" };
    case "Nあったかい。ありがと！":
      return { kind: "hands", beat: "reply" };
    case "Nスティック、一本しかない！":
    case "Mえっ、落とした？":
      return { kind: "stick", beat: "prepare" };
    case "Mあ、髪に挟んでた！":
      return { kind: "stick", beat: "found" };
    case "Mせーの、合わせてみよ！":
    case "Nせーの、合わせてみよ！":
      return { kind: "count", beat: "raise" };
    default:
      return undefined;
  }
}
