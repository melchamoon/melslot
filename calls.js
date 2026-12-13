import { place } from "./story.js";
import { latest } from "./results.js";

// Announce a stop order first. Longer banter is limited to manual play and
// specific bars so a quick auto session doesn't constantly interrupt itself.
export function onLever(s, auto) {
  if (s.spin.nav && !auto) return ["left", "center", "right"][s.spin.nav[0]];
  if (!s.games) return "start";
  if (s.upper && s.mode === "rush" && s.left === 50 && !s.hold) return "upper";
  if (auto) return;
  if (["cz", "extra"].includes(s.mode)) {
    if (s.left === 1) return s.mode === "extra" ? "lastPick" : "lastNote";
    if (s.left === 5) return s.mode === "extra" ? "link" : "eight";
  }
  if (s.mode === "normal" && !s.cue) {
    const cycle = Math.floor(s.since / 100);
    const drum = place(s) !== "frets";
    const times = {
      10: cycle === 0 ? "day" : cycle === 2 ? "mirror" : null,
      35: drum ? (cycle === 0 ? "step" : "toms") : "guitar",
      56: drum ? "bass" : "feel",
      70: cycle % 2 ? "green" : "ready",
      90: cycle % 2 ? "rareGig" : null,
    };
    return times[s.since % 100];
  }
}
export function onResult(s, prior, auto) {
  if (s.lastClip === "session") {
    if (s.mode === "extra") return "extra";
    if (s.high) return "high";
  }
  if (s.lastClip === "duo" && prior.stamps === 11) return "ticket";
  if (s.lastClip) return;
  if (s.retry) return "missed";
  const end = latest(s);
  if (end) {
    if (end.upper) return "afterStars";
    if (end.best && s.at > 1) return "fanfare";
    return end.chain ? "afterDuet" : "afterRain";
  }
  if (prior.points < 1000 && s.points >= 1000) return "thousand";
  if (prior.phase !== "st" && s.phase === "st") return "st";
  if (s.doubleNext && !prior.doubleNext) return "doubleNext";
  if (s.hold && prior.up) return "upgrade";
  if (auto) return;
  if (s.hold && !prior.hold) return "hold";
  if (s.skills.join() !== prior.skills && s.mode === "bonus") return "skill";
  if (prior.role === "strong") return "strong";
}
