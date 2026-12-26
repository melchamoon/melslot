// ライブチケットの印刷原稿。48×48、輪郭は約3、ハイライトは左上。
// levels[].mark がある絵は上半分に収める。下の数値とレベルの点は tile.ts が重ねる。
const ink = "#222541";
const white = "#fffefa";
const gold = "url(#paint-gold)",
  brass = "#f48b23",
  lemon = "#fff292";
const red = "url(#paint-red)",
  ruby = "#ab1c42";
const pink = "url(#paint-pink)",
  plum = "#912557";
const blue = "url(#paint-blue)",
  ocean = "#2643a4",
  ice = "#9bfbff";
const mint = "url(#paint-mint)",
  green = "#0b845f";
const violet = "url(#paint-violet)",
  grape = "#543391";
const pearl = "url(#paint-pearl)",
  silver = "url(#paint-silver)";
const paints = {
  gold: ["#fff378", "#ffca2c", "#ff9024"],
  red: ["#ff8371", "#ff374c", "#cf1946"],
  pink: ["#fface3", "#ff539f", "#d32478"],
  blue: ["#7ff4ff", "#23b5ff", "#3262ed"],
  mint: ["#aefa73", "#43dc8d", "#00a08a"],
  violet: ["#cf9dff", "#9554f7", "#6341d7"],
  pearl: ["#fff", "#fffef4", "#a0dbff"],
  silver: ["#fff", "#badaff", "#7093d1"],
};
const path = (d: string, fill: string, width = 3, stroke = ink) =>
  `<path d="${d}" fill="${fill}" stroke="${width ? stroke : "none"}" stroke-width="${width}"/>`;
const fill = (d: string, color = ink) => path(d, color, 0);
const line = (d: string, width = 3, color = ink) =>
  path(d, "none", width, color);
const shine = (d: string, width = 2.3) => line(d, width, white);
const circle = (
  x: number,
  y: number,
  r: number,
  color: string,
  width = 0,
  stroke = ink,
) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="${width ? stroke : "none"}" stroke-width="${width}"/>`;
const box = (
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
  width = 3,
) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}" stroke="${width ? ink : "none"}" stroke-width="${width}"/>`;
const group = (transform: string, ...drawings: string[]) =>
  `<g transform="${transform}">${drawings.join("")}</g>`;
const at = (x: number, y: number, scale: number, art: string) =>
  group(`translate(${x} ${y}) scale(${scale})`, art);
const rotate = (angle: number, x: number, y: number, ...art: string[]) =>
  group(`rotate(${angle} ${x} ${y})`, ...art);
const mirror = (art: string) => group("translate(48 0) scale(-1 1)", art);
const spark = (x: number, y: number, r: number, color = gold, w = 2.2) =>
  path(
    `M${x} ${y - r}Q${x + r * 0.2} ${y - r * 0.2} ${x + r} ${y}Q${x + r * 0.2} ${y + r * 0.2} ${x} ${y + r}
Q${x - r * 0.2} ${y + r * 0.2} ${x - r} ${y}Q${x - r * 0.2} ${y - r * 0.2} ${x} ${y - r}Z`,
    color,
    w,
  );
const star = (x: number, y: number, r: number, color = gold, w = 2.7) => {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI * i) / 5;
    const len = i % 2 ? r * 0.51 : r;
    return [x + len * Math.sin(a), y - len * Math.cos(a)]
      .map((n) => +n.toFixed(2))
      .join(" ");
  });
  return path("M" + points.join("L") + "Z", color, w);
};

// 押し順ベルと小役の目押し。照準に入るものを変える。
const sight =
  circle(24, 24, 17.5, pearl, 3) +
  line("M24 2V10M24 38V46M2 24H10M38 24H46", 3.5);
const bell =
  circle(24, 8, 5, gold, 3) +
  circle(24, 8, 1.8, ink) +
  path(
    "M4 36C4 31 10 32 10.5 22C11 12 17 9 24 9S37 13 37.5 22C38 32 44 31 44 36Q44 41 24 41T4 36Z",
    gold,
  ) +
  fill("M27 11Q36 14 36 25L38 29L31 28Q33 14 27 11", brass) +
  line("M8 31Q24 26 40 31", 2.3, "#894117") +
  path("M5 36Q24 31 43 36Q42 41 24 41T5 36Z", "#bc4d1c", 2.4) +
  circle(24, 39, 5.5, gold, 2.6) +
  shine("M16 22Q16 17 21 15M12 33L17 32", 2.7);
