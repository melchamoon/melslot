import more from "./nantoka-2.js";
export default function install(kit) {
  const { sin, cos, abs } = Math;
  const {
    S,
    c,
    seg,
    eo,
    eio,
    back,
    hs,
    crop,
    ink,
    box,
    nextTag,
    rose,
    sky,
    pi,
    group,
    oval,
    path,
    line,
    label,
    spark,
    action,
    meadow,
    shadow,
    hop,
    alpha,
    dust,
    chicken,
    toolAt,
    firstStep,
    strideMs,
    pairs,
    arrival,
    approach,
    trail,
    cluckAt,
    lookUp,
    question,
  } = kit;
  S.ambush = {
    tr: "soft",
    bgm: [
      "march",
      {
        at: 0,
        fade: 0.072,
      },
    ],
    done: arrival + 6 * 31 + 122,
    enter(a) {
      for (let i = 0; i < pairs; i++)
        a(
          firstStep + 2 * i * strideMs,
          "walk",
          0.17 + 0.63 * (i / (pairs - 1)) ** 1.5,
        );
      a(cluckAt, "cluck", 0.98);
      a(arrival, "hit", 0.68);
    },
    draw(t) {
      meadow(t, 1);
      const { x, y, z } = approach(t);
      const phase = (pi * (t - firstStep)) / strideMs;
      const run = 1 - eio(seg(t, arrival - 56, 194));
      const flight = abs(sin(phase)) * run;
      // 鳴き声の短い「コ」と長い「ケーッ」の間に一度くちばしを閉じる。
      const dt = t - cluckAt;
      const open =
        hop(dt, -28, 167, 0.82) +
        eio(seg(dt, 155, 93)) *
          (1 - 0.72 * eio(seg(dt, 581, 175))) *
          (0.93 + 0.07 * sin(t * 0.022));
      shadow(x, y - 3, (302 - 38 * flight) * z);
      trail(t);
      chicken(
        x,
        y - (42 * flight + hop(t, arrival, 272, 11)) * z,
        z,
        t,
        false,
        open,
        {
          run,
          phase,
        },
      );
      lookUp(t, 0);
      lookUp(t, 1);
      alpha(seg(t, 1020, 100), () => action(625, 287, 0.6, 0.84));
      label("コケーッ", t, cluckAt, 876, 207, 86, rose, false, 1410);
      question(t);
      nextMark(t);
    },
  };
  // 各原画で、メルのさすまたの先とナギの髪のすき間を通る境界。
  // ナギが先に踏み出し、メルが少し遅れて跳べるように二人を別々に描く。
  const poses = {
    lead: {
      w: 1676,
      h: 742,
      seam: "M845 0 V398 L866 426 L895 449 L907 501 L900 742",
    },
    charge: {
      w: 1759,
      h: 747,
      seam: "M885 0 V270 L922 310 L911 340 L905 381 L932 435 L935 451 L944 456 L955 460 L969 465 L971 747",
    },
  };
  function actor(name, nagi, x, y, scale, angle = 0) {
    const { w, h, seam } = poses[name];
    group(x, y, angle, scale, () => {
      if (name === "lead") c.translate(nagi ? -1185 : -400, -h);
      else c.translate(-w, -431);
      c.clip(new Path2D(seam + " H" + (nagi ? w : 0) + " V0Z"));
      crop(name, [0, 0, 1, 1], 0, 0, w, h);
    });
  }
  const jumpAt = 325,
    readyAt = jumpAt + 361,
    cheerAt = 848;
  S.brace = {
    tr: "zoom",
    done: cheerAt + 5 * 35 + 140,
    enter(a) {
      a(236, "pop");
      a(readyAt - 120, "ready", 0.98);
      a(cheerAt, "pop");
    },
    draw(t) {
      meadow(t, 2);
      const p = eio(seg(t, jumpAt, readyAt - jumpAt)),
        x = 772 + 93 * p,
        y = 775 + 31 * p;
      chicken(
        1833 - 68 * eo(seg(t, 15, 911)),
        1069,
        1.58,
        t,
        false,
        0.45 + 0.23 * sin(t * 0.004),
      );
      shadow(260, 762, 143);
      shadow(x, y, 162);
      actor("lead", false, 260, 762 - hop(t, 236, 341, 36), 0.577);
      actor(
        "lead",
        true,
        x,
        y - hop(t, jumpAt, readyAt - jumpAt, 48),
        0.642 + p * 0.045,
      );
      if (t >= readyAt) {
        spark(x + 303, 437, 64, t, 1);
        spark(x + 190, 584, 42, t, 6);
      }
      label("ワッ", t, 236, 248, 144, 97, rose, false, 865);
      label("いっしょに！", t, cheerAt, 835, 41, 115, sky);
      nextMark(t);
    },
  };

  // さすまたを持つ手と駆け出す姿をひと続きに見せる。
  const shout = (t) => label("なんとかなれー！", t, 0, 800, 36, 123, ink, true);
  const nextMark = (t) =>
    nextTag(t, {
      size: 52,
    });
  const stepMs = 82,
    leapAt = 6 * stepMs;
  function stride(t, takeoff) {
    if (t >= takeoff) return 0;
    return hop(t % stepMs, 0, stepMs, 12);
  }
  S.rush = {
    tr: "zoom",
    len: 1390,
    enter(a) {
      a(0, "dash", 0.91);
      a(leapAt, "leap", 0.79);
    },
    draw(t) {
      const f = eio(seg(t, 68, 1240)),
        j = hop(t, leapAt, 1090, 1);
      meadow(t, 3);
      for (let n = 0; n < 15; n++) {
        const localx = 1650 - ((t * 0.8 + hs(n * 13) * 1810) % 1850),
          y = 177 + hs(n * 7) * 551;
        alpha(0.46, () =>
          line(
            "M" + localx + " " + y + " l" + (40 + 105 * hs(n + 14)) + " -3",
            n % 3 ? "#fff" : "#e7ba88",
            4 + 6 * hs(n),
          ),
        );
      }
      const x = 1440 - 98 * f;
      shadow(x, 806, 276);
      chicken(x, 801, 0.884, t, false, 0.77 - 0.62 * f);
      // 二人とも踏み切るまで足を影に付ける。さすまたの先がくちばしに届く前に寄りへ。
      const tipX = 866 + 147 * f,
        z = 0.79 + 0.152 * f;
      const mel = tipX - 54 - 22 * hop(t, 286, 993, 1);
      const mj = hop(t, leapAt + stepMs, 1050, 1);
      const scale = z / 1.759;
      const nagiX = tipX - 460 * scale,
        melX = mel - 1320 * scale;
      shadow(nagiX, 793, 158 - 28 * j);
      shadow(melX, 767, 161 - 28 * mj);
      alpha(1 - seg(t, leapAt + stepMs, 345), () => dust(melX, 768, t, 8));
      actor(
        "charge",
        false,
        mel,
        767 - (316 - 52) * scale - 136 * mj - stride(t, leapAt + stepMs),
        scale,
        0.04,
      );
      actor(
        "charge",
        true,
        tipX,
        793 - (316 - 18) * scale - 141 * j - stride(t, leapAt),
        scale,
        0.04,
      );
      shout(t - 200);
    },
  };
  // この座標を中心に、にわとりから煙、煙から揚げ鍋へつなぐ。
  const stoveX = 1000,
    stoveY = 519;
  function steamPuff(x, y, r, a) {
    group(x, y, a, r / 100, () => {
      path(
        "M-90 12 C-125 -24 -99 -65 -63 -60 C-53 -109 5 -117 29 -77 C59 -105 106 -68 86 -35 C139 -18 113 57 71 55 C62 100 6 106 -15 82 C-49 112 -108 75 -90 12Z",
        "#fffdf4",
        "#b69274",
        4,
      );
      line("M-82 32Q-79 69 -50 65 M24 68Q48 65 50 38", "#ebd6bb", 6);
    });
  }
  function cloud(t, z, clear = 0) {
    if (z <= 0 || clear >= 1) return;
    const arm = 1 + clear * 1.2;
    alpha(1 - clear, () =>
      group(stoveX, stoveY, 0, z, () => {
        for (let i = 0; i < 12; i++) {
          const a = (i * pi) / 6 + 0.026 * sin(t * 0.004 + i),
            rx = 297 + hs(i) * 34,
            ry = 204 + hs(16 + i) * 24;
          steamPuff(
            cos(a) * rx * arm,
            sin(a) * ry * arm - 95 * clear,
            (112 + hs(13 + i) * 38 + 9 * sin(t * 0.009 + i)) *
              (1 - clear * 0.5),
            0.23 * i + 0.11 * sin(t * 0.004),
          );
        }
        if (clear < 0.6)
          alpha(1 - clear / 0.6, () => {
            oval(0, 0, 351, 250, "#fffdf4", null);
            for (let j = 0; j < 3; j++)
              group(
                -233 + 193 * j,
                30 + sin(t * 0.004 + 2 * j) * 68,
                j * 1.64,
                0.92,
                () => {
                  line(
                    "M-56 18Q-60 -25 -20 -20 C-9 -91 84 -65 72 0",
                    "#edddc6",
                    10,
                  );
                },
              );
          });
      }),
    );
  }
  const touchAt = 231,
    puffAt = 626;
  S.catchHen = {
    tr: "soft",
    bgm: [
      null,
      {
        at: puffAt - 130,
        fade: 0.13,
      },
    ],
    done: 1480,
    enter(a) {
      a(touchAt, "hit", 0.76);
      a(puffAt, "pon", 0.94);
    },
    draw(t) {
      meadow(t, 4);
      const slide = 250 * (1 - eio(seg(t, 44, touchAt - 44))),
        pot = back(seg(t, puffAt, 394));
      const j = hop(t, touchAt, 462, 1);
      shadow(stoveX, 810, 320);
      if (t < puffAt + 247)
        chicken(stoveX + 36 - j * 34, 816 - j * 31, 0.97, t, t >= touchAt, 0);
      const withdraw = 212 * eo(seg(t, puffAt, 625));
      toolAt(
        799 - slide - withdraw,
        606 - 10 * j + 4 * sin(t * 0.011),
        -0.152,
        true,
        0.7,
      );
      toolAt(
        877 - slide - withdraw,
        692 - 32 * j + 5 * sin(t * 0.009),
        -0.112,
        false,
        0.724,
      );
      if (t >= touchAt && t < puffAt + 80) {
        spark(777, 617, 82, t, 4);
        spark(850, 696, 44, t, 3);
        action(664, 464, -0.48, 0.95);
      }
      label("むぎゅっ", t, touchAt, 360, 316, 98, sky, false, puffAt - 140);
      cloud(t, 0.926 * pot);
      if (t > 796) {
        const v = eo(seg(t, 796, 678));
        for (const side of [-1, 1]) {
          const x = stoveX + side * (286 + 136 * v),
            y = 431 - 157 * v + 24 * sin(t * 0.006 + side * 1.5);
          group(x, y, side * (0.55 + 0.23 * sin(t * 0.009)), 0.99 * v, () => {
            path(
              "M0 57 Q-61 4 -21 -41 Q-12 -61 7 -68 Q39 -49 35 -15 L19 -5 L34 -7 Q34 22 0 57Z",
              "#fffef6",
              "#967961",
              5,
            );
            line("M-7 72Q8 18 6 -25", "#967961", 4);
          });
        }
      }
      label("ぽんっ", t, puffAt + 55, 368, 320, 119, rose, false, 1270);
      shout(t + 1600);
      nextMark(t);
    },
  };

  // 衣の色と大きさを二人の手元の原画に合わせる。白い骨の方を外に向ける。
  function drumstick(x, y, r, z, side) {
    group(x, y, r, z, () => {
      c.scale(side, 1);
      path(
        "M-4 53L84 128C68 149 93 175 112 154C142 165 158 129 130 117Q118 112 107 117L46 26Z",
        "#fff8e7",
        ink,
        8,
      );
      line("M70 91L105 126Q132 129 115 143", "#e6d0b3", 10);
      path(
        "M-12 -119 Q32 -129 54 -98 Q81 -95 84 -63 Q112 -43 94 -8 Q116 14 90 37 Q102 66 77 75 Q65 95 42 " +
          "88 Q16 102 -6 89 Q-33 105 -51 81 Q-84 81 -89 49 Q-118 44 -108 8 Q-129 -14 -111 -40 Q-114 -71 -" +
          "93 -78 Q-85 -109 -55 -103 Q-40 -128 -12 -119Z",
        "#d97c29",
        ink,
        8,
      );
      path(
        "M-65 -77 Q-73 -105 -36 -95 Q-14 -124 12 -96 Q48 -105 51 -73 Q82 -70 74 -42 Q102 -16 78 7 Q91 4" +
          "5 57 39 Q57 75 14 62 Q-16 87 -38 53 Q-88 67 -76 37 Q-110 17 -89 -8 Q-114 -36 -90 -57 Q-91 -78 " +
          "-65 -77Z",
        "#efa345",
        null,
      );
      for (let j = 0; j < 18; j++) {
        const d = hs(j * 7 + 2) * 2 * pi,
          v = 83 * Math.sqrt(hs(j + 37));
        const u = v * cos(d) - 8,
          h = v * sin(d) - 15;
        oval(
          u,
          h,
          3 + 8 * hs(j * 15),
          3 + 5 * hs(j * 5),
          j % 3 === 0 ? "#b55d24" : j % 3 === 1 ? "#fbc363" : "#ffdc8e",
          null,
          1,
          d,
        );
      }
      line("M-74 -49Q-73 -72 -46 -69 M-35 -81Q-21 -99 -7 -85", "#fff2c4", 9);
    });
  }
  const fryHits = [572, 774];
  function fryer(t) {
    shadow(stoveX, 817, 354);
    group(stoveX, stoveY + 13, 0, 1, () => {
      box(-291, 231, 582, 60, {
        r: 20,
        ew: 9,
        edge: ink,
        fill: "#7ca6ae",
      });
      line("M-256 255H-164M-122 255H-78M78 255H216", "#d3e8df", 7);
      oval(0, 261, 30, 22, "#eceadc", ink, 6);
      line("M-6 269l15 -17", ink, 7);
      for (const side of [-1, 1])
        group(side * 251, 200, 0, 1, () => {
          box(-23, -67, 46, 107, {
            r: 10,
            ew: 8,
            edge: ink,
            fill: "#8c8180",
          });
        });
      // 火とホーロー鍋
      for (let i = 0; i < 7; i++)
        group(
          -212 + i * 71,
          182 + 9 * cos(i * 1.5),
          0.14 * sin(t * 0.012 + i),
          0.83 + 0.18 * sin(t * 0.017 + i * 3),
          () => {
            path(
              "M-32 -38 C-14 -10 -58 17 -27 45 Q-47 21 -6 -33 Q55 14 29 48 Q44 36 49 9 Q64 60 7 68 Q-58 66 -32 -38Z",
              "#ff9761",
              "#bc5a33",
              5,
            );
            oval(0, 18, 16, 31, "#ffe270", null);
          },
        );
      for (const side of [-1, 1])
        group(side * 314, 16, 0, 1, () => {
          c.scale(side, 1);
          line("M0 9Q141 -54 151 -20T3 56", ink, 34);
          line("M0 9Q141 -54 151 -20T3 56", "#ed6650", 19);
        });
      path(
        "M-355 -13 Q-335 202 -183 201 Q0 232 172 201 Q335 205 355 -13Z",
        "#e5664b",
        ink,
        10,
      );
      path(
        "M-319 68 Q-271 167 -168 163 Q91 209 296 100 Q262 189 163 190 Q-217 257 -295 133Z",
        "#c54d38",
        null,
      );
      oval(0, -14, 361, 84, "#ffecd2", ink, 10);
      oval(0, -11, 338, 66, "#efa637", "#9a4e26", 6);
      oval(0, -12, 311, 53, "#ffc953", null);
      line("M-272 76 Q-258 112 -221 126 M-193 137 L-177 141", "#ffcc9c", 13);
      for (let j = 0; j < 2; j++) {
        const side = j ? 1 : -1,
          popUp = eo(seg(t, fryHits[j], 474)),
          p = hop(t, fryHits[j], 697, 1);
        drumstick(
          side * (111 + 50 * popUp),
          -52 - 89 * popUp - 48 * p + 6 * sin(t * 0.019 + j * 3),
          side * (-1.83 * (1 - popUp) + 0.235 * p),
          0.85 + 0.3 * popUp,
          side,
        );
      }
      for (let i = 0; i < 48; i++) {
        const h = (hs(i + 1) + t / (315 + hs(i) * 300)) % 1;
        const x = hs(i + 61) * 592 - 296,
          base = 34 * Math.cos(x / 212);
        const y = base - (i % 5 ? 38 : 140) * h;
        alpha(Math.min(1, (1 - h) * 3), () =>
          oval(
            x,
            y,
            8 + 14 * h,
            6 + 12 * h,
            i % 2 ? "#ffe8a0" : "#fff7dd",
            "#de8a2a",
            3,
          ),
        );
      }
      path(
        "M-342 7 Q-305 58 0 59 Q305 58 342 7 Q314 68 0 77 Q-315 69 -342 7Z",
        "#fff6d8",
        "#6d4231",
        5,
      );
      for (let j = 0; j < 6; j++) {
        const h = (hs(j + 30) + t / 786) % 1,
          side = j % 2 ? 1 : -1;
        alpha(0.82 * (1 - h), () =>
          steamPuff(
            side * (227 + 97 * h + 24 * sin(j + h * 4)),
            -78 - h * 191,
            24 + 36 * h,
            h * 1.2,
          ),
        );
      }
    });
  }
  S.fry = {
    tr: "soft",
    bgm: [
      "bright",
      {
        at: 0,
        fade: 0.05,
      },
    ],
    len: 1570,
    enter(a) {
      a(0, "sizzle", 0.92);
      for (const ms of fryHits) a(ms, "pop", 0.92);
    },
    draw(t) {
      meadow(t, 4);
      fryer(t);
      cloud(t, 0.926, eo(seg(t, 65, 620)));
      if (t >= fryHits[0]) spark(573, 331, 63, t, 1);
      if (t >= fryHits[1]) {
        spark(1390, 377, 62, t, 3);
        spark(1348, 262, 48, t, 6);
      }
      label("ジュワーッ", t, 195, 305, 380, 96, rose, true);
      label("なったー！", t, 220, 800, 37, 118, rose, true, 1350);
    },
  };
  function crumbs(t, x, y, side) {
    if (t < 0 || t > 550) return;
    for (let i = 0; i < 8; i++) {
      const h = seg(t, 0, 550);
      alpha(1 - h, () =>
        oval(
          x + side * (20 + hs(i + 14) * 107) * h,
          y - h * (121 + hs(13 * i) * 113) + 282 * h * h,
          5 + hs(i * 3) * 6,
          6,
          "#e99943",
          "#984921",
          2,
          h * 3 + i,
        ),
      );
    }
  }
  // 原画は二人とも食べた後。衣と頬の小さなかけらだけ、各自の一口まで隠しておく。
  // 座標は食事の原画（1730×974）に合わせ、寄りとともに動かす。
  function crust(t, right) {
    alpha(1 - eio(seg(t, -16, 56)), () => {
      if (right) {
        oval(1222, 681, 15, 15, "#fffdf8", null);
        oval(1199, 701, 8, 8, "#fffdf8", null);
        oval(1247, 717, 10, 10, "#fffdf8", null);
        const edge =
          "M1080 652Q1100 641 1119 653Q1143 641 1156 666Q1180 676 1180 707Q1193 708 1207 723";
        path(edge + "L1212 759L1147 770L1094 726Z", "#eea344", null);
        line(edge, "#573126", 5);
        oval(1144, 685, 17, 10, "#ffd47c", null, 0, 0.65);
      } else {
        oval(557, 683, 14, 15, "#fffdf8", null);
        oval(584, 696, 8, 8, "#fffdf8", null);
        oval(528, 727, 10, 10, "#fffdf8", null);
        const edge =
          "M563 731Q567 712 585 705Q580 679 605 672Q623 644 655 650Q667 644 679 647";
        path(edge + "L704 711L661 749L588 754Z", "#eea344", null);
        line(edge, "#573126", 5);
        oval(618, 689, 14, 9, "#ffd47c", null, 0, -0.72);
      }
    });
  }
  const melBite = 298,
    nagiBite = 868,
    nagiSays = 1410,
    melSays = 2170;
  more({
    ...kit,
    crumbs,
    crust,
    melBite,
    nagiBite,
    nagiSays,
    melSays,
  });
}
