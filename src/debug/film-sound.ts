import { bonusBpm, performanceRate } from "../bonus-track.ts";
import { flowerAccent } from "../guide-timing.ts";
import { sessionLanding } from "../reveal-timing.ts";
import { songTracks } from "../tracks.ts";
import type { Action } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import type { Film } from "../film-titles.ts";
import type { Music } from "../zone-music.ts";

interface Playback {
  chime: (key: string) => void;
  previewSample: (key: "stEntry" | "reveal" | "rise" | "jackpot") => Action;
  openTrial: () => Action;
  levels: { fx: number };
  setlist: GameState["setlist"];
}

// These are the *events* the short films introduce. They don't place a
// wager, alter a bonus, or select the music of the cabinet underneath.
export function filmScore(clip: Film, audio: Playback) {
  const stop = audio.openTrial();
  const pending: Action[] = [];
  let track: Music | null = null;
  let rate = 1;
  let original = false;
  let flowers = false;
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
      track = "originalBonus";
      rate = performanceRate(60000 / bonusBpm);
      break;
    case "session":
      track = "session";
      pending.push(audio.previewSample("reveal"));
      flowers = true;
      break;
    case "live":
    case "encore":
      // Both clips finish before the 5.25 s ST hand-off. Like a fresh
      // set, start with the music instead when effects are turned off.
      if (audio.levels.fx) pending.push(audio.previewSample("stEntry"));
      else track = audio.setlist === "auto" ? "live" : audio.setlist;
      break;
    case "bonus":
    case "double":
    case "episode":
    case "blue":
    case "premium":
    case "countdown":
    case "legend":
      pending.push(audio.previewSample("jackpot"));
      break;
    default:
      return clip satisfies never;
  }
  return {
    original,
    rate,
    track,
    tick(seconds: number) {
      const elapsed = seconds * 1000 - sessionLanding;
      if (!flowers || elapsed < 0) return;
      flowers = false;
      // Seeking or a suspended renderer must not replay an old arrival.
      const accent = flowerAccent("session", false);
      if (accent && elapsed < 320) pending.push(audio.previewSample(accent));
    },
    dispose() {
      flowers = false;
      for (const release of pending.splice(0)) release();
      stop();
    },
  };
}
