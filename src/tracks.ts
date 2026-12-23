import { challenges } from "./engine/practice.ts";
export const songTracks = {
  drum: "songDrum",
  guitar: "songGuitar",
  duo: "songDuo",
} as const;
export type Song = (typeof songTracks)[keyof typeof songTracks];
// Titles and beat grids for the loose music recordings.
export const tracks = {
  normal: ["三日月の帰り道", 120],
  training: ["ないしょのリハーサル", 144],
  songDrum: [challenges.drum[0], 156],
  songGuitar: [challenges.guitar[0], 174],
  songDuo: [challenges.duo[0], 186],
  finale: ["After the Fireworks", 150],
} as const;
// Seconds from the lever to the first bar. An entrance leads into its song:
// two beats of drums for the training room, a roll up to the first stroke of
// the last one for a challenge.
export const pickups = {
  training: 120 / tracks.training[1],
  songDrum: 0.553,
  songDuo: 0.565,
} as const;
export type Track = keyof typeof tracks;
function isTrack(value: string): value is Track {
  return Object.hasOwn(tracks, value);
}
export const trackNames = Object.keys(tracks).filter(isTrack);
