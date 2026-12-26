import more from "./downhill-1.js";
export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    PT,
    clamp,
    lerp,
    seg,
    eo,
    ei,
    eio,
    hs,
    font,
    grad,
    glow,
    lit,
    focus,
    speed,
    pic,
    at,
    push,
    jolt,
    crop,
    bake,
    put,
    sub,
    balloon,
    title,
    nextTag,
  } = kit;
  // 頭文字メル。絵の中の位置は demo.json の points に置く。どの絵も t だけから決まる
  const NAVY = "#101d45",
    SNOW = ["#ffffff", "#eaf4ff", "#a9ccff"];
  // 走る車の細かい揺れ。止まらずに続く
  const rumble = (t, a = 3) => [
    Math.sin(t * 0.047) * a + Math.sin(t * 0.113 + 1) * a * 0.5,
    Math.cos(t * 0.061) * a + Math.sin(t * 0.139) * a * 0.6,
  ];
  const sum = (...v) => v.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
  // 前照灯。絵の中の位置に、ぼんやりした光を重ねて脈打たせる
  const lamps = (k, s, fx, fy, dx, dy, t, list, r = 230, a = 0.5) =>
    lit(() =>
      list.forEach(([u, v, z = 1], i) => {
        const [x, y, m] = at(k, s, fx, fy, u, v),
          p = 1 + 0.08 * Math.sin(t * 0.011 + i * 2);
        glow(x + dx, y + dy, r * z * m * p, "255,240,200", a);
        glow(x + dx, y + dy, r * z * m * 0.45 * p, "255,255,255", a * 0.8);
      }),
    );
  // タイヤの煙。x, y から dir の向きへふくらみながら流れる
  const smoke = (t, x, y, dir = 1, n = 16, z = 1, a = 0.5) => {
    for (let i = 0; i < n; i++) {
      const L = 700 + hs(i + 3) * 700,
        p = (t / L + hs(i)) % 1,
        q = eo(p);
      glow(
        x + dir * (q * 620 * (0.4 + hs(i + 9))) * z,
        y + (hs(i + 5) - 0.5) * 150 * z - q * 170 * z * hs(i + 7),
        (70 + hs(i + 2) * 110) * (0.5 + q * 1.2) * z,
        "240,247,255",
        Math.sin(Math.min(1, p * 1.15) * Math.PI) * a,
      );
    }
    c.globalAlpha = 1;
  };
  // 火の粉とかけら
  const chips = (t, x, y, n = 34, dir = 1, z = 1) => {
    for (let i = 0; i < n; i++) {
      const L = 520 + hs(i) * 620,
        p = (t / L + hs(i + 40)) % 1,
        v = 0.4 + hs(i + 2) * 0.9,
        X = x + dir * p * 760 * v * z + (hs(i + 5) - 0.5) * 80,
        Y = y - (p * 620 * v - p * p * 760) * z * (0.5 + hs(i + 8) * 0.7);
      if (i % 3) {
        lit(() =>
          glow(
            X,
            Y,
            (9 + hs(i + 6) * 15) * z,
            i % 2 ? "255,190,90" : "255,130,50",
            (1 - p) * 0.95,
          ),
        );
      } else {
        c.save();
        c.globalAlpha = 1 - p * p;
        c.translate(X, Y);
        c.rotate(t * 0.01 * (hs(i) - 0.5) * 4 + i);
        c.fillStyle = i % 2 ? "#c9d2da" : "#8f9ba8";
        const q = (8 + hs(i + 1) * 17) * z;
        c.beginPath();
        c.moveTo(-q, -q * 0.4);
        c.lineTo(q * 0.3, -q * 0.8);
        c.lineTo(q, q * 0.3);
        c.lineTo(-q * 0.3, q * 0.7);
        c.fill();
        c.restore();
      }
    }
    c.globalAlpha = 1;
  };
  const steam = (
    t,
    x,
    y,
    w = 260,
    h = 420,
    n = 14,
    a = 0.2,
    col = "255,255,255",
  ) => {
    for (let i = 0; i < n; i++) {
      const L = 2600 + hs(i) * 1900,
        p = (t / L + hs(i + 21)) % 1;
      glow(
        x +
          (hs(i + 4) - 0.5) * w * (1 - p * 0.3) +
          Math.sin(t * 0.0012 + i * 1.7 + p * 3) * 36 * p,
        y - p * h,
        (50 + hs(i + 6) * 60) * (0.6 + p * 1.1),
        col,
        Math.sin(p * Math.PI) * a,
      );
    }
    c.globalAlpha = 1;
  };
  // 太い効果音の文字
  const noise = (s, x, y, size, t, o = {}) =>
    title(s, x, y, size, {
      t,
      step: o.step ?? 38,
      d: 120,
      from: 2.1,
      fill: o.fill || SNOW,
      edges: o.edges || [
        [NAVY, 0.36],
        ["#ffffff", 0.0],
      ],
      skew: o.skew ?? 0.22,
      r: o.r ?? -0.1,
      gap: o.gap ?? 0.02,
      mid: o.mid,
      a: o.a ?? 1,
      at: o.at || 0,
    });

  // 台詞の字幕。明朝にない字（滴・汁・豆腐）があるので、全部を同じ書体でそろえる
  const say = (s, t, o) =>
    sub(s, t, {
      font: "round",
      edge: "rgba(13,22,56,.95)",
      ...o,
    });

  // 揺れても絵の端が見えないように、ずらす量を絵の余りの中に収める
  const hold = (k, s, fx, fy, [dx, dy]) => {
    const [x0, y0] = at(k, s, fx, fy, 0, 0),
      [x1, y1] = at(k, s, fx, fy, 1, 1),
      q = (d, a, b, L) =>
        b - a < L + 6
          ? (L - a - b) / 2
          : Math.min(-a - 3, Math.max(L - b + 3, d));
    return [q(dx, x0, x1, W), q(dy, y0, y1, H)];
  };

  /* ---- 1G\u3000メルの車 → 頭文字M ---- */
  // 扉の文字。大きく焼いておき、絵の扉の平らな所に合わせて置く
  const sign = () =>
    bake("sign", 1000, 250, (x) => {
      x.fillStyle = "#14161c";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.font = font("serif", 122, 900);
      Array.from("メル原みそしる店").forEach((s, i) =>
        x.fillText(s, 64 + i * 124.5, 68),
      );
      x.font = font("serif", 80, 900);
      Array.from("（自家用）").forEach((s, i) =>
        x.fillText(s, 560 + i * 92, 194),
      );
    });
  // 原画と同じ座標系で細部を重ね、車体の移動・振動・拡大に追従させる。
  const onCar = (k, s, fx, fy, dx, dy, paint) => {
    const [x, y, m] = at(k, s, fx, fy, 0, 0);
    c.save();
    c.translate(x + dx, y + dy);
    c.scale((m * W) / 1344, (m * H) / 756);
    paint();
    c.restore();
  };
  // 右扉に見える屋号は1Gと同じ版。斜めに見える扉の上辺に沿わせる。
  const sideSign = ([x, y, w, slope, h]) => {
    c.save();
    c.transform(1, slope / w, 0.03, 1, x, y);
    c.globalAlpha = 0.84;
    put(sign(), 0, 0, w, h);
    c.restore();
  };
  // 並走の遠景でも、ナギ本人の右のこめかみに銀の交差ピンを2組見せる。
  const pins = new Path2D(
    "M814 309l5 6 M813 314l7 -3 M813 315l5 6 M812 320l7 -3",
  );
  const nagiPins = () => {
    c.strokeStyle = "#142034";
    c.lineWidth = 1.9;
    c.stroke(pins);
    c.strokeStyle = "#e2e8ef";
    c.lineWidth = 0.96;
    c.stroke(pins);
  };
  // 追走車の窓は車体だけの原画なので、並走中のナギを同じガラスの内側に置く。
  const driver = new Path2D(
    "M783 375Q785 358 808 347C796 307 815 286 834 287Q866 286 869 350L885 366Z",
  );
  const chase = () => {
    c.save();
    c.translate(997, 318);
    c.rotate(-0.065);
    c.scale(0.5, 0.5);
    c.translate(-834, -330);
    c.clip(driver);
    crop(
      "duel",
      [780 / 1344, 285 / 756, 110 / 1344, 92 / 756],
      780,
      285,
      110,
      92,
      {
        a: 0.84,
      },
    );
    nagiPins();
    c.restore();
  };
  // 題字は同じ仮想版面で組み、最後の M だけを独立して飛び込ませる。
  const markWidth = 1140,
    markHeight = 356,
    titleAt = 900,
    landAt = 1500;
  const mark = (isM) =>
    bake(isM ? "mel-initial" : "mel-kanji", markWidth, markHeight, (x) => {
      x.translate(168, 18);
      x.transform(1, 0, -0.46, 1, 0, 0);
      const letters = isM
        ? [
            // 左上の張り出しと、内側へ深く切り込む二つの谷。
            "M600 0H725L780 151L837 0H947V300H861V134L807 277H746L694 134V300H616V61H600Z",
          ]
        : [
            // 頭
            "M0 84H88V116H0Z M3 126H86V210H3Z M34 154V181H55V154Z",
            "M4 220H35L42 259L48 258L57 220H87L76 254L89 251V284L-7 303V269L13 265Z",
            "M96 83H204V113H166L160 125H199V261H100V125H124L130 113H96Z M135 151V164H165V151Z M135 186V199H165V186Z M135 221V234H165V221Z",
            "M116 260H150L119 301H74Z M151 260H185L202 301H166Z",
            // 文
            "M209 106H285V80H333V106H408V145H209Z",
            "M224 144H271Q284 185 311 212Q339 181 346 144H392Q381 198 344 237Q376 257 416 264V306Q354 296 3" +
              "10 265Q268 296 207 306V265Q246 257 277 237Q242 202 224 144Z",
            // 字
            "M419 103H488V80H531V103H602V167H565V139H456V167H419Z",
            "M462 151H558V181L531 207V213H605V249H531V280L514 300H451V266H488V249H414V213H488V197L511 181H462Z",
          ];
      const paths = letters.map((d) => new Path2D(d));
      x.lineJoin = "round";
      const paint = (color, width, dx, dy) => {
        x.save();
        x.translate(dx, dy);
        x.fillStyle = x.strokeStyle = color;
        x.lineWidth = width;
        for (const p of paths) {
          if (width) x.stroke(p);
          x.fill(p, "evenodd");
        }
        x.restore();
      };
      paint("#fffdf4", 19, 7, 4);
      paint("#121728", 6, 11, 7);
      paint("#171622", 3, 0, 0);
      paint(
        grad(x, 0, 304, ["#ffab00", "#ff7800", "#ff4112", "#ed0923"]),
        0,
        0,
        0,
      );
      x.globalCompositeOperation = "source-atop";
      x.fillStyle = "#fffef6";
      for (const [y, h] of [
        [253, 4],
        [274, 8],
        [288, 3],
      ])
        x.fillRect(-15, y, 978, h);
      if (isM) return;
      x.globalCompositeOperation = "source-over";
      x.save();
      x.translate(24, 65);
      x.scale(1.22, 1);
      x.font = font("title", 57);
      const right = x.measureText("イニシャル").width + 6;
      const brackets = new Path2D(`M-5 -51H-16V-1H-5 M${right} -51h11v50h-11`);
      x.strokeStyle = "#fffef8";
      x.lineWidth = 11;
      x.stroke(brackets);
      x.strokeText("イニシャル", 0, 0);
      x.fillStyle = grad(x, -52, 1, ["#1173be", "#003a8d"]);
      x.strokeStyle = x.fillStyle;
      x.lineWidth = 4;
      x.stroke(brackets);
      x.fillText("イニシャル", 0, 0);
      x.restore();
    });
  const revealMark = (t) => {
    if (t < titleAt) return;
    const sweep = eo(seg(t, titleAt, 340)),
      m = ei(seg(t, landAt - 225, 225));
    const [dx, dy] = jolt(t - landAt, 7, 190);
    c.save();
    c.translate(681 + dx, 30 + dy);
    c.scale(0.78, 0.78);
    c.globalAlpha = sweep;
    put(mark(false), 490 * (1 - sweep), 0);
    if (t > landAt - 225) {
      c.save();
      const z = 1 + 1.35 * (1 - m);
      c.globalAlpha = seg(t, landAt - 225, 135);
      c.translate(882 + 375 * (1 - m), 165 - 84 * (1 - m));
      c.scale(z, z);
      put(mark(true), -882, -165);
      c.restore();
    }
    if (t >= landAt) {
      const q = seg(t, landAt, 430);
      lit(() => glow(825, 205, 395, "255,224,174", 0.8 * (1 - q) ** 3));
    }
    c.restore();
  };

  // タイトルの待機中も、窓の奥のガードレールと手前の速度線は別々の速さで流す。
  // 原画上の窓を切り抜き、顔・腕・ミラーには背景の動きをかけない。
  const roadside = new Path2D(
    "M696 155L786 155L940 266V270H917Q906 270 904 295L880 320H646L652 292L660 276L663 257L675 249L666 232L693 217Z " +
      "M1000 135H1344V320H1244L1200 300Z M161 175H295L280 319H194L182 305L144 290L121 246Z",
  );
  const rush = (t, s, dx, dy) => {
    const [x, y] = at("door", s, ...PT.door.f, 0, 0);
    c.save();
    c.translate(x + dx, y + dy);
    c.scale((W * s) / 1344, (H * s) / 756);
    c.clip(roadside);
    speed(t, {
      n: 76,
      a: 0.37,
      y0: 202,
      y1: 264,
      v: 1.3,
      col: "128,172,192",
    });
    speed(t + 215, {
      n: 36,
      a: 0.34,
      y0: 262,
      y1: 315,
      v: 2.55,
    });
    // 横桟の継ぎ目とボルト。元絵のボルトを隠してから流す。
    c.fillStyle = grad(c, 265, 319, [
      "#eff2f3",
      "#b4c4d0",
      "#7b8c99",
      "#cbd4d8",
      "#909da7",
    ]);
    c.fillRect(0, 265, 1344, 54);
    c.fillStyle = "#788996";
    c.fillRect(0, 281, 1344, 2);
    c.fillStyle = "#dce2e4";
    c.fillRect(0, 299, 1344, 2);
    for (let u = -(t * 1.2) % 400; u < 1344; u += 400) {
      c.fillStyle = "#667583";
      c.fillRect(u, 265, 2, 54);
      c.fillRect(u + 10, 272, 8, 4);
      c.fillRect(u + 10, 306, 8, 4);
      c.fillStyle = "#f7fcff";
      c.fillRect(u + 2, 265, 3, 54);
    }
    speed(t + 83, {
      n: 22,
      a: 0.48,
      y0: 269,
      y1: 299,
      v: 1.65,
    });
    c.restore();
    // 手前は白と藍の長い線を混ぜ、白い車体の上でも速度が読めるようにする。
    for (const [y0, y1, offset] of [
      [0, 115, 0],
      [809, 902, 400],
    ]) {
      speed(t + offset, {
        n: 19,
        a: 0.43,
        y0,
        y1,
        v: 2,
        col: "27,57,98",
      });
      speed(t + offset + 72, {
        n: 30,
        a: 0.74,
        y0,
        y1,
        v: 2.4,
      });
    }
  };
  S.door = {
    tr: "whip",
    bgm: "sunrise",
    done: 1930,
    enter(a) {
      a(0, "roar", 0.35);
      a(120, "hum");
      a(titleAt, "whip", 0.85);
      a(landAt, "hit", 1.15);
    },
    draw(t) {
      const P = PT.door,
        s = lerp(1.04, 1.215, eio(seg(t, 0, titleAt))),
        shake = lerp(5, 2.5, eo(seg(t, titleAt, landAt - titleAt))),
        [dx, dy] = hold(
          "door",
          s,
          ...P.f,
          sum(rumble(t, shake), jolt(t, 22, 500)),
        ),
        e = sign();
      pic("door", s, ...P.f, dx, dy);
      const [x, y, m] = at("door", s, ...P.f, P.u, P.v),
        w = P.w * W * m,
        h = (w * e.height) / e.width;
      c.save();
      c.globalAlpha = 0.94;
      put(e, x + dx - w / 2, y + dy - h / 2, w, h);
      c.restore();
      rush(t, s, dx, dy);
      const q = (t % 3100) / 3100;
      lit(() => glow(lerp(-500, W + 500, q), y - 170, 600, "150,190,255", 0.2));
      revealMark(t);
      nextTag(t, {
        x: 156,
        y: 38,
        size: 52,
      });
    },
  };

  /* ---- 2G\u3000並ぶ2台 → ナギ ---- */
  const lampAt = 420;
  S.duel = {
    tr: "zoom",
    len: 900,
    enter(a) {
      a(0, "side", 0.5);
      a(0, "hum");
      a(lampAt, "lamp", 0.7);
    },
    draw(t) {
      const s = 1.04 + 0.2 * ei(seg(t, -300, 1400)) + 0.03 * seg(t, 0, 900),
        [dx, dy] = hold(
          "duel",
          s,
          0.5,
          0.55,
          sum(rumble(t, 5), jolt(t, 20, 380)),
        );
      pic("duel", s, 0.5, 0.55, dx, dy);
      focus(t, {
        x: W / 2,
        y: H * 0.36,
        r: 1.02,
        n: 60,
        a: 0.32,
        step: 80,
      });
      onCar("duel", s, 0.5, 0.55, dx, dy, nagiPins);
      // フロントが迫る音に合わせて光量を上げ、落ち着いたらグリルの輪郭を戻す。
      const flare = Math.exp(-(((t - lampAt - 240) / 130) ** 2));
      lamps(
        "duel",
        s,
        0.5,
        0.55,
        dx,
        dy,
        t,
        PT.duel,
        196 + 46 * flare,
        0.22 + 0.18 * flare,
      );
      noise("ヴォオオッ", W / 2, 42, 145, t - 60, {
        mid: 1,
        r: -0.03,
      });
    },
  };
  S.nagi = {
    tr: "whipR",
    done: 1200,
    enter(a) {
      a(0, "lamp", 0.8);
      a(140, "hit");
      a(0, "hum");
    },
    draw(t) {
      const s = push(t, 1.04, 1.13),
        [dx, dy] = hold("nagi", s, ...PT.nagi.f, rumble(t, 2.5)),
        [x, y] = at("nagi", s, ...PT.nagi.f, ...PT.nagi.mouth);
      pic("nagi", s, ...PT.nagi.f, dx, dy);
      speed(t, {
        n: 14,
        a: 0.3,
        y0: 0,
        y1: 90,
        v: 2,
      });
      speed(t + 300, {
        n: 16,
        a: 0.32,
        y0: 810,
        y1: 900,
        v: 2.2,
      });
      balloon("下りで わたしの\n前を 走る気？", t, {
        x: PT.nagi.b[0],
        y: PT.nagi.b[1],
        size: 74,
        at: 170,
        tail: [x + dx, y + dy],
      });
      nextTag(t, {
        x: 156,
        y: 38,
        size: 52,
      });
    },
  };

  /* ---- 3G\u3000連続ヘアピン → 見物人 ---- */
  S.drifta = {
    tr: "flash",
    len: 850,
    enter(a) {
      a(0, "skid", 0.45);
      a(0, "hum");
    },
    draw(t) {
      const p = eo(seg(t, 0, 800)),
        s = 1.14 + 0.1 * p,
        [dx, dy] = sum(rumble(t, 5), jolt(t, 30, 520)),
        X = lerp(-95, 40, p) + dx;
      pic("drifta", s, 0.5, 0.52, X, dy);
      onCar("drifta", s, 0.5, 0.52, X, dy, () => sideSign(PT.drifta.sign));
      const [x, y] = at("drifta", s, 0.5, 0.52, ...PT.drifta.tyre);
      smoke(t + 900, x + X, y + dy, -1, 20, 1.15, 0.5);
      lamps("drifta", s, 0.5, 0.52, X, dy, t, PT.drifta.lamp, 170, 0.3);
      speed(t, {
        n: 20,
        a: 0.34,
        ang: -0.06,
        v: 1.8,
      });
      noise("ギャアアアッ", W / 2, 52, 134, t, {
        mid: 1,
        r: -0.05,
      });
    },
  };
  // 道の上を、2台の前照灯が続けて駆け下りる
  const PATH = PT.over,
    LEN = PATH.slice(1).map((p, i) =>
      Math.hypot((p[0] - PATH[i][0]) * 1.78, p[1] - PATH[i][1]),
    ),
    TOT = LEN.reduce((a, b) => a + b);
  const along = (q) => {
    let d = clamp(q) * TOT;
    for (let i = 0; i < LEN.length; i++) {
      if (d <= LEN[i] || i === LEN.length - 1) {
        const k = clamp(d / LEN[i]);
        return [
          lerp(PATH[i][0], PATH[i + 1][0], k),
          lerp(PATH[i][1], PATH[i + 1][1], k),
        ];
      }
      d -= LEN[i];
    }
    return PATH[0];
  };
  more({
    ...kit,
    rumble,
    sum,
    lamps,
    smoke,
    chips,
    steam,
    noise,
    say,
    hold,
    sign,
    onCar,
    sideSign,
    chase,
    along,
  });
}
