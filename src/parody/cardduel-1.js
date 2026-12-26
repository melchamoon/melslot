export default function install(kit) {
  const {
    S,
    c,
    lerp,
    seg,
    eo,
    eio,
    font,
    grad,
    embers,
    burst,
    focus,
    speed,
    pic,
    at,
    push,
    bake,
    put,
    title,
    box,
    duck,
    honey,
    ice,
    advance,
    melInk,
    nagiInk,
    words,
    line,
    impactView,
    glint,
    times,
    draws,
    zeroAt,
    startingCredit,
    perPayment,
    credit,
    countCredit,
    volley,
  } = kit;
  S.rush = {
    tr: "soft",
    done: zeroAt + 240,
    enter(a) {
      a(0, "draw", 0.85);
      times.forEach((ms, i) => {
        if (i) a(draws[i], "flick", 0.91);
        a(ms, "paid");
      });
      a(175, () => duck(0.66, 0.14));
      a(zeroAt, "zero", 0.77);
    },
    draw(t) {
      const i = times.filter((ms) => ms <= t).length - 1,
        u = i < 0 ? t : t - times[i];
      const zoom = times.reduce(
        (z, ms) => z + 0.032 * eo(seg(t, ms - 115, 193)),
        0,
      );
      impactView(
        "frenzy",
        t,
        1.04 + zoom,
        1.107 + zoom,
        17,
        287,
        0.46,
        0.53,
        u,
      );
      speed(t, {
        ang: -0.34,
        n: 35,
        v: 1.55,
        a: 0.24,
      });
      focus(t, {
        r: 0.75,
        n: 54,
        step: 90,
        a: t < 2580 ? 0.34 : 0.23,
        wide: 0.78,
      });
      for (let h = 0; h < times.length; h++) volley(t, h);
      if (i >= 0) {
        const x = 1335,
          y = i % 2 ? 396 : 83;
        burst(u, x, y, 472, honey, 58, 561, 26);
        if (u < 320)
          words("ズガン！", u, x, y, 101, nagiInk, {
            from: 1.1,
            r: i % 2 ? 0.086 : -0.086,
            a: 1 - seg(u, 189, 130),
            d: 85,
          });
      }
      // 引く音と同じ時刻に文字を入れ、次の一打までに消す。最後は「0」に視線を渡す。
      const draw = draws.findLastIndex((ms) => t >= ms);
      if (draw <= 0) {
        const a = 1 - seg(t, 920, 148);
        words("ドロー！", t, 309, 144, 121, melInk, {
          at: 95,
          a,
        });
        words("クレジットカード！", t, 426, 317, 86, melInk, {
          at: 222,
          fill: "#fff",
          a,
        });
      } else {
        const out = draws[draw + 1] ?? zeroAt;
        words("ドロー！", t, 363, 246, 137, melInk, {
          at: draws[draw],
          from: 1.115,
          r: -0.113,
          d: 106,
          a: 1 - seg(t, out - 90, 90),
        });
      }
      countCredit(t, times, startingCredit - perPayment);
      advance(t);
    },
  };

  // ナギはレバーで役替わり。目の前の相手を止める三つの距離。
  S.catch = {
    tr: "soft",
    len: 685,
    enter(a) {
      a(0, "grab", 0.96);
      a(0, () => duck(0.78, 0.14));
    },
    draw(t) {
      impactView("rescue", t, 1.05, 1.17, 21, 525);
      speed(t, {
        dir: 1,
        a: 0.2,
        y0: 528,
        n: 21,
        v: 1.32,
      });
      words("もうやめて、", t, 142, 753, 88, nagiInk, {
        mid: 0,
        at: 93,
      });
      // 抱きつくまでは0を固定。数字が途中で切れないよう、窓ごと小さくして消す。
      if (t < 505) {
        const p = eio(seg(t, 230, 275));
        c.save();
        c.globalAlpha = 1 - p;
        c.translate(1532, 835);
        c.scale(1 - p * 0.18, 1 - p * 0.18);
        c.translate(-1532, -835);
        credit(0);
        c.restore();
      }
    },
  };
  S.tears = {
    tr: "soft",
    len: 1225,
    enter(a) {
      a(0, "plead", 0.8);
      a(0, () => duck(0.65, 0.08));
    },
    draw(t) {
      pic("cry", push(t, 1.01, 1.14, 2500), 0.53, 0.46);
      embers(t, 23, ice);
      words("もうやめて、あなたの信用はゼロよ！", t, 142, 753, 88, nagiInk, {
        mid: 0,
        from: 1,
        d: 1,
      });
    },
  };
  S.struggle = {
    tr: "whipR",
    done: 730,
    enter(a) {
      a(0, "shake", 0.85);
    },
    draw(t) {
      impactView("rage", t, 1.074, 1.14, 32, 672, 0.5, 0.5, t - 171);
      focus(t, {
        n: 72,
        r: 0.68,
        a: 0.48,
        wide: 0.7,
      });
      words("は☆な☆し☆て！！", t, 800, 694, 138, melInk, {
        at: 128,
        step: 36,
        d: 130,
        from: 1.12,
        gap: 0.146,
      });
      advance(t);
    },
  };

  // 返事のあと、次のレバーまで何も鳴らさない。
  S.promise = {
    tr: "fade",
    bgm: [
      null,
      {
        at: 1840,
        fade: 0.21,
      },
    ],
    done: 2200,
    enter(a) {
      a(0, () => duck(0.42, 0.21));
      a(0, "plead", 0.65);
    },
    draw(t) {
      pic("trust", push(t, 1.035, 1.093, 6100), 0.5, 0.59);
      embers(t, 26, honey);
      const a = 1 - seg(t, 1580, 115);
      line("ナギ……あたしを信じてくれるか？", t, 784, 82, melInk, {
        at: 335,
        a,
        step: 19,
      });
      line("もちろんだよ！", t, 783, 86, nagiInk, {
        at: 1700,
        step: 37,
        from: 1.09,
      });
      advance(t);
    },
  };

  // 表に返ったカード。絵の中の位置から字幕のすぐ上まで拡大し、額と署名を読ませる。
  const slip = () =>
    bake("iou", 660, 360, (q) => {
      box(9, 12, 642, 338, {
        r: 8,
        edge: "#48172b",
        ew: 7,
        fill: grad(q, 18, 340, ["#fffef4", "#fff", "#fffbec"]),
      });
      box(23, 25, 614, 310, {
        r: 1,
        fill: "none",
        edge: "#ac4158",
        ew: 6,
      });
      box(31, 33, 598, 294, {
        r: 0,
        fill: "none",
        edge: "#d69a97",
        ew: 2,
      });
      title("借用書", 330, 39, 87, {
        mid: 1,
        font: "round",
        gap: 0.19,
        fill: "#722036",
        edges: [],
      });
      box(153, 139, 354, 4, {
        r: 0,
        fill: "#bb4654",
      });
      title("千円借りました", 330, 154, 73, {
        font: "round",
        mid: 1,
        gap: 0.103,
        fill: "#201839",
        edges: [],
      });
      box(70, 244, 521, 3, {
        fill: "#c6c1c4",
        r: 0,
      });
      title("メル", 442, 251, 55, {
        mid: 1,
        gap: 0.1,
        font: "round",
        fill: "#211633",
        edges: [],
        r: -0.05,
      });
      q.save();
      q.translate(544, 281);
      q.rotate(-0.22);
      q.strokeStyle = "#d74736";
      q.lineWidth = 4;
      q.beginPath();
      q.arc(0, 0, 33, 0, 2 * Math.PI);
      q.stroke();
      q.fillStyle = "#d74736";
      q.font = font("title", 41);
      q.textAlign = "center";
      q.textBaseline = "middle";
      q.fillText("★", 0, 2);
      q.restore();
    });
  // paperの風切り音から154ms後に「ポンッ」。同じ瞬間に借用書が着地。
  const paperAt = 555,
    paperHit = paperAt + 154;
  S.loan = {
    tr: "flash",
    bgm: [
      "theme",
      {
        from: 18.1,
        fade: 0.035,
      },
    ],
    done: 1800,
    enter(a) {
      a(paperAt, "paper");
      a(810, () => duck(0.78, 0.31));
    },
    draw(t) {
      const z = push(t, 1.09, 1.16, 6100);
      pic("loan", z, 0.512, 0.575);
      const [x, y, s] = at("loan", z, 0.512, 0.575, 0.552, 0.74);
      const p = eio(seg(t, paperHit - 240, 240));
      const size = lerp(s * 0.333, 0.914, p);
      c.save();
      c.translate(lerp(x, 916, p), lerp(y, 606, p));
      c.rotate(lerp(-0.147, -0.036, p));
      c.scale(size, size);
      if (p > 0) {
        c.shadowColor = "#33162f55";
        c.shadowOffsetY = 12 * p;
        c.shadowBlur = 13 * p;
        put(slip(), -330, -180);
      } else {
        c.beginPath();
        c.rect(-264, -146, 546, 285);
        c.clip();
        put(slip(), -330, -180);
      }
      c.restore();
      const [u, v] = at("loan", z, 0.512, 0.575, 0.467, 0.48);
      burst(t - 36, u, v, 709, honey, 36, 304, 22);
      for (let i = 0; i < 3; i++) {
        const a = Math.sin(Math.PI * ((t / 1860 + i * 0.321) % 1)) ** 8;
        glint(
          u + [-118, 118, 38][i],
          v + [-54, -40, -89][i],
          16 + a * 31,
          a,
          -0.19,
        );
      }
      line("……その信用も使うんだ。", t, 789, 83, nagiInk, {
        at: paperHit + 370,
        step: 31,
        d: 118,
      });
    },
  };
}
