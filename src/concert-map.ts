import type { Instrument } from "./engine/types.ts";

// Drawing coordinates on the eight 1152 × 648 plates, in the moving camera's
// own space. Each light starts at a real lamp or just above the proscenium.
// The unlit ellipses keep eyes and mouths clear, including both wide shots.
type Lamp = [x: number, y: number, angle: number];
type Face = [x: number, y: number, rx: number, ry: number];
export interface ConcertMap {
  lamps: [Lamp, Lamp];
  faces: [Face] | [Face, Face];
  brass?: string;
  frets?: string;
}
export const maps = {
  "stage-red": {
    lamps: [
      [563, 132, 33],
      [1066, 121, 3],
    ],
    faces: [[778, 246, 126, 122]],
    brass: "M-8 447 Q84 445 210 498 Q261 521 290 549",
  },
  "stage-blue": {
    lamps: [
      [290, -19, 17],
      [815, -22, -18],
    ],
    faces: [[724, 191, 117, 105]],
    frets: "M675 507 L1002 246",
  },
  "rush-drum": {
    lamps: [
      [215, -9, -10],
      [1048, -20, 6],
    ],
    faces: [[650, 245, 132, 120]],
    brass: "M-6 264 Q73 276 122 310 T277 410",
  },
  "rush-guitar": {
    lamps: [
      [124, -19, -6],
      [897, -10, 18],
    ],
    faces: [[449, 188, 116, 102]],
    frets: "M297 582 L775 299",
  },
  "rush-band": {
    lamps: [
      [136, -10, -12],
      [1016, -11, 24],
    ],
    faces: [
      [379, 181, 106, 112],
      [893, 278, 91, 94],
    ],
    frets: "M330 545 L643 383",
    brass: "M907 390 Q1015 337 1125 361",
  },
  drum: {
    lamps: [
      [96, 88, -16],
      [613, 121, -28],
    ],
    faces: [[433, 245, 137, 130]],
    brass: "M826 469 Q966 339 1151 304",
  },
  guitar: {
    lamps: [
      [261, 16, -8],
      [1006, 156, 14],
    ],
    faces: [[746, 202, 129, 118]],
    frets: "M479 496 L1086 376",
  },
  duet: {
    lamps: [
      [100, -5, -19],
      [1031, -13, 15],
    ],
    faces: [
      [333, 196, 89, 92],
      [769, 181, 111, 106],
    ],
    brass: "M6 321 Q73 312 209 351",
    frets: "M720 512 L1019 298",
  },
} satisfies Record<string, ConcertMap>;
export type ConcertShot = keyof typeof maps;

export function concertOrder(lead: Instrument, encore: boolean): ConcertShot[] {
  if (encore) return [lead, lead === "drum" ? "guitar" : "drum", "duet"];
  return lead === "drum"
    ? ["stage-red", "rush-drum", "rush-band"]
    : ["stage-blue", "rush-guitar", "rush-band"];
}

function shade([x, y, rx, ry]: number[]) {
  const width = (rx / 1152) * 100;
  const height = (ry / 648) * 100;
  const centre = (100 * x) / 1152 + "% " + (100 * y) / 648 + "%";
  return `radial-gradient(ellipse ${width}% ${height}% at ${centre}, transparent 86%, black 148%)`;
}

export function faceShade(shot: ConcertShot) {
  return maps[shot].faces.map(shade).join(", ");
}