const crown =
  path("M4 15L15 23L24 9L33 23L44 15L39 37H9Z", gold) +
  box(9, 33, 30, 7, 2, gold, 2.7) +
  path("M24 18L29 24L24 30L19 24Z", red, 2) +
  circle(5, 14, 3.1, red, 2) +
  circle(24, 8, 3.6, red, 2) +
  circle(43, 14, 3.1, red, 2);
const shiftArrow = path("M20 9H32V3L44 13L32 23V17H20Z", mint, 3);
const stopwatch =
  line("M24 3H32M28 4V7M38 7L36 9", 3.4) +
  circle(28, 16, 10.5, blue, 2.9) +
  circle(28, 16, 7.3, white) +
  line("M28 11V16L33 14", 2.6) +
  line("M3 16H16M9 10H14M8 22H13", 3.1);
const fastPlay =
  path("M6 4L24 14L6 25Z", blue, 3.1) +
  path("M22 4L41 14L22 25Z", mint, 3.1) +
  shine("M26 10L30 12", 2);
const cabinet =
  box(4, 2, 17, 24, 3, silver, 2.8) +
  box(7, 6, 11, 8, 1, ink, 0) +
  line("M10 9V11M15 9V11", 2, lemon) +
  line("M9 19H16", 3, "#c32b58");
const glass =
  line("M29 18L39 26", 7.5) +
  line("M30 19L38 25", 2.8, "#fe5a5d") +
  circle(22, 12.5, 10.5, blue, 3.2) +
  shine("M16 12Q17 8 21 7", 2.5) +
  spark(8, 19, 5, lemon, 1.8);

// 持ち手の形・刻印・地金で3種の鍵を区別。金と闇は特殊設定の番号を彫る。
function key(kind: "normal" | "gold" | "night") {
  const metal = { normal: silver, gold, night: violet }[kind];
  const shaft =
    path("M26 14L34 22L25 31L20 30L21 36L14 35L15 42L4 44V36Z", metal, 3.2) +
    shine("M23 21L8 36", 2.2);
  if (kind === "normal")
    return (
      shaft +
      path("M18 11L28 3H37L45 11V20L36 29H27L18 20Z", silver, 3.2) +
      circle(33, 14, 5.3, blue, 2.8) +
      shine("M22 13L29 7") +
      line("M17 25L23 31", 3.3)
    );
  if (kind === "gold")
    return (
      shaft +
      path(
        "M29 2L34 6L40 5L42 11L46 15L43 20L43 26L36 27L31 31L25 28L20 28L18 22L14 17L17 12L18 6L24 6Z",
        gold,
        2.8,
      ) +
      fill("M23 10H38L37 14L30 25H24L32 15H23Z") +
      spark(8, 13, 6)
    );
  return (
    shaft +
    path(
      "M30 2L37 8L45 5L43 17Q43 27 31 32Q19 28 17 20L14 6L23 9Z",
      violet,
      3,
    ) +
    circle(30, 18, 9, grape) +
    path("M30 11C22 11 22 25 30 25S38 11 30 11Z", "none", 3.8, white) +
    spark(7, 19, 5, pink, 2)
  );
}

// リールの図柄。2種類の7は炎と氷、弱・強セッション目は一音と二音。
const replay =
  path("M2 24L12 8H36L46 24L36 40H12Z", blue, 3) +
  fill("M6 21L14 10H34L39 17Q21 14 6 21", "#94efff") +
  path(
    "M34 23C39 34 29 36 22 36C6 36 7 15 22 15H24V10L35 18L24 25V20H22C14 20 14 31 22 31Q32 31 29 23Z",
    white,
    1.7,
  );
const cherry =
  path("M20 8Q33-2 44 12Q31 19 20 8Z", mint, 2.8) +
  path("M21 7Q13 2 6 11Q15 15 21 7Z", mint, 2.5) +
  circle(34, 30.8, 11.8, red, 3) +
  circle(14.2, 32, 12.3, red, 3) +
  fill(
    "M5 34Q13 44 24 32Q23 42 14 43Q7 42 5 34M28 38Q38 38 43 30Q43 41 33 41Z",
    ruby,
  ) +
  line("M14 23Q21 16 20 5Q30 12 34 22", 5.4) +
  line("M14 23Q21 16 20 5Q30 12 34 22", 1.95, green) +
  shine("M7 30Q7 27 10 26M29 27L31 26", 3.2);
