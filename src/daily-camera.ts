import type { OutingArt } from "./outing.ts";

// How far the camera travels to each side of a picture, in % of the LCD: to
// the right, then down. A slope follows the depth of the drawing, such as a
// path, a stairway or a shelf. The optional third number is the height that
// the enlargement keeps in place. Raise it for something low in the picture
// (100 is the lower edge) and lower it for heads close to the upper edge.
const sweeps: Record<OutingArt, readonly [number, number, number?]> = {
  gate: [4.6, 0.8],
  locker: [4.4, -1.2, 72],
  passage: [4.6, 0.8],
  aisle: [4.6, 0.8],
  prizes: [4.2, 1.4, 72],
  rest: [4.6, 0.8, 38],
  bed: [4.4, -1.2],
  album: [3.8, 2.2, 38],
  "room-window": [4.2, -1.6, 40],
  town: [4.4, -1.2],
  bridge: [4.2, 2.6, 36],
  sunset: [4.8, 0],
  seat: [4.6, 1],
  menu: [4.2, 1.4, 38],
  drinks: [4.2, -1.6, 36],
  wall: [4.6, 0.8, 38],
  sticks: [4, 2, 36],
  strings: [4.2, -1.6, 34],
  jackets: [4.6, -0.8],
  crate: [4.2, 1.6, 26],
  turntable: [4.2, 1.2, 72],
  front: [4.6, 0.8],
  awning: [4.6, -1],
  bikes: [4, 3.2],
  grass: [4.6, -0.8],
  water: [4.6, 1.2, 38],
  path: [3.8, -3.4],
  street: [4.6, 0.8, 40],
  window: [4.2, -1.6, 34],
  bench: [4, 1.4, 24],
};
export const enlargement = 1.12;
// The LCD is 16:9, so a percentage is longer across than down.
const width = 16;
const height = 9;
const breadth = 1.4;

// A sway at right angles, a quarter turn behind, rounds the path into a thin
// ellipse. The picture is still moving when the sweep turns back.
export function cameraPath(art: OutingArt) {
  const [x, y, crop = 50] = sweeps[art];
  const across = width * x;
  const down = height * y;
  const length = Math.hypot(across, down);
  return {
    "--sweep-x": x,
    "--sweep-y": y,
    "--sway-x": (-down / length) * breadth,
    "--sway-y": ((across / length) * breadth * width) / height,
    "--crop": crop,
  };
}
