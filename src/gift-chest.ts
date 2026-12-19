import type { Gift } from "./engine/types.ts";
// Each inline SVG needs independent gradient IDs during a multi-gift reveal.
let uid = 0;
export function chest(tone: Gift["tone"]) {
  const b = tone === "white" ? 0 : tone === "red" ? 1 : 2;
  const id = "j" + ++uid + "_",
    gold = b === 2,
    silver = b === 0;
  const [panel, metal, jewel, shadow] = (
    [
      [
        ["#fff", "#dbeeff", "#8195ba", "#435580", "#25355a"],
        ["#fff9e2", "#fdedac", "#c88036", "#824421"],
        ["#b4ffff", "#26dcff", "#1559e7", "#102f85"],
        "#1a2b4a",
      ],
      [
        ["#ffb988", "#fe4846", "#d30b37", "#91062c", "#42082a"],
        ["#fffdd3", "#ffdd6a", "#ea9124", "#803113"],
        ["#ffd8c7", "#ff5564", "#eb0034", "#76072e"],
        "#4e1023",
      ],
      [
        ["#fff9b2", "#ffce36", "#f99210", "#b45010", "#64260d"],
        ["#fffde4", "#ffef8c", "#f5b72e", "#a44b0f"],
        ["#f6caff", "#ce66ff", "#7a1bd8", "#39087c"],
        "#542310",
      ],
    ] as const
  )[b];
  const g = (n: string) => "url(#" + id + n + ")",
    gradient = (n: string, colors: readonly string[], x = false) =>
      '<linearGradient id="' +
      id +
      n +
      '" x2="' +
      (x ? 1 : 0) +
      '" y2="' +
      (x ? 0 : 1) +
      '">' +
      colors
        .map(
          (c, i) =>
            '<stop offset="' +
            i / (colors.length - 1) +
            '" stop-color="' +
            c +
            '"/>',
        )
        .join("") +
      "</linearGradient>";
  const P = (d: string, f: string, s = "none", w = 1) =>
    '<path d="' +
    d +
    '" fill="' +
    f +
    '" stroke="' +
    s +
    '" stroke-width="' +
    w +
    '" stroke-linejoin="round"/>';
  const mirror = (s: string) =>
    s + '<g transform="translate(200 0) scale(-1 1)">' + s + "</g>";
  const stud = (x: number, y: number, r = 3) =>
    '<g transform="translate(' +
    x +
    " " +
    y +
    ')"><circle r="' +
    r +
    '" fill="' +
    g("nail") +
    '" stroke="' +
    shadow +
    '" stroke-width=".9"/><circle cx="-1" cy="-1" r="' +
    r * 0.32 +
    '" fill="#fffde6"/></g>';
  function gem(x: number, y: number, r: number) {
    return (
      '<g transform="translate(' +
      x +
      " " +
      y +
      ") scale(" +
      r / 12 +
      ')">' +
      P("M0-15 13-2 0 15-13-2Z", g("brass"), shadow, 1.3) +
      P("M0-12 10-2 0 12-10-2Z", jewel[2]) +
      P("M0-12 4-2-10-2Z", jewel[0]) +
      P("M0-12 10-2 4-2Z", jewel[1]) +
      P("M0 12 10-2 4-2Z", jewel[3]) +
      P("M0 12-10-2-4-2Z", jewel[1]) +
      P("M0-12 4-2 0 4-4-2Z", jewel[1]) +
      P("M-3-6 0-9 2-6-1-4Z", "#fff") +
      "</g>"
    );
  }
  const rim = g("brass"),
    band = g("band"),
    ink = shadow;
  const lid =
    P("M7 85V71 Q7 38 34 35 H166 Q193 38 193 71 V85Z", g("top"), ink, 5) +
    P("M10 68Q11 40 35 39H165Q189 40 190 68", "none", metal[0], 3) +
    P("M13 55H187L189 62H11Z", "#fff5") +
    P("M10 70H190M21 45H179", "none", ink + "66", 1.2) +
    mirror(
      P("M8 81V66Q10 38 33 36L45 36Q26 43 25 66V81Z", band, ink, 1.5) +
        P("M13 77V62Q15 47 27 42", "none", metal[0], 2) +
        P("M40 82V65Q40 45 53 36H70Q58 47 58 65V82Z", band, ink, 2) +
        P("M44 78V62Q45 47 56 37", "none", metal[0], 2) +
        P("M54 78V62Q54 47 65 37", "none", metal[3], 1.6) +
        stud(50, 69) +
        stud(56, 47, 2.5) +
        stud(17, 69),
    ) +
    P("M69 75Q67 53 79 42H121Q133 53 131 75Z", "none", metal[0] + "a8", 1.4) +
    mirror(
      P(
        "M98 68 Q84 46 75 55Q71 61 82 64L78 59Q84 57 91 68L76 70Z",
        rim,
        ink,
        1,
      ),
    ) +
    P("M5 78H195L197 82V91H3V82Z", rim, ink, 2.6) +
    P("M7 81H193", "none", metal[0], 2.3) +
    mirror(stud(12, 85, 2.4) + stud(69, 85, 2.3)) +
    (gold
      ? P("M67 43 57 12 81 26 100 3 119 26 143 12 133 43Z", rim, ink, 3) +
        P("M70 38 65 22 82 32 100 12 118 32 135 22 130 38Z", "#ea7910") +
        mirror(stud(59, 13, 4) + gem(78, 32, 5)) +
        gem(100, 25, 11) +
        P("M66 40H134", "none", metal[0], 3)
      : "") +
    gem(100, 58, gold ? 14 : silver ? 8 : 11);
  const body =
    mirror(P("M16 143H43V155H20L16 152Z", rim, ink, 3)) +
    P("M9 89H191V138Q191 149 180 149H20Q9 149 9 138Z", g("body"), ink, 4) +
    P("M14 99H186M14 116H186M14 133H186", "none", ink + "88", 2) +
    P("M14 101H186M14 118H186M14 135H186", "none", "#ffffff44", 1.3) +
    P("M8 90H192V98H8Z", rim, ink, 2) +
    P("M10 138H190L186 147H14Z", rim, ink, 2) +
    mirror(
      P("M9 97H24V122L38 138H12Z", band, ink, 2) +
        P("M42 98H59V139H42Z", band, ink, 2) +
        P("M46 100V137", "none", metal[0], 2) +
        P("M60 102 78 110 65 113 78 124 61 134 67 124 61 118Z", rim, ink, 1) +
        P("M12 118 34 138H13Z", rim, ink, 1.5) +
        stud(17, 105) +
        stud(19, 132) +
        stud(50, 106) +
        stud(50, 131) +
        stud(73, 143, 2) +
        (silver ? "" : gem(33, 112, 7)) +
        (gold
          ? P(
              "M6 100 1 92 20 98 34 113 13 108 6 103 26 118 10 115Z",
              rim,
              ink,
              1.5,
            )
          : ""),
    ) +
    P("M12 140H188", "none", metal[0], 1.8);
  const lock =
    P(
      "M75 79 86 72H114L125 79V110L116 124 100 134 84 124 75 110Z",
      rim,
      ink,
      3,
    ) +
    P(
      "M80 82 89 77H111L120 82V108L112 120 100 127 88 120 80 108Z",
      g("band"),
      metal[0],
      1.8,
    ) +
    P("M85 87 91 82H109L115 87V108L100 121 85 108Z", g("brass"), ink, 1.7) +
    P("M95 100A8 8 0 1 1 105 100L108 112H92Z", "#1d1024", metal[0], 1.5) +
    stud(81, 85, 2) +
    stud(119, 85, 2) +
    stud(100, 125, 2);
  return (
    '<svg class="chest" viewBox="-3 -3 206 164" aria-hidden="true"><defs>' +
    gradient("top", [panel[2], panel[0], panel[1], panel[2], panel[3]]) +
    gradient("body", [panel[4], panel[2], panel[1], panel[3], panel[4]]) +
    gradient("brass", [metal[0], metal[1], metal[2], metal[3], metal[1]]) +
    gradient("band", [metal[3], metal[1], metal[0], metal[2], metal[3]], true) +
    gradient("nail", [metal[0], metal[1], metal[3]]) +
    "</defs>" +
    '<ellipse cx="100" cy="92" rx="88" ry="11" fill="#28102b"/>' +
    body +
    '<g class="lid">' +
    lid +
    lock +
    "</g></svg>"
  );
}
