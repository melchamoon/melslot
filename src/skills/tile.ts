import type { Skill } from "./catalog.ts";
export const paper = { base: "#b5daff", role: "#ffab88", live: "#ffda63" };
const SHAPE =
  "M-23-24H23Q26-24 26-21V-5A5 5 0 0 0 26 5V21Q26 24 23 24H-23Q-26 24-26 21V5A5 5 0 0 0-26-5V-21Q-26-24-23-24Z";
const stubs =
  '<path class="stubs" d="M-25-21Q-25-23-23-23H-20V23H-23Q-25 23-25 21V6Q-15 0-25-6ZM25-21Q25-23 23-23H20V23H23Q25 23 25 21V6Q15 0 25-6Z"/>' +
  '<path class="perforation" d="M-20-23V23M20-23V23" stroke-dasharray="2.4 3" fill="none"/>';

/** 図柄と、段階に応じた速度や短縮率。数値の幅はミシン目の内側に収める。 */
function glyph(skill: Skill, have: number) {
  const mark = skill.levels[Math.max(1, have) - 1].mark;
  const multi = skill.levels.length > 1;
  const size = multi ? 34 : 39;
  const top = multi ? -21 : -size / 2;
  const label = mark
    ? `<text class="mark" x="0" y="10"${mark.length >= 4 ? ' textLength="34" lengthAdjust="spacingAndGlyphs"' : ""}>${mark}</text>`
    : "";
  return `<g class="glyph"><use href="#art-${skill.id}" transform="translate(${-size / 2} ${top}) scale(${size / 48})"/>${label}</g>`;
}

function pips(total: number, have: number) {
  if (total < 2) return "";
  // 10段階は5個ずつに区切る。細い輪郭がつぶれないよう塗りだけで表す。
  if (total === 10) {
    return Array.from({ length: total }, (_, i) => {
      const x = (i - 4.5) * 3.6 + (i < 5 ? -1 : 1);
      return `<rect class="pip${i < have ? " on" : ""}" x="${(x - 1.22).toFixed(2)}" y="14.6" width="2.44" height="4.8" rx="1.22"/>`;
    }).join("");
  }
  const [gap, r] =
    total > 8 ? [3.88, 1.48] : total > 5 ? [6, 2.15] : [7.6, 2.6];
  return Array.from({ length: total }, (_, i) => {
    const x = (i - (total - 1) / 2) * gap;
    return `<circle class="pip${i < have ? " on" : ""}" cx="${x}" cy="17" r="${r}"/>`;
  }).join("");
}

function stock() {
  return `<path class="side" d="${SHAPE}" transform="translate(0 2.6)"/><path class="face" d="${SHAPE}"/>${stubs}`;
}

/** look は購入・チャージ状態。外周は条件の進捗、下の点は取得済みのレベル。 */
export function tile(
  skill: Skill,
  look: string,
  { progress = 0, have = 0 } = {},
) {
  const ring = `d="${SHAPE}" transform="scale(1.12)"`;
  return (
    `<svg class="tile ${look}" style="--stock:${paper[skill.branch]}" viewBox="-30 -30 60 60" aria-hidden="true">` +
    `<path class="ring" ${ring} vector-effect="non-scaling-stroke"/>` +
    (progress
      ? `<path class="progress" ${ring} pathLength="100" stroke-dasharray="${progress} 100"/>`
      : "") +
    stock() +
    glyph(skill, have) +
    pips(skill.levels.length, have) +
    "</svg>"
  );
}

// 前提未達では、固有の図柄も系統色・レベルも出さない。
export const mysteryTile = () =>
  '<svg class="tile mystery" viewBox="-30 -30 60 60" aria-hidden="true">' +
  stock() +
  '<text text-anchor="middle" y="5" fill="#c5badc" font-size="14" font-weight="700">？？？</text></svg>';
