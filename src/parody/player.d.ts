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
  rewardTag?: () => HTMLCanvasElement;
  playing(): boolean;
  play(turn: number, restore: boolean, done: () => void): void;
  resumeMusic(): void;
  mute(): void;
  stop(): void;
};
