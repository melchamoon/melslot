import type { Painter } from "./gl.ts";
import { createFace, type Face, type FaceStyle } from "./lettering.ts";

const sign = '"Melslot Sign"';
export const title = "STAR MINE";
// Phrases the stage calls out. The face carries exactly these letters.
export const calls = {
  lead: "花火を込めろ！",
  light: "全部打ち上げろ！",
  saved: "復活！",
} as const;

const styles = {
  label: {
    family: sign,
    letters: title + "TOTAL",
    em: 120,
    fill: [
      [0, "#ffffff"],
      [0.5, "#d3f6ff"],
      [0.53, "#6bd6ff"],
      [1, "#1a7bea"],
    ],
    edges: [
      [0.14, "#05204f"],
      [0.07, "#ffffff"],
    ],
    gloss: 0.2,
  },
  gold: {
    family: sign,
    letters: title,
    em: 150,
    fill: [
      [0, "#fffdea"],
      [0.46, "#ffdf57"],
      [0.5, "#ff9a16"],
      [1, "#ffe788"],
    ],
    edges: [
      [0.14, "#5b1703"],
      [0.075, "#fff7d8"],
    ],
    gloss: 0.18,
    depth: [0.05, "#5b1703"],
  },
  shout: {
    family: "RocknRoll",
    letters: Object.values(calls).join(""),
    em: 150,
    fill: [
      [0, "#ffffff"],
      [0.5, "#fff3b0"],
      [0.54, "#ffc52e"],
      [1, "#ff7f1f"],
    ],
    edges: [
      [0.16, "#3b0a3f"],
      [0.085, "#ffffff"],
    ],
    slant: 0.1,
    depth: [0.05, "#3b0a3f"],
  },
} as const satisfies Record<string, FaceStyle>;
export type FaceName = keyof typeof styles;
export type Faces = Partial<Record<FaceName, Face>>;

export async function createFaces(painter: Painter, faces: Faces) {
  const names = ["label", "gold", "shout"] as const;
  await Promise.allSettled(
    names.map(async (name) => {
      const face = await createFace(painter, styles[name]);
      if (!painter.lost) faces[name] = face;
    }),
  );
}
