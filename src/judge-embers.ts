import type { JudgeKind } from "./engine/types.ts";

type Point = readonly [x: number, y: number];
interface Fire {
  tones: readonly string[];
  landings: readonly (readonly [...Point, at: number])[];
  faces: readonly (readonly [...Point, rx: number, ry: number])[];
}

// The colours of the embers, where and when (in seconds) a title piece lands,
// and the faces they keep clear of. Lengths are in percent of the LCD's width.
// WebKit wraps a channel near 255 to 0 when it composites a canvas, so the
// colours stay below that.
const letters = [
  [14, 47, 0.3],
  [40, 48, 0.46],
  [74, 48, 0.62],
] as const;
const fires: Record<JudgeKind, Fire> = {
  bonus: {
    tones: ["#efc572", "#ef7227", "#efa536"],
    landings: letters,
    faces: [[62, 27, 15, 14.5]],
  },
  double: {
    tones: ["#efe19d", "#efb636", "#ef901c"],
    landings: [
      [50, 32, 0.32],
      [50, 48, 0.5],
      [12, 48, 0.64],
      [88, 48, 0.64],
    ],
    faces: [
      [29.5, 23, 10.5, 11.5],
      [71.5, 23, 9.5, 11],
    ],
  },
  blue: {
    tones: ["#efefef", "#86d2ef", "#459def"],
    landings: letters,
    faces: [
      [33, 28, 11.5, 10.5],
      [67.5, 21.5, 10.5, 11.5],
    ],
  },
};
const rising = 46;
const sparks = 26;
const width = 960;

// A fixed random value between 0 and 1 for each trait of each ember.
function trait(ember: number, salt: number) {
  const x = Math.sin(ember * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function grain(tone: string) {
  const image = document.createElement("canvas");
  image.width = image.height = 64;
  const c = image.getContext("2d");
  if (!c) return image;
  const glow = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, "#f0f0f0");
  glow.addColorStop(0.16, tone);
  glow.addColorStop(0.42, tone + "55");
  glow.addColorStop(1, tone + "00");
  c.fillStyle = glow;
  c.fillRect(0, 0, 64, 64);
  return image;
}

function paint(
  c: CanvasRenderingContext2D,
  { landings, faces }: Fire,
  grains: HTMLCanvasElement[],
  time: number,
) {
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  // Swell and fade over the life of an ember, and fade next to a face.
  const draw = (ember: number, x: number, y: number, life: number) => {
    const room = Math.min(
      ...faces.map(([cx, cy, rx, ry]) =>
        Math.hypot((x - cx) / rx, (y - cy) / ry),
      ),
    );
    const near = Math.min(1, Math.max(0, 4 * (room - 1)));
    const size = 1 + 2.6 * trait(ember, 1);
    c.globalAlpha = 0.95 * near * Math.sin(Math.PI * life);
    c.drawImage(
      grains[ember % grains.length],
      (x - size / 2) * (width / 100),
      (y - size / 2) * (width / 100),
      size * (width / 100),
      size * (width / 100),
    );
  };
  for (let i = 0; i < rising; i++) {
    // These two steps spread the embers evenly over the width and in time.
    const lap = time / 3.4 + ((0.56984 * i) % 1);
    const age = 3.4 * (lap % 1);
    // Take a new path from below the glass after every rise.
    const ember = i + rising * Math.floor(lap);
    const sway = Math.sin(2 * age + 6 * trait(ember, 2));
    const x = 100 * ((0.754878 * ember) % 1) + sway;
    const y = 57 + 5 * trait(ember, 3) - (5 + 12 * trait(ember, 4)) * age;
    draw(ember, x, y, lap % 1);
  }
  for (const [n, [left, top, at]] of landings.entries()) {
    for (let i = 0; i < sparks; i++) {
      const spark = n * sparks + i;
      const span = 0.5 + 0.6 * trait(spark, 5);
      const age = time - at;
      if (age <= 0 || age >= span) continue;
      const angle = 2 * Math.PI * trait(spark, 6);
      const speed = 8 + 34 * trait(spark, 7);
      const flight = 5 + (speed * (1 - Math.exp(-1.4 * age))) / 1.4;
      const lift = 3 + 0.7 * speed * age;
      const x = left + Math.cos(angle) * flight;
      const y = top + Math.sin(angle) * lift - 8 * age + 13 * age * age;
      draw(spark, x, y, age / span);
    }
  }
}

// Fire grains over a winning picture, for as long as it is on the page. They
// also burst out where the title lands, unless the picture was restored.
export function embers(kind: JudgeKind, landing: boolean) {
  const canvas = document.createElement("canvas");
  canvas.className = "judge-embers";
  canvas.width = width;
  canvas.height = (width * 9) / 16;
  const c = canvas.getContext("2d");
  if (!c) return canvas;
  const fire = fires[kind];
  const grains = fire.tones.map(grain);
  let time = landing ? 0 : 60;
  let previous = performance.now();
  requestAnimationFrame(function tick(now) {
    if (!canvas.isConnected) return;
    requestAnimationFrame(tick);
    const step = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    // Auto play hides the embers. A dialog only stops them.
    if (document.querySelector("main[data-calm], dialog[open]")) return;
    time += Math.max(0, step);
    paint(c, fire, grains, time);
  });
  return canvas;
}
