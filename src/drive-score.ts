import { driveSize, type DriveFrame } from "./drive-frame.ts";
import wings from "./drive-wings.svg?raw";

function digits(value: string) {
  const amount = document.createElement("strong");
  amount.className = "drive-figure";
  for (const glyph of value) {
    const part = document.createElement("span");
    part.textContent = part.dataset.face = glyph;
    part.style.setProperty("--place", String(amount.childElementCount));
    amount.append(part);
  }
  return amount;
}

export function driveScore(frame: DriveFrame, moving: boolean) {
  const layer = document.createElement("div");
  layer.id = "driveScore";
  // The existing live region announces the engine's exact message.
  layer.setAttribute("aria-hidden", "true");
  layer.dataset.tier = frame.tier;
  layer.dataset.phase = frame.phase;
  layer.toggleAttribute("data-extended", frame.extended);
  layer.toggleAttribute("data-arrival", moving);
  layer.innerHTML = wings;
  const line = document.createElement("div");
  line.className = "drive-line";
  const last = frame.phase === "finish";
  const tag = last
    ? "合計"
    : frame.extended
      ? "延長！"
      : frame.phase === "payout"
        ? "上乗せ"
        : "";
  if (tag) {
    const badge = document.createElement("b");
    badge.className = "drive-tag";
    badge.textContent = tag;
    line.append(badge);
  }
  const text = last ? frame.total.toLocaleString("ja-JP") : String(frame.gain);
  line.style.setProperty("--size", driveSize(text, tag ? 50 : 61, 17));
  if (!last) {
    const sign = document.createElement("span");
    sign.className = "drive-plus";
    sign.textContent = "＋";
    line.append(sign);
  } else {
    const closing = document.createElement("small");
    closing.className = "drive-closing";
    closing.textContent = "＋" + frame.gain + "枚";
    layer.append(closing);
  }
  const unit = document.createElement("span");
  unit.className = "drive-unit";
  unit.textContent = "枚";
  line.append(digits(text), unit);
  layer.append(line);
  if (moving) {
    const glints = document.createElement("div");
    glints.className = "drive-glints";
    const amount =
      last || frame.tier === "crown"
        ? 18
        : frame.tier === "gold"
          ? 14
          : frame.tier === "red"
            ? 10
            : 6;
    for (let i = 0; i < amount; i++) {
      const spark = document.createElement("i");
      const x = (i % 2 ? 1 : -1) * (16 + ((i * 7) % 32));
      spark.style.setProperty("--x", x + "cqw");
      spark.style.setProperty("--y", -(7 + ((i * 11) % 23)) + "cqw");
      spark.style.setProperty("--lag", 36 * (i % 5) + "ms");
      glints.append(spark);
    }
    layer.append(glints);
  }
  return layer;
}