const melon = rotate(
  -12,
  24,
  24,
  path("M3 11H45V16Q44 38 24 38T3 16Z", mint, 3),
  path("M8 12H40Q40 32 24 32T8 12Z", white, 2),
  fill("M10 13H38Q37 29 24 29T10 13", red),
  line("M16 19L15 21M24 22V24M32 19L33 21", 3.2),
  shine("M14 15H23", 2.3),
);
const note = (color: string) =>
  path(
    "M19 4Q22 9 32 12Q45 16 36 29Q35 22 26 21V33C26 44 5 49 5 37Q5 28 19 29Z",
    color,
    3.3,
  ) + shine("M10 36L14 34M24 12L29 15", 2.6);
const chord =
  path(
    "M11 12L40 4V32C40 42 24 45 24 36Q24 29 33 29V18L18 22V36C18 47 2 49 2 40Q2 33 11 33Z",
    pink,
    3,
  ) +
  shine("M16 15L35 10", 2.5) +
  path("M32 1L23 13H29L23 25L40 9H33L39 1Z", gold, 2.3);
// ブーストの上矢印と区別できるよう、必中はリール窓の中段に図柄を止める。
const middleReel =
  box(6, 3, 36, 42, 6, silver, 3.2) +
  box(7.6, 9, 32.8, 30, 1.4, white, 0) +
  line("M7 9H41M7 39H41", 2.6) +
  shine("M12 6H23M12 42H19", 1.8) +
  at(9, 9, 0.625, cherry) +
  path("M2 17L11 24L2 31ZM46 17L37 24L46 31Z", gold, 2.6);
const seven = (color: string) =>
  path(
    "M5 10Q17 7 29 10L44 7L43 14Q29 25 26 40H10Q14 28 26 19H14L12 24H4Z",
    color,
    3.3,
  ) +
  shine("M9 15Q16 12 27 14L37 12", 2.6) +
  fill("M16 37Q23 27 31 23L24 37Z", color === red ? "#ff9e43" : ice);
const flame = path(
  "M12 41Q0 35 5 19L10 24Q15 17 11 7L21 12L28 2L36 16L42 9Q49 24 42 34L36 41L32 34L27 44Z",
  gold,
  2.7,
);
const frost =
  path(
    "M3 28L12 23L8 7L21 12L29 2L35 16L45 22L38 29L41 42L25 37L16 45Z",
    ice,
    2.6,
  ) +
  fill("M25 35L35 23L39 39ZM12 27L16 42L23 33Z", "#4ccdf5") +
  shine("M34 36L37 38");
const bolt =
  path("M26 3L9 27H21L17 45L40 18H27L34 3Z", gold, 3) +
  shine("M26 10L18 21", 2.4);
// % は残量ではなく短縮率。砂時計と稲妻の下を数値用に空ける。
const quickCharge =
  path("M6 4H25Q25 10 19 14Q25 18 25 24H6Q6 18 12 14Q6 10 6 4Z", pearl, 3) +
  fill("M9 8H22L15.5 14ZM8 23L15.5 17L23 23Z", blue) +
  line("M5 3H26M5 25H26", 5.4) +
  line("M5 3H26M5 25H26", 1.9, ice) +
  path("M34 2H43L37 11H45L29 27L32 16H25Z", gold, 2.8) +
  shine("M35 5L31 11", 2);
const rings =
  circle(15, 24, 11.6, "none", 10) +
  circle(33, 24, 11.6, "none", 10) +
  circle(15, 24, 11.6, "none", 4.8, "#ff4579") +
  circle(33, 24, 11.6, "none", 4.8, "#36d9ff") +
  line("M24 16Q29 24 23 32", 5, "#ff4579") +
  shine("M6 21Q7 17 12 15M36 15L40 18");

// 公園と練習。引きで読める街灯とベンチ、招待状、振り子、判を押したカード。
const park =
  line("M12 20V42M6 43H18M12 3V7", 4) +
  path("M3 12L12 5L21 12L17 25H7Z", gold, 3) +
  line("M4 13H20", 2.4) +
  shine("M10 17V21") +
  line("M23 36V43M41 36V43", 3.5) +
  box(21, 25, 22, 8, 2, "#ff7858", 2.8) +
  box(18, 33, 28, 5, 2, brass, 2.7) +
  path("M37 3Q35 14 46 15Q40 23 32 17Q25 9 37 3Z", lemon, 2.6);
