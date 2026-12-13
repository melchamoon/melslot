const hands = [
  // x, depth, resting angle, delay in beats
  [39, 1.08, 21, -3.45],
  [154, 0.74, -23, -2.95],
  [270, 0.82, 12, -2.4],
  [398, 0.71, -14, -2.1],
  [468, 0.84, 11, -1.86],
  [624, 0.67, -17, -1.45],
  [742, 0.94, 18, -1.02],
  [862, 0.7, -10, -0.73],
  [981, 0.8, 22, -0.37],
  [1105, 1.13, -16, -0.15],
];

// Keep the palm and the glow tube together as the arm pivots. The dark
// rim on each head is deliberately uneven to break up the line of seats.
const hand = `
  <g class="concert-arm">
    <path d="M-16 8Q-9 -20 -13 -63L-20 -77L-18 -94Q-16 -102 -11 -101
      L-10 -114Q-7 -120 0 -117L9 -110L15 -112Q19 -109 17 -103L16 -84
      Q6 -71 8 -59L21 8Z" />
    <path d="M-13 -91Q-8 -103 2 -91L14 -92L13 -83L1 -83L-11 -77Z" fill="#2f2745"/>
    <path d="M-2 -111V-178" class="concert-bloom" />
    <path d="M-2 -110V-178" class="concert-stick" />
    <path d="M-1 -115V-174" class="concert-core" />
    <path d="M-9 -113H6V-99H-9Z"/>
  </g>`;

const heads = `<path d="M0 152Q51 129 59 186C63 166 94 152 114 167
  L110 160Q152 170 152 205Q174 199 178 207Q174 150 214 151L207 146
  Q262 144 273 192C311 158 333 218 339 198L335 188Q346 188 350 177
  Q386 140 427 169L420 169Q437 180 436 208Q448 194 465 204Q484 160 523 187
  Q526 165 561 165Q602 164 604 206C637 185 640 207 650 202Q661 148 707 168
  L703 160Q737 168 740 209C774 193 789 217 798 198Q809 168 846 179
  C840 153 877 143 896 151L899 146Q933 154 932 193L949 201
  Q965 170 998 180Q1026 163 1056 197Q1064 188 1081 189L1079 184
  Q1082 154 1116 152Q1147 146 1152 176V240H0Z"/>`;

export function audience() {
  const row = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  row.setAttribute("viewBox", "0 0 1152 238");
  row.setAttribute("class", "concert-row");
  row.innerHTML =
    hands
      .map(
        ([x, depth, tilt, delay]) =>
          `<g transform="translate(${x} 236) rotate(${tilt}) scale(${depth})"
          style="--stagger:${delay}">${hand}</g>`,
      )
      .join("") + heads;
  return row;
}
