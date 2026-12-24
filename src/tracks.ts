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
  // From the confirmed card up to LIVE JUDGE. Eight bars that are played twice.
  // 1,168,050 frames at 44.1 kHz, so the loop closes without a gap.
  judgeIntro: ["開演前のロック", 144.9801],
} as const;
// Seconds from the lever to the beat an entrance leads into: two beats of toms
// for the training room, a rise up to the title for another try at the
// practice, and a roll or two beats from the snare down the toms for a
// challenge. The song itself strikes that beat.
export const pickups = {
  training: 120 / tracks.training[1],
  rehearsal: 0.34,
  songDrum: 80 / tracks.songDrum[1],
  songGuitar: 0.699,
  songDuo: 120 / tracks.songDuo[1],
} as const;
export type Track = keyof typeof tracks;
type Opening = {
  /** Where the first pass is taken up. */
  from: number;
  /** The beat its entrance leads into. */
  downbeat: number;
  /** Where the part that repeats begins. */
  again: number;
};
const plain: Opening = { from: 0, downbeat: 0, again: 0 };
// How a recording opens, in seconds from its beginning.
const openings: Partial<Record<Track, Opening>> = {
  // It begins on the last beat of a bar, which only the later passes play.
  songDrum: { from: 0.4026, downbeat: 0.4176, again: 0 },
  // Two beats of drums run up to the guitar. They are heard once, under the
  // fill of the entrance.
  songGuitar: { from: 0, downbeat: pickups.songGuitar, again: 0.52 },
  songDuo: { from: 0, downbeat: 0.034, again: 0 },
};
export const openingOf = (track: string): Opening =>
  isTrack(track) ? (openings[track] ?? plain) : plain;
/** The length of a loose recording of 64 beats, with what leads up to it. */
export const loopSeconds = (track: Track) =>
  openingOf(track).again + 3840 / tracks[track][1];
function isTrack(value: string): value is Track {
  return Object.hasOwn(tracks, value);
}
export const trackNames = Object.keys(tracks).filter(isTrack);
