import "./styles/concert-foil.css";

// Foil is released at the sides of the house, outside the performers' faces.
// The same fixed pattern is used irrespective of the draw, with no game RNG.
export function foil() {
  const fall = document.createElement("div");
  fall.className = "concert-foil";
  for (let i = 0; i < 16; i++) {
    const sheet = document.createElement("i");
    const side = i % 2 ? 1 : -1;
    const inset = 0.8 + ((i * 7) % 17);
    sheet.style.left = (side === -1 ? inset : 100 - inset) + "%";
    sheet.style.setProperty("--shift", side * (2 + (i % 6)) + "cqw");
    sheet.style.setProperty("--turn", side * (164 + i * 19) + "deg");
    sheet.style.setProperty("--drop", ((i * 0.39 + 1.6) % 5) + "s");
    fall.append(sheet);
  }
  return fall;
}
