// Symmetric fittings are drawn in LCD space. There are no external images,
// scene text or delayed callbacks in these layers.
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

export const medalWings = mirrored(
  `<g class="reward-wing">${wing}</g><g class="reward-foil">${foil}</g>`,
  540,
);
