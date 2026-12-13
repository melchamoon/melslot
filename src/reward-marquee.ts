// Symmetric fittings are drawn in LCD space. There are no external images,
// scene text or delayed callbacks in these layers.
const rig = `
  <path fill="currentColor" d="M0 2H228L204 13H100L37 60H0Z"/>
  <path fill="#fff5ce" d="M0 0H293L190 6H32L0 34Z"/>
  <path fill="currentColor" d="M0 94L42 56H77L29 112L77 167H41L0 129Z"/>
  <path fill="#fff1ba" d="M0 130L47 179H74L68 187H43L0 145Z"/>
  <path fill="currentColor" d="M0 160L49 205H255L274 218H0Z"/>
  <path fill="#fff9cf" d="M0 186L26 209H141L94 216H0Z"/>
  <path stroke="#fff2cb" fill="none" stroke-width="3" d="M120 21H64L18 68M16 170L48 198H149"/>
  <g class="opening-flood">
    <path d="M81 3L323 218H122L63 17Z" fill="currentColor" opacity=".27"/>
    <path d="M81 3L294 218H236L66 17Z" fill="#fffcd5" opacity=".36"/>
    <path d="M81 3L286 218H266L79 17Z" fill="white" opacity=".52"/>
    <ellipse cx="74" cy="13" rx="22" ry="12" fill="#fffdf4"/>
    <path d="M36 15L72 9L77 0L81 9L130 13L81 16L74 48L68 16Z" fill="white"/>
  </g>`;

const wing = `
  <path fill="currentColor" d="M28 188L172 220L186 238L90 220Z"/>
  <path fill="#fff4b1" d="M48 226L160 247L174 259L89 250Z"/>
  <path fill="currentColor" d="M61 262L175 270L141 281H94Z"/>
  <path fill="currentColor" d="M62 299L168 289L154 302L86 319Z"/>
  <path fill="#ffefa4" d="M32 329L177 310L160 325L70 350Z"/>
  <path fill="#ffef9c" d="M86 137L92 160L118 165L92 169L86 190L80 169L52 165L80 160Z"/>`;

const foil = Array.from({ length: 14 }, (_, i) => {
  const x = 36 + ((i * 79) % 188);
  const y = 54 + ((i * 163) % 405);
  return `<path style="--n:${i}" transform="translate(${x} ${y}) rotate(${i * 53})"
    d="M0 0L8 3L6 17L-2 13Z" fill="currentColor"/>`;
}).join("");

function mirrored(art: string, height: number) {
  return `<svg viewBox="0 0 960 ${height}" preserveAspectRatio="none" aria-hidden="true">
    <g>${art}</g><g transform="translate(960 0) scale(-1 1)">${art}</g>
  </svg>`;
}

export const marquee = mirrored(rig, 220);
export const medalWings = mirrored(
  `<g class="reward-wing">${wing}</g><g class="reward-foil">${foil}</g>`,
  540,
);
