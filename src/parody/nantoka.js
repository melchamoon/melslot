import more from "./nantoka-1.js";
export default function install(kit) {
  const { nextTag, S, c, seg, eo, eio, hs, pic, crop, title, box } = kit;
  // 47 草むしりと巨大にわとり。全5ゲーム、2本のさすまたで突撃。
  const ink = "#503b32",
    rose = "#e55b4d",
    sky = "#3576ae",
    pi = Math.PI;
  const { sin, cos, abs } = Math;
  function group(x, y, r, z, fn) {
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.scale(z, z);
    fn();
    c.restore();
  }
  function paint(fill, stroke = ink, w = 6) {
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = w;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.stroke();
    }
  }
  function oval(x, y, w, h, col, edge = ink, lw = 6, a = 0) {
    c.beginPath();
    c.ellipse(x, y, w, h, a, 0, 2 * pi);
    paint(col, edge, lw);
  }
  function path(d, f, s = ink, w = 6) {
    const p = new Path2D(d);
    if (f) {
      c.fillStyle = f;
      c.fill(p);
    }
    if (s) {
      c.strokeStyle = s;
      c.lineWidth = w;
      c.lineJoin = c.lineCap = "round";
      c.stroke(p);
    }
  }
  const line = (d, s = ink, w = 6) => path(d, null, s, w);
  function label(
    str,
    t,
    ms,
    x = 800,
    y = 36,
    size = 116,
    color = ink,
    accent = false,
    out = Infinity,
  ) {
    if (!str || t < ms || t > out + 180) return;
    const n = Math.min(size, Math.floor(1450 / (str.length * 1.03)));
    title(str, x, y + 1.3 * sin(0.008 * t), n, {
      font: "round",
      fill: color,
      edges: accent
        ? [
            [ink, 0.32],
            ["white", 0.22],
          ]
        : [["white", 0.28]],
      mid: 1,
      gap: accent ? 0.146 : 0.124,
      t: t - ms,
      step: accent ? 29 : 35,
      from: 1.14,
      d: 140,
      a: 1 - seg(t, out, 180),
    });
  }
  function spark(x, y, r, t, i) {
    const a = (0.72 + 0.25 * sin(t * 0.005 + i)) * r;
    group(x, y, 0.12 * sin(t * 0.002 + i), a / 40, () =>
      path(
        "M 0 -48 Q 5 -6 36 0 Q 4 6 0 48 Q -6 5 -36 0 Q -5 -5 0 -48Z",
        "#ffe68b",
        ink,
        4,
      ),
    );
  }
  function action(x, y, r = 0, z = 1) {
    group(x, y, r, z, () => {
      line(
        "M -39 -16 L -60 -68 M 0 -20 L -2 -89 M 37 -16 L 60 -67",
        "#fff",
        22,
      );
      line(
        "M -39 -16 L -60 -68 M 0 -20 L -2 -89 M 37 -16 L 60 -67",
        "#e59331",
        12,
      );
    });
  }
  function flower(x, y, r, a = 0, col = "#fffdf6") {
    group(x, y, a, r / 50, () => {
      for (let i = 0; i < 7; i++) {
        const q = (pi * 2 * i) / 7;
        oval(28 * cos(q), 28 * sin(q), 23, 18, col, "#774c3c", 4, q);
      }
      oval(0, 0, 32, 32, col, null);
      oval(0, 0, 17, 17, "#ffd358", "#854c33", 4);
      oval(-5, -6, 6, 4, "#ffefab", null);
    });
  }
  function meadow(t, g) {
    pic("field", 1.015 + 0.011 * g, 0.5, 0.5);
    for (let i = 0; i < 17; i++) {
      const x = hs(i + 25) * 1610,
        y = 535 + hs(i + 35) * 300,
        k = 10 + hs(i + 44) * 16;
      if (x > 280 && x < 1320 && y > 670) continue;
      const a = 0.12 * sin(i + t * 0.002);
      line(
        "M" + x + " " + y + "q " + 13 * a + " -22 " + 50 * a + " " + -k * 1.9,
        "#8fb465",
        3,
      );
      flower(x + 50 * a, y - k * 1.9, k, a, i % 3 ? "#fffff6" : "#ffcabf");
    }
    for (let i = 0; i < 9; i++) {
      const x =
        ((i * 2071 + 1980 - ((t * (0.026 + 0.008 * hs(i))) % 1800)) % 1800) -
        80;
      const y = 220 + hs(i + 3) * 350 + 28 * sin(0.002 * t + i);
      oval(
        x,
        y,
        13,
        5,
        i % 3 ? "#d8e8aa" : "#ffd0c5",
        "#9da963",
        1.5,
        i + 0.001 * t,
      );
    }
  }
  // 位置は元の透過原画の有効範囲に合わせ、左右を反転しない。
  const shadow = (x, y, w) => oval(x, y, w, w * 0.104, "#6b62382e", null);
  const hop = (t, a, d = 500, h = 88) => {
    const q = seg(t, a, d);
    return 4 * q * (1 - q) * h;
  };
  const dark = "#452e29";
  const alpha = (a, fn) => {
    if (a <= 0) return;
    c.save();
    c.globalAlpha *= Math.min(1, a);
    fn();
    c.restore();
  };
  function tuft(x, y, z, r = 0) {
    group(x, y, r, z, () => {
      path(
        "M-13 3 Q-32 -45 -94 -56 Q-47 -74 -22 -38 Q-28 -89 -57 -126 Q-6 -117 3 -54 Q30 -135 77 -136 Q29 -63 26 -42 Q48 -73 96 -74 Q45 -43 14 2 Z",
        "#91ce65",
        "#42633a",
        5,
      );
      line("M4 -4Q11 -23 31 -53M-3 -6L-29 -52", "#62984c", 4);
    });
  }
  function dust(x, y, t, n = 9, col = "#fffcf1") {
    for (let j = 0; j < n; j++) {
      const a = (t / 520 + hs(j + 13)) % 1;
      alpha(1 - a, () =>
        oval(
          x - a * (70 + hs(j + 21) * 210),
          y - a * (40 + hs(j + 123) * 88),
          8 + a * 30,
          8 + a * 25,
          col,
          "#ba8c6590",
          3,
        ),
      );
    }
  }
  function specks(x, y, t, scale = 1) {
    if (t <= 0 || t > 720) return;
    const p = t / 720;
    for (let j = 0; j < 11; j++) {
      const v = hs(j + 81);
      alpha(1 - p, () =>
        oval(
          x + (v - 0.5) * p * 635 * scale,
          y - (210 + 190 * hs(j + 3)) * p * scale + p * p * 420 * scale,
          7 + 9 * v,
          4 + 3 * v,
          j % 3 ? "#a4794c" : "#73a745",
          "#796048",
          2,
          5 * p + j,
        ),
      );
    }
  }
  function sweat(x, y, t, r = 1) {
    group(x, y + 4 * sin(t * 0.009), -0.34, r, () => {
      path(
        "M0 -40 Q9 -26 21 1 C37 38 -26 44 -24 9 Q-23 -6 0 -40Z",
        "#93d9f5",
        "#477389",
        4,
      );
      oval(-12, 10, 4, 9, "#fff", null);
    });
  }
  function chicken(x, y, z, t, worried = false, open = 0, gait = null) {
    group(x, y, 0, z, () => {
      const run = gait?.run ?? 0,
        phase = gait?.phase ?? 0,
        step = -cos(phase + 0.75) * run,
        wave = 0.24 * sin(0.015 * t) + 0.38 * run * cos(phase);
      for (const n of [-1, 1]) {
        const lift = 49 * Math.max(0, -n * cos(phase)) * run;
        group(70 * n, -90, 0, 1, () => {
          const dx = 81 * n * step;
          const v =
            "M0 0 L" +
            dx +
            " " +
            (76 - lift) +
            "l-50 11 M" +
            (dx + 2) +
            " " +
            (77 - lift) +
            "l26 15";
          line(v, ink, 25);
          line(v, "#ffb141", 12);
        });
      }
      group(0, -14 * abs(step), -0.075 * run, 1, () => {
        group(172, -301, 0.15 + 0.1 * step, 1, () => {
          path(
            "M-20 -11 C-7 -87 25 -162 98 -173 Q151 -180 115 -125 Q187 -157 174 -103 Q231 -89 157 -39 Q72 38 22 80Z",
            "#fff7e4",
            ink,
            9,
          );
          line("M42 -56Q57 -81 110 -125M68 -32L139 -89", "#cdada0", 6);
        });
        path(
          "M-166 -455 C-269 -486 -254 -561 -201 -540 C-226 -630 -136 -638 -137 -568 C-94 -644 -31 -588 -75 -538 C-2 -554 -16 -476 -79 -465Z",
          "#f16c59",
          ink,
          10,
        );
        path(
          "M-264 -310 C-264 -464 -237 -511 -146 -516 C-20 -527 7 -394 66 -385 C156 -380 182 -411 225 -377" +
            " C310 -297 252 -117 105 -76 C-61 -29 -249 -99 -267 -211 Q-274 -271 -264 -310Z",
          "#fffdf4",
          ink,
          10,
        );
        path(
          "M-235 -169 Q-142 -96 -23 -108 Q167 -103 239 -237 C206 -35 -134 -28 -235 -169Z",
          "#fae8cf",
          null,
        );
        group(55, -284, wave - 0.23, 1, () => {
          path(
            "M-89 -4 C-75 -97 24 -48 87 -68 Q163 -95 126 -36 Q178 -40 132 7 Q156 41 98 56 Q-60 100 -89 -4Z",
            "#fff5e2",
            ink,
            9,
          );
          line("M8 -6 Q45 -4 60 -15 M-3 19 Q21 28 46 15", "#bd9987", 5);
        });
        path("M-253 -317 C-327 -214 -190 -205 -218 -312Z", "#f47561", ink, 8);
        group(-262, -354, 0.1 * sin(0.014 * t), 1, () => {
          if (open > 0)
            path(
              "M0 0 L-69 1 L" +
                (-72 + 35 * open) +
                " " +
                (12 + 53 * open) +
                " L10 16Z",
              "#dc6757",
              ink,
              6,
            );
          group(0, 0, -0.82 * open, 1, () =>
            path("M0 0 L-78 9 Q-26 62 16 18Z", "#ec9039", ink, 8),
          );
          path(
            "M-6 -32 Q-53 -33 -91 4 Q-44 20 17 2 Q9 -23 -6 -32Z",
            "#ffd256",
            ink,
            8,
          );
        });
        if (worried) {
          line("M-193 -428l-25 21l29 12", ink, 10);
          sweat(-58, -434, t, 1.1);
        } else {
          oval(-192, -405, 14, 19, dark, null);
          oval(-196, -411, 5, 6, "#fff", null);
          line("M-224 -448 Q-188 -421 -159 -443", ink, 9);
        }
        oval(-132, -356, 37, 18, "#ffb5a3", null);
        line("M-153 -363l-5 12M-130 -363l-6 12M-108 -363l-5 12", "#d9806c", 5);
      });
    });
  }
  function toolAt(x, y, a, red, z = 1) {
    group(x, y, a, z, () => {
      const handle = "M-2600 0H-46";
      line(handle, dark, 40);
      line(handle, red ? "#e86555" : "#4e96c7", 26);
      line("M-2600 -6H-56", "#fffcf595", 7);
      const u = "M97 -125 C-113 -128 -111 119 97 124";
      group(0, 0, 0, 1, () => {
        line(u, dark, 43);
        line(u, "#cedbdb", 27);
        line("M95 -131 C-117 -132 -116 113 94 119", "#fff", 7);
      });
      box(-126, -25, 62, 48, {
        r: 7,
        ew: 8,
        edge: dark,
        fill: "#c9d7d6",
      });
    });
  }

  // それぞれの手と根の位置をそろえ、ナギの少しあとにメルの草が抜ける。
  const pulls = [
    {
      x: 504,
      y: 783,
      when: 610,
    },
    {
      x: 1082,
      y: 783,
      when: 1370,
    },
  ];
  function weed(t, i) {
    const { x, y, when } = pulls[i],
      dt = t - when;
    const p = eio(seg(dt, -65, 112)),
      h = hop(dt, 0, 440, 60);
    shadow(x, y, 162);
    const w = i ? 557 : 471,
      rect = i ? [0.481, 0, 0.519, 1] : [0, 0, 0.444, 1];
    if (p < 1) {
      const lean = 4 * sin(t * 0.021 + i) * seg(t, 120, 238);
      crop("crouch", rect, x - w / 2 + lean, y - 546, w, 546, {
        a: 1 - p,
      });
    }
    if (p > 0) {
      crop("pluck", rect, x - w / 2, y - 573 - h, w, 573, {
        a: p,
      });
      specks(x, y - 71, dt, 0.78);
    }
    label(
      i ? "すぽんっ" : "すぽん",
      t,
      when,
      i ? 1365 : 219,
      149,
      i ? 73 : 75,
      i ? rose : sky,
      false,
      when + 914,
    );
  }
  S.weeds = {
    tr: "fade",
    bgm: [
      "theme",
      {
        at: 0,
        fade: 0.06,
      },
    ],
    done: 2470,
    enter(a) {
      a(pulls[0].when - 130, "pull", 0.96);
      a(pulls[1].when - 130, "pull2", 0.94);
    },
    draw(t) {
      meadow(t, 0);
      tuft(165, 799, 0.66, 0.12 * sin(t * 0.003));
      tuft(1456, 752, 0.57, -0.15 + 0.1 * sin(t * 0.003));
      tuft(771, 841, 0.65, 0.09 * sin(t * 0.004));
      weed(t, 0);
      weed(t, 1);
      label("あと、ちょっと！", t, 67, 800, 41, 107);
      nextTag(t, {
        size: 52,
      });
    },
  };
  // 左右二歩で一つの効果音。接地するたびに、その地点に土ぼこりを残す。
  const firstStep = 130,
    strideMs = 200,
    pairs = 5;
  const arrival = firstStep + (pairs * 2 - 1) * strideMs;
  function approach(t) {
    const u = seg(t, 0, arrival);
    // 歩幅が手前ほど大きく見えるように、地面の奥行きと体の大きさを一緒に変える。
    const p = u * (0.44 + 0.56 * u);
    return {
      x: 1435 - 324 * p,
      y: 560 + 242 * p,
      z: 0.185 + 0.806 * p,
    };
  }
  function trail(t) {
    for (let i = 0; i < 2 * pairs; i++) {
      const localat = firstStep + i * strideMs,
        age = (t - localat) / 435;
      if (age < 0 || age >= 1) continue;
      const { x, y, z } = approach(localat);
      alpha(1 - age * age, () =>
        group(x + (i % 2 ? 116 : 65) * z, y - 11 * z, 0, z, () => {
          for (let j = 0; j < 4; j++) {
            const k = 4 * i + j,
              r = 11 + age * (18 + hs(k + 5) * 29);
            oval(
              (95 + 205 * hs(k)) * age,
              -age * (31 + hs(k + 8) * 96),
              r,
              r * 0.83,
              "#fffaf0",
              "#caa177b0",
              3,
            );
          }
        }),
      );
    }
  }
  const cluckAt = 935;
  // 飛び上がるときに手から離れた草の根を、二人の間とメルの右へ飛ばす。
  function scatterGrass(dt, x, y, i) {
    const v = seg(dt, 30, 586);
    if (v <= 0 || v >= 1) return;
    const px = x + 176 * eo(v),
      py = y - 98 - 980 * v + 1068 * v * v;
    alpha(1 - seg(v, 0.75, 0.25), () => tuft(px, py, 0.359, v * (i ? 5 : -5)));
  }
  function lookUp(t, i) {
    const dt = t - (cluckAt + 105 + (1 - i) * 118);
    const react = eio(seg(dt, -32, 122));
    const start = 239 + 350 * i,
      x = start - 53 * eio(seg(dt, 0, 480)),
      y = 784;
    const w = i ? 397 : 318,
      h = 396;
    shadow(x, y, w * 0.34);
    scatterGrass(dt, start, y, i);
    group(x, y - hop(dt, 0, 480, 98), -0.065 * hop(dt, 0, 480, 1), 1, () => {
      if (react < 1) {
        const pluckW = i ? 385 : 326;
        crop(
          "pluck",
          i ? [0.481, 0, 0.519, 1] : [0, 0, 0.444, 1],
          -pluckW / 2,
          -h,
          pluckW,
          h,
          {
            a: 1 - react,
          },
        );
      }
      if (react > 0)
        crop(
          "startled",
          i ? [0.468, 0, 0.532, 1] : [0, 0, 0.427, 1],
          -w / 2,
          -h,
          w,
          h,
          {
            a: react,
          },
        );
    });
  }
  // 「…」で一拍おいて、最後の着地音に合わせて後半を赤くする。
  function question(t) {
    const style = {
      font: "round",
      edges: [["white", 0.26]],
      gap: 0.136,
      from: 1.13,
      d: 122,
      t,
    };
    const startX = 136;
    const w = title("食べられちゃう…", startX, 45, 96, {
      ...style,
      at: 1520,
      step: 32,
      fill: ink,
    });
    title("ってコト…！？", startX + w + 26, 33, 109, {
      ...style,
      at: arrival,
      step: 31,
      fill: "#ac362d",
    });
  }
  more({
    ...kit,
    ink,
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
  });
}