const envelope =
  rotate(
    -8,
    24,
    25,
    path("M4 19L21 5Q24 3 27 5L44 19V40H4Z", pink, 3) +
      box(10, 10, 28, 24, 3, pearl, 2.6) +
      line("M16 17H29M16 23H24", 2.6, "#7d91c0") +
      path("M4 19L24 32L44 19V40Q44 43 41 43H7Q4 43 4 40Z", red, 3) +
      line("M6 40L17 30M42 40L31 30", 2.5, plum) +
      star(24, 31, 8, gold, 2.3),
  ) + spark(38, 8, 6, gold);
const metronome =
  path("M14 4H27L37 43H4Z", red, 3) +
  path("M17 8H24L29 32H11Z", pearl, 2.6) +
  line("M20 32L37 5", 3.6) +
  rotate(32, 30, 16, box(26, 12, 8, 8, 1, gold, 2.3)) +
  circle(20, 35, 4, ink) +
  circle(20, 35, 1.7, white) +
  line("M39 21V33M33 27H45", 5.8) +
  line("M39 21V33M33 27H45", 2.7, lemon);
const attendance =
  rotate(
    -9,
    24,
    24,
    box(4, 9, 39, 31, 5, pearl, 3) +
      path("M4 20V14Q4 9 9 9H38Q43 9 43 14V20Z", red, 2.8) +
      line("M14 5V13M33 5V13", 4.6) +
      circle(13, 28, 3, blue) +
      circle(21, 28, 3, blue) +
      line("M10 35H19", 2.4, ocean),
  ) +
  circle(34, 33, 11, red, 2.8) +
  line("M28 33L32 37L40 28", 3.8, white);

// ステージの扉、幕開け、和太鼓。楽器と舞台が主役になるよう、字で補わない。
const portal =
  path("M6 42V20C6-2 42-2 42 20V42Z", violet, 3.3) +
  path("M12 42V20C12 5 36 5 36 20V42Z", grape, 2.6) +
  path("M6 42V20Q7 10 17 6V37ZM42 42V20Q41 10 31 6V37Z", pink, 2.8) +
  path("M8 44L19 36H29L40 44Z", gold, 2.6) +
  at(10, 7, 0.66, note(gold)) +
  spark(38, 7, 6);
const curtainSide =
  path("M3 6H21Q21 19 10 25Q16 31 16 42L3 39Z", red, 2.8) +
  line("M10 10L8 17M8 32L9 38", 2.5, ruby) +
  box(2, 23, 10, 5, 2, gold, 2.2);
const curtain =
  line("M3 6H45", 5.5) +
  line("M3 6H45", 2.3, lemon) +
  curtainSide +
  mirror(curtainSide) +
  star(24, 22, 11.2, gold, 2.6) +
  line("M24 37V44M18 40H30", 2.6);
const drum =
  line("M6 5L31 26M42 5L17 26", 6.5) +
  line("M6 5L31 26M42 5L17 26", 2.7, "#ffbf66") +
  path("M5 23Q9 16 24 16T43 23L40 38Q24 49 8 38Z", red, 3.1) +
  line("M10 36Q23 44 38 36", 2.5, ruby) +
  path("M5 23C5 12 43 12 43 23S5 34 5 23Z", pearl, 3.1) +
  fill("M11 23Q20 18 35 22Q24 21 11 23", brass) +
  [13, 24, 35].map((x, i) => circle(x, i === 1 ? 37 : 35, 1.8, lemon)).join("");
const mic =
  rotate(
    36,
    24,
    24,
    path("M17 20L21 44H27L31 20Z", blue, 3.1) +
      line("M22 33H26", 2.2, ocean) +
      circle(24, 14, 12, pink, 3) +
      shine("M17 11L21 8", 2.7) +
      line("M13 17H35", 3.3),
  ) +
  line("M7 8L12 13M3 19H10M18 3L19 9", 3.3) +
  spark(37, 34, 8, gold, 2.6);
