import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { offsets, nearest } from "./timing.ts";
import { recordTiming } from "./engine/results.ts";
import { beat, speak } from "./audio.ts";
import { place } from "./story.ts";
const lanes = $("lanes");
const ctx = lanes.getContext("2d")!;
const judge = $("judge");
const combo = element(".combo");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const palette = ["#ff3377", "#60ffc3", "#40baff"];
let frame = 0,
  timer: ReturnType<typeof setTimeout>;
export function instrument(s: GameState) {
  if (s.mode === "normal") return place(s) === "frets" ? "guitar" : "drum";
  if (s.mode === "cz") return "drum";
  if (s.mode === "extra") return "guitar";
  return s.track;
}
function draw(s: GameState) {
  if (!s.spin) return;
  const { phase } = beat(s);
  const part = instrument(s);
  const up = part === "guitar";
  const hit = up ? 44 : 276;
  ctx.clearRect(0, 0, 240, 320);
  ctx.fillStyle = "#090522c4";
  ctx.fillRect(0, 0, 240, 320);
  for (let i = 0; i < 3; i++) {
    const x = 80 * i;
    ctx.fillStyle = "#8682b755";
    ctx.fillRect(x, 0, 2, 320);
    if (s.spin.stopped.includes(i)) continue;
    ctx.fillStyle = palette[i];
    ctx.globalAlpha =
      0.25 + 0.75 * Math.max(0, 1 - 4 * Math.abs(nearest(part, i, phase)));
    ctx.fillRect(x + 2, hit - 10, 76, 20);
    ctx.globalAlpha = 1;
    for (const delta of offsets(part, i, phase)) {
      const y = hit + delta * (up ? 88 : -88);
      if (y < -12 || y > 332) continue;
      ctx.fillStyle = palette[i];
      ctx.beginPath();
      ctx.roundRect(x + 7, y - 11, 66, 22, up ? 2 : 10);
      ctx.fill();
      ctx.fillStyle = "white";
      ctx.fillRect(x + 15, y - 7, 50, 5);
    }
  }
  ctx.fillStyle = "white";
  ctx.fillRect(0, hit - 1, 240, 3);
  frame = requestAnimationFrame(() => draw(s));
}
export function displayRhythm(s: GameState, paused: boolean) {
  cancelAnimationFrame(frame);
  const active =
    s.rhythm &&
    !paused &&
    s.spin &&
    (s.mode !== "normal" || ["practice", "frets"].includes(place(s))) &&
    !reduced.matches;
  lanes.hidden = !active;
  combo.textContent = "";
  if (!active) return;
  const key = instrument(s);
  const count = s.records[key]?.combo || 0;
  combo.textContent = count
    ? count + " COMBO"
    : key === "drum"
      ? "DRUM"
      : "GUITAR";
  draw(s);
}
export function scoreTap(s: GameState, lane: number) {
  if (lanes.hidden) return;
  const { phase, ms } = beat(s);
  const key = instrument(s);
  const delta = -nearest(key, lane, phase) * ms;
  const distance = Math.abs(delta);
  const record = (s.records[key] ??= {
    perfect: 0,
    great: 0,
    good: 0,
    combo: 0,
    best: 0,
  });
  const grade = distance <= 50 ? "perfect" : distance <= 100 ? "great" : "good";
  record[grade]++;
  recordTiming(s, grade);
  record.combo = grade === "good" ? 0 : record.combo + 1;
  if (record.combo === 10) void speak("rhythm");
  if (record.combo === 25) void speak("great");
  if (record.combo === 50) void speak("gold");
  record.best = Math.max(record.best, record.combo);
  judge.textContent = grade.toUpperCase();
  judge.dataset.grade = grade;
  judge.dataset.timing = distance < 50 ? "" : delta < 0 ? "FAST" : "SLOW";
  judge.animate([{ transform: "scale(1.25)" }, { transform: "scale(1)" }], {
    duration: 200,
  });
  clearTimeout(timer);
  timer = setTimeout(() => (judge.textContent = ""), 390);
}
