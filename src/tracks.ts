import { challenges } from "./engine/practice.ts";
export const songTracks = {
  drum: "songDrum",
  guitar: "songGuitar",
  duo: "songDuo",
} as const;
// Titles and beat grids for the loose music recordings.
export const tracks = {
  normal: ["三日月アーケード", 120],
  training: ["ないしょのリハーサル", 144],
  songDrum: [challenges.drum[0], 156],
  songGuitar: [challenges.guitar[0], 174],
  songDuo: [challenges.duo[0], 186],
  finale: ["After the Fireworks", 150],
} as const;
// Two beats of drums before the first bar of the training loop.
export const trainingPickup = 120 / tracks.training[1];
export type Track = keyof typeof tracks;
function isTrack(value: string): value is Track {
  return Object.hasOwn(tracks, value);
}
export const trackNames = Object.keys(tracks).filter(isTrack);