function chest(upper: boolean) {
  const trim = upper ? gold : silver;
  const body = upper ? violet : pearl;
  return (
    (upper ? "" : spark(35, 9, 7)) +
    path("M4 25V21Q4 12 13 12H35Q44 12 44 21V25Z", body, 3) +
    box(5, 25, 38, 17, 2, body, 3) +
    path(
      "M11 26V20Q11 13 16 13H19Q16 17 16 20V26ZM32 26V20Q32 17 29 13H32Q37 13 37 20V26Z",
      trim,
      2.1,
    ) +
    box(5, 25, 6, 16, 1, trim, 2.1) +
    box(37, 25, 6, 16, 1, trim, 2.1) +
    box(3, 23, 42, 5, 1.8, trim, 2.6) +
    (upper
      ? at(10, -1, 0.58, crown) +
        path("M24 18L33 26L24 36L15 26Z", gold, 2.7) +
        path("M24 22L28 26L24 31L20 26Z", pink, 1.6)
      : box(18, 22, 12, 12, 3, gold, 2.6) +
        circle(24, 27, 2, ink) +
        line("M24 28V30", 2.1))
  );
}

// 花火の玉・再点火・大輪。虹玉が二つになるときは導火線を左右に振り分ける。
const shell =
  line("M22 14Q19 4 34 6", 3.6) +
  spark(37, 7, 6, gold, 2.2) +
  box(18, 10, 11, 6, 1.6, brass, 2.4) +
  circle(23, 29, 16.5, violet, 3.2) +
  path("M7 28Q8 19 16 16L36 40Q32 45 22 45Z", blue, 0) +
  fill("M7 26Q7 21 13 17L39 33L35 40Z", "#36e6b7") +
  fill("M10 20Q12 17 18 15L39 27L38 34Z", "#ffdf46") +
  fill("M14 16Q20 12 27 14L38 22L39 28Z", "#ff5363") +
  circle(23, 29, 16.5, "none", 3.2) +
  shine("M13 25Q14 21 19 20", 3.9) +
  spark(34, 37, 6, white, 1.7);
const revival =
  path("M6 23C7 9 20 3 31 8C49 15 43 42 25 42C17 42 11 38 9 33", "none", 9) +
  line(
    "M6 23C7 9 20 3 31 8C49 15 43 42 25 42C17 42 11 38 9 33",
    3.8,
    "#fa528b",
  ) +
  path("M1 13L6 27L17 17Z", pink, 2.5) +
  star(25, 24, 11, gold, 2.4);
function firework() {
  let petals = "";
  for (let i = 0; i < 10; i++) {
    const color = [red, blue, pink, mint, violet][i % 5];
    petals += rotate(
      36 * i,
      24,
      24,
      path("M24 15Q15 3 24 2Q33 3 24 15Z", color, 2.1),
    );
  }
  return petals + star(24, 24, 11, gold, 2.5) + circle(23, 22, 2, white);
}

// 飛行・宇宙。飛び出す機体、カールする風、月の地表をそれぞれ描く。
const rocket =
  path("M9 30Q-1 31 3 22L10 16L21 15L30 29L29 37L20 45L18 35Z", red, 3) +
  path("M6 34Q2 35 2 46Q15 46 16 40Z", gold, 2.6) +
  path("M8 29Q21 1 45 3Q46 27 19 39Z", pearl, 3.2) +
  path("M29 6Q35 2 45 3Q45 12 42 19Z", red, 2.7) +
  circle(26.8, 20.6, 6.3, blue, 2.7) +
  circle(25, 19, 1.8, white) +
  line("M9 32L16 39", 3.6);
const gust =
  path("M24 3L38 21H29V41L19 45V21H10Z", mint, 3.1) +
  shine("M24 10L20 16", 2.6) +
  line(
    "M11 27C6 20 -1 31 9 34Q16 36 14 43M37 27C42 20 49 31 39 34Q32 36 34 43",
    4,
  ) +
  line(
    "M11 27C6 20 -1 31 9 34Q16 36 14 43M37 27C42 20 49 31 39 34Q32 36 34 43",
    1.7,
    "#50caff",
  );
const landing =
  circle(23, 27, 17, silver, 3.2) +
  fill("M7 27Q17 42 38 22Q40 42 20 43Q10 41 7 27", "#7a8dd0") +
  circle(14, 23, 3.3, "#91a6d5") +
  circle(28, 34, 4, "#5668a3") +
  circle(17, 35, 1.6, white) +
  line("M23 26L26 4", 3.7) +
  line("M19 26H26", 2.7) +
  path("M26 4Q31 1 36 5Q40 8 46 5L43 18Q38 20 34 17Q30 14 25 17Z", red, 2.8) +
  shine("M29 7L34 8", 2.1) +
  spark(8, 8, 5, gold, 2);
