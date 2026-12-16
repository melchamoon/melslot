import "./styles/focus-lines.css";

const width = 700;
const height = 394;
const strokes = 124;
const frameCount = 4;
const frameTime = 80;
const batches = 8;

// Keep the four drawings fixed and use a separate shuffle for playback.
function drawFrame(ctx: CanvasRenderingContext2D, frame: number) {
  let seed = 4529 + frame * 937 + strokes * 93;
  const between = (min: number, max: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return min + (max - min) * (seed / 2 ** 32);
  };
  const centerX = width * 0.5;
  const centerY = height * 0.44;
  const inside = (value: number, limit: number) =>
    Math.max(0, Math.min(limit, value));
  for (let i = 0; i < strokes; i++) {
    const angle = ((i + between(0.12, 0.88)) / strokes) * 2 * Math.PI;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const thick = between(0.45, 1.08) * 3.6;
    const outer = Math.min(
      (dx > 0 ? width - centerX : centerX) / Math.abs(dx),
      (dy > 0 ? height - centerY : centerY) / Math.abs(dy),
    );
    const length = outer * between(0.09, 0.28) * 1.06;
    const inner = outer - length;
    const widest = inner + length * between(0.39, 0.54);
    const opacity = between(0.24, 0.62);
    const tipX = centerX + dx * inner;
    const tipY = centerY + dy * inner;
    const endX = centerX + dx * outer;
    const endY = centerY + dy * outer;
    const middleX = centerX + dx * widest;
    const middleY = centerY + dy * widest;
    const ink = ctx.createLinearGradient(tipX, tipY, endX, endY);
    ink.addColorStop(0, "rgb(246 245 255 / 0)");
    ink.addColorStop(0.27, `rgb(240 244 255 / ${opacity})`);
    ink.addColorStop(0.68, `rgb(248 247 255 / ${opacity})`);
    ink.addColorStop(1, `rgb(244 247 255 / ${opacity * 0.85})`);
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.quadraticCurveTo(
      inside(middleX - dy * thick, width),
      inside(middleY + dx * thick, height),
      endX,
      endY,
    );
    ctx.quadraticCurveTo(
      inside(middleX + dy * thick, width),
      inside(middleY - dx * thick, height),
      tipX,
      tipY,
    );
    ctx.fill();
  }
}

function drawSprite(): string | undefined {
  const strip = document.createElement("canvas");
  strip.width = width;
  strip.height = height * frameCount;
  const ctx = strip.getContext("2d");
  if (!ctx) return undefined;
  for (let frame = 0; frame < frameCount; frame++) {
    ctx.setTransform(1, 0, 0, 1, 0, frame * height);
    drawFrame(ctx, frame);
  }
  return strip.toDataURL();
}

function shuffledFrames() {
  const order: number[] = [];
  const random = crypto.getRandomValues(
    new Uint32Array(batches * (frameCount - 1)),
  );
  let roll = 0;
  for (let i = 0; i < batches; i++) {
    const batch = Array.from({ length: frameCount }, (_, frame) => frame);
    for (let last = frameCount - 1; last > 0; last--) {
      const pick = Math.floor((random[roll++] / 2 ** 32) * (last + 1));
      [batch[last], batch[pick]] = [batch[pick], batch[last]];
    }
    if (order.at(-1) === batch[0]) [batch[0], batch[1]] = [batch[1], batch[0]];
    if (i === batches - 1 && batch.at(-1) === order[0])
      [batch[2], batch[3]] = [batch[3], batch[2]];
    order.push(...batch);
  }
  return order;
}

let animationStyle: HTMLStyleElement | undefined;

export function prepareFocusLines() {
  if (!animationStyle) {
    const sprite = drawSprite();
    if (!sprite) return;
    const root = document.documentElement.style;
    root.setProperty("--focus-sprite", `url("${sprite}")`);
    root.setProperty("--focus-cycle", `${frameCount * batches * frameTime}ms`);
    animationStyle = document.createElement("style");
    document.head.append(animationStyle);
  }
  const frames = shuffledFrames();
  const keyframes = [...frames, frames[0]].map(
    (frame, i) =>
      `${(100 * i) / frames.length}% { background-position: center ${(100 * frame) / (frameCount - 1)}%; }`,
  );
  animationStyle.textContent = `@keyframes focus-lines { ${keyframes.join("\n")} }`;
}
