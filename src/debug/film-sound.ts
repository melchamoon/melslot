import { bonusTracks, isBonusMusic, performanceRate } from "../bonus-track.ts";
import { songTracks } from "../tracks.ts";
import type { Action } from "../dom.ts";
import type { Preview } from "./view.ts";
import type { Music } from "../zone-music.ts";

interface Playback {
  chime: (key: string) => void;
  previewSample: (key: "stEntry" | "reveal" | "rise" | "jackpot") => Action;
  openTrial: () => Action;
  levels: { fx: number };
  cabinetMusic: Music;
}

// These are the *events* the short films introduce. They don't place a
// wager, alter a bonus, or select the music of the cabinet underneath.
export function filmScore(clip: Preview, audio: Playback) {
  const stop = audio.openTrial();
  const pending: Action[] = [];
  let track: Music | null = null;
  let rate = 1;
  let original = false;
  let landing: Action | undefined;
  switch (clip) {
    case "opening":
    case "finale":
      // Keep the authored opening/ending scores and timed effects.
      original = true;
      track = clip === "opening" ? "normal" : "finale";
      break;
    case "drum":
    case "guitar":
    case "duo":
      track = songTracks[clip];
      audio.chime(clip);
      break;
    case "stage-drum":
    case "stage-guitar":
    case "stage-duo":
      // Camera angles are shared by all bonuses. Preview the visible
      // bonus song, or the original recording outside a bonus.
      track = isBonusMusic(audio.cabinetMusic)
        ? audio.cabinetMusic
        : "originalBonus";
      rate = performanceRate(60000 / bonusTracks[track].bpm);
      break;
    case "session":
    case "high-session":
      track = "session";
      pending.push(audio.previewSample("reveal"));
      landing = () => pending.push(audio.previewSample("rise"));
      break;
    case "live":
    case "encore":
      // Both clips finish before the 5.25 s ST hand-off. Like a fresh
      // set, start with the music instead when effects are turned off.
      if (audio.levels.fx) pending.push(audio.previewSample("stEntry"));
      else track = "live";
      break;
    default:
      return clip satisfies never;
  }
  return {
    original,
    rate,
    track,
    land() {
      landing?.();
      landing = undefined;
    },
    dispose() {
      landing = undefined;
      for (const release of pending.splice(0)) release();
      stop();
    },
  };
}