const moon =
  path("M25 4C13 20 30 35 44 22A20 20 0 1 1 25 4Z", gold, 3.1) +
  fill("M7 23Q13 40 36 35Q27 46 15 39Q7 35 7 23", brass) +
  shine("M10 22Q10 16 15 13", 3) +
  star(35, 12, 9, pink, 2.5) +
  spark(35, 37, 6, lemon, 2.1);

const icons: Record<import("./catalog.ts").SkillId, string> = {
  autoAim: sight + at(9, 8, 0.63, bell),
  waitCut: stopwatch,
  stageMove:
    path("M3 39L9 26H39L45 39L32 44L16 40L3 44Z", mint) +
    path("M24 38C20 32 9 24 9 16A15 15 0 1 1 39 16C39 24 28 32 24 38Z", red) +
    circle(24, 16, 6, white, 2.5) +
    shine("M14 15Q15 9 20 7"),
  aimMaster:
    line("M24 2V8M2 25H9M39 25H46M24 40V46", 3.8) +
    circle(24, 24, 17.5, "#4741a2", 3) +
    at(3, 3, 0.87, crown),
  autoPlay: fastPlay,
  moveSeat: cabinet + shiftArrow,
  readSetting: glass,
  settingKey: key("normal"),
  goldKey: key("gold"),
  darkKey: key("night"),
  flagBell: rotate(-10, 24, 24, bell),
  flagReplay: replay,
  flagWeak: note(pink) + spark(39, 33, 6, blue, 2.3),
  flagCherry: cherry,
  flagMelon: melon,
  flagStrong: chord,
  middleChance:
    at(0, 12, 0.75, cherry) + path("M36 2L46 14H41V26H31V14H25Z", gold, 2.8),
  flagMiddle: middleReel,
  flagRed7: flame + at(1, 2, 0.93, seven(red)),
  flagBlue7: frost + at(1, 2, 0.93, seven(blue)),
  flagDual: at(3, 3, 0.87, rings) + at(2, 0, 0.95, bolt),
  chargeCut: quickCharge,
  parkPromise: park,
  trainingInvite: envelope,
  extraPractice: metronome,
  perfectAttendance: attendance,
  superSession: portal,
  openingBreak: curtain,
  giftBox: chest(false),
  red7Double:
    group("translate(1 -1) scale(.73 .84)", seven(red)) +
    group("translate(15 10) scale(.73 .84)", seven(red)),
  blue7Up:
    at(0, 6, 0.87, seven(blue)) + spark(36, 11, 10) + spark(39, 34, 5, blue),
  rainbowShell: shell,
  mineRevival: revival,
  dualDriveUp:
    at(2, 3, 0.9, rings) +
    spark(24, 22, 10, gold, 2.6) +
    spark(39, 7, 5, white, 2.3),
  updraft: gust,
  moonLanding: landing,
  rocketStart: rocket,
  encoreBoost: mic,
  festivalBoost: drum,
  upperGift: chest(true),
  grandFinale: firework(),
  doubleRainbow: at(11, 0, 0.85, shell) + at(-2, 11, 0.77, mirror(shell)),
  relaunch:
    circle(23, 25, 17, "none", 9) +
    circle(23, 25, 17, "none", 3.8, "#5bd3ff") +
    path("M2 11L5 25L18 15Z", blue, 2.6) +
    at(11, 0, 0.76, rocket),
  moonBlessing: moon,
};

// 同じ絵のパスをページ中に繰り返さず、ツリーと詳細で原稿を共有する。
export function iconDefs() {
  const gradients = Object.entries(paints)
    .map(
      ([id, [light, main, shade]]) =>
        `<linearGradient id="paint-${id}" x1=".35" y1="0" x2=".65" y2="1"><stop stop-color="${light}"/>
<stop offset=".52" stop-color="${main}"/><stop offset="1" stop-color="${shade}"/></linearGradient>`,
    )
    .join("");
  const art = Object.entries(icons)
    .map(
      ([id, svg]) =>
        `<g id="art-${id}" stroke-linecap="round" stroke-linejoin="round">${svg}</g>`,
    )
    .join("");
  return `<defs id="skill-prints">${gradients}${art}</defs>`;
}
