import type { Painter } from "./gl.ts";
import { createFace, type Face, type FaceStyle } from "./lettering.ts";

const sign = '"Melslot Sign"';
/** Everything a zone writes. Its faces carry exactly these letters. */
export type Words = {
  title: string;
  /** Written in the face of the title, next to TOTAL. */
  labels: string;
  /** Phrases that the stage calls out. */
  calls: Readonly<Record<string, string>> & { saved: string };
};
/** For a stage that shows nothing but medals. */
export const wordless: Words = { title: "", labels: "", calls: { saved: "" } };

const styles = {
  label: {
    family: sign,
    letters: ({ title, labels }) => title && title + labels + "TOTAL",
    em: 120,
    fill: [
      [0, "#ffffff"],
      [0.5, "#d3f6ff"],
      [0.53, "#6bd6ff"],
      [1, "#1a7bea"],
    ],
    edges: [
      [0.125, "#05204f"],
      [0.06, "#ffffff"],
    ],
    space: 0.13,
    gloss: 0.2,
  },
  gold: {
    family: sign,
    letters: ({ title }) => title,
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
    letters: ({ calls }) => Object.values(calls).join(""),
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
} as const satisfies Record<
  string,
  Omit<FaceStyle, "letters"> & { letters: (words: Words) => string }
>;
export type FaceName = keyof typeof styles;
export type Faces = Partial<Record<FaceName, Face>>;

export async function createFaces(
  painter: Painter,
  faces: Faces,
  words: Words,
) {
  const names = ["label", "gold", "shout"] as const;
  await Promise.allSettled(
    names.map(async (name) => {
      const { letters: list, ...style } = styles[name];
      const letters = list(words);
      if (!letters) return;
      const face = await createFace(painter, { ...style, letters });
      if (!painter.lost) faces[name] = face;
    }),
  );
}
