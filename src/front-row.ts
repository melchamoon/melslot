const hands = [
  // x, depth, resting angle, delay in beats
  [64, 1, 5, 0],
  [179, 0.81, -3, -0.56],
  [285, 0.92, 6, -1.12],
  [403, 0.76, -5, -1.17],
  [508, 0.87, 1, -1.73],
  [640, 0.74, -4, -2.29],
  [746, 0.92, 5, -2.34],
  [864, 0.78, -4, -2.9],
  [962, 0.89, 3, -3.46],
  [1085, 1.04, -6, -3.51],
];

// The arm, grip and light share one pivot. Mirror only the drawing, so
// the alternating grips still follow the same beat and direction.
const hand = `
  <g transform="translate(0 -98)">
    <path fill="#0c0a24" d="M-19 140C-21 97 -9 52 -11 26Q-11 21 -16 13Q-20 7 -17 -4
      L-13 -12Q-9 -17 -3 -15L9 -11Q16 -9 15 1Q14 11 10 19C6 28 15 77 20 140Z"/>
    <path d="M0 -21V-83" stroke="currentColor" stroke-width="25" opacity=".16" stroke-linecap="round" style="filter:blur(5px)"/>
    <path d="M0 -15V-83" stroke="currentColor" stroke-width="14" stroke-linecap="round"/>
    <path d="M0 -19V-82" stroke="white" stroke-width="6" opacity=".92" stroke-linecap="round"/>
    <rect x="-8" y="-18" width="16" height="9" rx="2" fill="#211934"/>
    <path d="M-7 -16H7" stroke="currentColor" stroke-width="2" opacity=".76"/>
    <path fill="#100d29" d="M-16 -5Q-14 -16 -8 -15L7 -12Q15 -10 13 -5Q19 -2 15 3Q18 7 13 11Q14 17 6 18L-8 15Z"/>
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
        ([x, depth, tilt, delay], index) =>
          `<g transform="translate(${x} 236) rotate(${tilt}) scale(${depth})"
          style="--stagger:${delay}">
            <g class="concert-arm"><g transform="scale(${index % 2 ? -1 : 1} 1)">${hand}</g></g>
          </g>`,
      )
      .join("") + heads;
  return row;
}
