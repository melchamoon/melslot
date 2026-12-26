import type { parodyChannels } from "../audio.ts";
type Bank = Record<string, AudioBuffer>;
export function player(
  canvas: HTMLCanvasElement,
  data: unknown,
  mode: string,
  images: Record<string, HTMLImageElement>,
  hit: Bank,
  buf: Bank,
  bus: ReturnType<typeof parodyChannels>,
): {
  play(turn: number, restore: boolean): void;
  resumeMusic(): void;
  mute(): void;
  stop(): void;
};
