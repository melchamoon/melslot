// Badge letters drawn as outlines, so they sit centred in their medal or
// lamp. Traced upright from the signage face (Russo One, SIL OFL, credited
// in credits.ts) on a 700-unit cap height.
const marks = {
  M: [
    780,
    "M600 310 460 560H320L180 310V700H0V0H190L390 370L590 0H780V700H600Z",
  ],
  V: [800, "M0 0H205L400 490L595 0H800L510 700H290Z"],
  W: [
    1000,
    "M580 0 700 450 805 0H1000L810 700H620L500 265L380 700H190L0 0H195L300 450L420 0Z",
  ],
} as const;
const ns = "http://www.w3.org/2000/svg";

export function letterMark(letter: keyof typeof marks) {
  const [width, d] = marks[letter];
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 " + width + " 700");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("letter-mark");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}
