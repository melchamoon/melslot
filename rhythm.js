import { recordTiming } from "./results.js";
import { beat, speak } from "./audio.js";
import { place } from "./story.js";
const lanes = document.getElementById("lanes");
const ctx = lanes.getContext("2d");
const judge = document.getElementById("judge");
const combo = document.querySelector(".combo");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const palette = ["#ff3377", "#60ffc3", "#40baff"];
let frame, timer;
function instrument(s) {
  if (s.mode === "normal") return place(s) === "frets" ? "guitar" : "drum";
  if (s.mode === "cz") return "drum";
  if (s.mode === "extra") return "guitar";
  return s.track;
}
function draw(s) {
  const { phase } = beat(s);
  const up = instrument(s) === "guitar";
  const frac = phase - Math.floor(phase);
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
    ctx.globalAlpha = 0.35 + 0.65 * Math.pow(Math.abs(2 * frac - 1), 4);
    ctx.fillRect(x + 2, hit - 10, 76, 20);
    ctx.globalAlpha = 1;
    for (let row = 0; row < 4; row++) {
      const y = hit + (frac - row) * (up ? -106 : 106);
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
export function displayRhythm(s, paused) {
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
export function scoreTap(s) {
  if (lanes.hidden) return;
  const { phase, ms } = beat(s);
  const distance = Math.abs(phase - Math.round(phase)) * ms;
  const key = instrument(s);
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
  if (record.combo === 10) speak("rhythm");
  if (record.combo === 50) speak("gold");
  record.best = Math.max(record.best, record.combo);
  judge.textContent = grade.toUpperCase();
  judge.dataset.grade = grade;
  judge.animate([{ transform: "scale(1.25)" }, { transform: "scale(1)" }], {
    duration: 200,
  });
  clearTimeout(timer);
  timer = setTimeout(() => (judge.textContent = ""), 390);
}
