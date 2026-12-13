import { asset } from "./files.ts";

// Crop the original lower-panel art. The film and the reels use the same cast.
export function portrait(speaker: "M" | "N" | "MN") {
  const faces = document.createElement("b");
  faces.dataset.speaker = speaker;
  for (const who of speaker) {
    const frame = document.createElement("span");
    const face = new Image();
    face.alt = who === "M" ? "めるちゃも" : "ナギ";
    face.src = asset("assets/cabinet.jpg");
    frame.append(face);
    faces.append(frame);
  }
  return faces;
}
