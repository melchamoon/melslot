import type { playLine } from "./play-lines.ts";

export interface CueShot {
  kind: "curtain" | "hands" | "stick" | "park";
  beat: "prepare" | "listen" | "offer" | "found" | "count" | "reply";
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
    case "Nねえ、今の音、聞こえた？":
    case "Mうそ、私の名前…":
    case "M誰か呼んだ？":
      return { kind: "curtain", beat: "prepare" };
    case "Mうん。あの幕の向こうからだ！":
    case "N幕の向こう、聴いてみて。":
      return { kind: "curtain", beat: "listen" };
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
    default:
      return undefined;
  }
}
