import more from "./cardduel-1.js";
export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    clamp,
    lerp,
    seg,
    eo,
    eo5,
    hs,
    font,
    grad,
    glow,
    lit,
    embers,
    fire,
    burst,
    ring,
    focus,
    speed,
    pic,
    at,
    push,
    jolt,
    crop,
    bake,
    put,
    balloon,
    title,
    box,
    poly,
    nextTag,
    duck,
  } = kit;
  // 1Gと8Gは同じ窓際。いつもの二人の間に、5回の決済を挟む。
  const honey = ["255,220,132", "255,247,215", "255,167,62"];
  const ice = ["182,247,255", "147,211,255", "255,255,255"];
  const advance = (t) =>
    nextTag(t, {
      x: 166,
      y: 57,
      size: 54,
    });
  const melInk = "#581725",
    nagiInk = "#112d62";
  const melFire = ["#fffde8", "#ffed83", "#ffad38"];
  const nagiIce = ["#fff", "#dffbff", "#85e3ff"];
  // 小さい台詞は単色の縁で漢字の空きを残し、叫びには白い外縁を付ける。
  const words = (text, t, x, y, size, localink = melInk, opt = {}) =>
    title(text, x, y, size, {
      t,
      mid: 1,
      gap: 0.118,
      skew: 0.09,
      d: 145,
      from: 1.12,
      font: size < 96 ? "round" : "title",
      fill: localink === nagiInk ? nagiIce : melFire,
      edges:
        size < 96
          ? [[localink, 0.196]]
          : [
              ["#fffbea", 0.228],
              [localink, 0.164],
            ],
      drop: ["#130c23d9", 3, 7],
      ...opt,
    });
  const line = (text, t, y, size, localink2 = melInk, opt = {}) =>
    title(text, 800, y, size, {
      t,
      mid: 1,
      gap: 0.092,
      d: 125,
      from: 1,
      font: "round",
      fill: "#fff",
      edges: [
        ["#241829", 0.24],
        [localink2, 0.182],
      ],
      drop: ["#271826cc", 2, 6],
      ...opt,
    });
  // 画面の余白よりはみ出す分だけ衝撃を抑える。画角は寄ったままにする。
  function impactView(
    k,
    t,
    a,
    b,
    power = 13,
    ms = 470,
    fx = 0.5,
    fy = 0.5,
    hit = t,
  ) {
    const z = push(t, a, b, 4200);
    const [l, u] = at(k, z, fx, fy, 0, 0),
      [r, v] = at(k, z, fx, fy, 1, 1),
      [dx, dy] = jolt(hit, power, ms);
    pic(k, z, fx, fy, clamp(dx, W - r, -l), clamp(dy, H - v, -u));
  }
  // 星と決済を結ぶ小さなハイライト
  function glint(x, y, r, a, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    lit(() => glow(0, 0, r * 1.8, "255,204,81", a * 0.7));
    c.globalAlpha = a;
    c.fillStyle = "#fffde3";
    c.beginPath();
    c.moveTo(0, -r);
    c.quadraticCurveTo(1, -2, r * 0.7, 0);
    c.quadraticCurveTo(1, 2, 0, r);
    c.quadraticCurveTo(-1, 2, -r * 0.7, 0);
    c.quadraticCurveTo(-1, -2, 0, -r);
    c.fill();
    c.restore();
  }
  S.cafe = {
    tr: "soft",
    bgm: "normal",
    done: 2000,
    enter(a) {
      a(100, "rare", 0.78);
      a(1070, "peek", 0.74);
    },
    draw(t) {
      const z = push(t, 1.045, 1.128, 5400);
      pic("cafe", z, 0.504, 0.546);
      const [x, y] = at("cafe", z, 0.504, 0.546, 0.51, 0.64);
      burst(t - 120, x, y, 920, honey, 34, 228, 18);
      for (let i = 0; i < 6; i++) {
        const p = (t / 1560 + i * 0.384) % 1,
          q = Math.sin(Math.PI * p) ** 5;
        glint(
          x + (i % 2 ? 1 : -1) * (76 + hs(i) * 35),
          y - 119 + Math.floor(i / 2) * 104 - p * 20,
          9 + q * 27,
          q,
          0.15,
        );
      }
      balloon("この子、欲しい〜！", t, {
        x: 380,
        y: 713,
        size: 64,
        at: 140,
        tail: [466, 524],
        edge: "#b73247",
        col: "#82192e",
        fill: "#fff9f3",
      });
      balloon("もう財布\nからっぽじゃない", t, {
        x: 1325,
        y: 548,
        size: 53,
        at: 1080,
        tail: [1190, 431],
        edge: "#1e5495",
        col: "#162f5d",
        fill: "#f6fcff",
      });
      advance(t);
    },
  };

  // 「ヒョ？」の瞬間だけ、右からナギの顔が割り込む。
  S.glare = {
    tr: "flash",
    bgm: "intro",
    done: 1800,
    enter(a) {
      a(0, "glare", 0.85);
      a(1130, "whip", 0.68);
      a(1330, "hiccup", 0.94);
    },
    draw(t) {
      const p = eo5(seg(t, 1110, 330)),
        x = lerp(1800, 879, p);
      const [dx, dy] = jolt(t - 280, 16, 450);
      pic(
        "smirk",
        push(t, 1.045, 1.15, 4200),
        0.5,
        0.5,
        dx - 420 * seg(p, 0.32, 0.68),
        dy,
      );
      embers(t, 16, honey);
      if (p > 0) {
        c.save();
        c.beginPath();
        c.moveTo(x + 124, -2);
        c.lineTo(W + 1, -2);
        c.lineTo(W + 1, H + 1);
        c.lineTo(x - 120, H + 1);
        c.closePath();
        c.clip();
        const w = 1670 + 95 * eo(seg(t, 1110, 3100));
        crop(
          "huh",
          [0, 0, 1, 1],
          x + 365 - w * 0.5,
          431 - w * 0.278,
          w,
          (w * 9) / 16,
        );
        focus(t, {
          x: x + 365,
          y: 412,
          r: 0.55,
          a: 0.32,
          n: 48,
          wide: 0.62,
        });
        c.restore();
        poly(
          [
            [x + 108, 0],
            [x + 141, 0],
            [x - 103, 900],
            [x - 136, 900],
          ],
          {
            fill: "#172143",
          },
        );
        poly(
          [
            [x + 115, 0],
            [x + 133, 0],
            [x - 110, 900],
            [x - 128, 900],
          ],
          {
            fill: "#fffde0",
          },
        );
      }
      words("何を勘違いしてやがる…？", t, 571, 745, 87, melInk, {
        at: 203,
        step: 33,
        from: 1.06,
        fill: "#fff",
      });
      words("ヒョ？", t, 1334, 665, 125, nagiInk, {
        at: 1290,
        d: 95,
        r: 0.095,
        from: 1.38,
      });
      advance(t);
    },
  };
  S.shout = {
    tr: "zoom",
    len: 1390,
    bgm: "theme",
    enter(a) {
      a(0, "draw", 1);
      a(425, "show", 0.75);
    },
    draw(t) {
      impactView("shout", t, 1.025, 1.163, 15, 425, 0.5, 0.42, t - 425);
      speed(t, {
        a: 0.21,
        ang: -0.48,
        v: 1.22,
        n: 29,
      });
      words("まだ、あたしのガチャは", t, 800, 613, 91, melInk, {
        at: 180,
        fill: "#fff",
      });
      words("終了していないよ！！", t, 800, 739, 116, melInk, {
        at: 345,
        d: 95,
        from: 1.105,
      });
    },
  };
  S.spell = {
    tr: "flash",
    done: 1210,
    enter(a) {
      a(0, "draw", 0.88);
      a(470, "show", 1.05);
    },
    draw(t) {
      impactView("spell", t, 1.04, 1.094, 23, 520, 0.5, 0.474, t - 475);
      fire(t, 0.42);
      burst(t - 480, 808, 690, 890, honey, 85, 980, 34);
      focus(t, {
        x: 894,
        y: 415,
        r: 0.89,
        n: 68,
        a: 0.37,
        wide: 0.74,
      });
      words("速攻魔法発動！！", t, 795, 555, 82, melInk, {
        at: 106,
        fill: "#fff",
        gap: 0.138,
      });
      words("バーサーカーペイ！！", t, 800, 692, 139, "#451220", {
        at: 338,
        step: 15,
        d: 128,
        from: 1.11,
        skew: 0.13,
        gap: 0.165,
        fill: [
          "#fffde4",
          "#fff7a3",
          "#ffd746",
          "#ff9c13",
          "#ff690d",
          "#fd320f",
        ],
        edges: [
          ["#280d20", 0.263],
          ["#fff5bf", 0.196],
          ["#790e19", 0.134],
        ],
        drop: ["#4f1118", 5, 14],
      });
      advance(t);
    },
  };

  // 4〜6Gで同じ数字を引き継ぐ。5回の決済を等分し、決済音の時刻から数える。
  const firstPayment = 205;
  const times = [500, 1300, 1900, 2300];
  const draws = times.map((ms) => ms - 229);
  const debitTime = 240;
  const zeroAt = times.at(-1) + debitTime;
  const startingCredit = 8000;
  const perPayment = startingCredit / (1 + times.length);
  const creditPlate = () =>
    bake("issuer-credit", 524, 304, (ctx) => {
      // 下側に光を拾う銀の地と、面取りした細い金枠。
      const rect = (inset, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(inset, inset, 516 - 2 * inset, 296 - 2 * inset);
      };
      ctx.fillStyle = "#15101ad9";
      ctx.fillRect(6, 8, 516, 296);
      rect(0, "#211d28");
      rect(
        4,
        grad(ctx, 4, 292, [
          "#7c6c5e",
          "#efdab8",
          "#aa8a63",
          "#ffefd0",
          "#735943",
        ]),
      );
      rect(10, "#473323");
      rect(
        13,
        grad(ctx, 13, 283, [
          "#2c292e",
          "#57535a",
          "#878389",
          "#b4afb2",
          "#e0dbda",
          "#c0babb",
          "#92898a",
        ]),
      );
      title("カード会社からの信用", 258, 31, 48, {
        mid: 1,
        font: "round",
        gap: 0.092,
        skew: 0.035,
        fill: "#fff9e5",
        edges: [["#1c1514", 0.115]],
        drop: ["#1c1212ab", 2, 3],
      });
    });
  function credit(value, hit = 0) {
    c.save();
    c.translate(1036, 560);
    put(creditPlate());
    // 数字を右端でそろえ、桁が落ちても一の位を動かさない。
    c.translate(451, 239);
    c.transform(1, 0, -0.205, 1, 0, 0);
    c.font = font("serif", 177, 760);
    c.textAlign = "right";
    c.textBaseline = "alphabetic";
    c.lineJoin = "round";
    c.strokeStyle = "#372516";
    c.lineWidth = 8;
    const digits = String(value);
    c.strokeText(digits, 0, 0);
    c.fillStyle = grad(c, -132, 2, [
      "#fffdf2",
      "#f6e9bb",
      "#fff8d7",
      "#dfbd71",
      "#927035",
    ]);
    c.fillText(digits, 0, 0);
    if (hit > 0) {
      c.globalAlpha = hit;
      c.fillStyle = "#fffdeb";
      c.fillText(digits, 0, 0);
    }
    c.restore();
  }
  function countCredit(t, payments, start) {
    let left = start,
      hit = 0;
    for (const ms of payments) {
      if (t < ms) break;
      left -= perPayment * seg(t, ms, debitTime);
      hit = 1 - seg(t, ms, 215);
    }
    credit(Math.round(left), hit);
  }
  // 金の財布・右下の窓を避けて左に2段。上段を先に止め、カードを突き出す音で下段が入る。
  const drawCall = (t) => {
    words("ドロー！", t, 294, 567, 125, melInk, {
      at: 85,
      from: 1.13,
      d: 117,
    });
    words("クレジットカード！", t, 455, 735, 92, melInk, {
      at: 220,
      step: 7,
      d: 109,
      from: 1.075,
      fill: "#fff",
    });
  };
  S.draw = {
    tr: "whipR",
    len: 1100,
    enter(a) {
      a(0, "draw");
      a(270, "show", 0.77);
    },
    draw(t) {
      impactView("swipe", t, 1.035, 1.21, 15, 395, 0.467, 0.47, t - 270);
      speed(t, {
        n: 37,
        a: 0.3,
        v: 1.47,
        dir: 1,
        ang: -0.16,
      });
      drawCall(t);
      credit(startingCredit);
    },
  };
  S.tap = {
    tr: "soft",
    len: 480,
    enter(a) {
      a(0, "flick", 0.6);
      a(firstPayment, "paid");
      a(firstPayment + 48, "debit", 0.8);
      a(153, () => duck(0.46, 0.048));
    },
    draw(t) {
      impactView("touch", t, 1.07, 1.28, 14, 260, 0.5, 0.5, t - firstPayment);
      ring(t - firstPayment, 930, 506, 400, "131,248,255", 609);
      burst(t - firstPayment, 930, 506, 530, ice, 56, 654, 38);
      words("ズガン！", t, 1235, 197, 128, nagiInk, {
        at: firstPayment,
        r: 0.12,
        from: 1.27,
      });
      countCredit(t, [firstPayment], startingCredit);
    },
  };
  S.scream = {
    tr: "soft",
    done: 690,
    enter(a) {
      a(0, () => duck(0.8, 0.06));
    },
    draw(t) {
      impactView("panic", t, 1.067, 1.195, 29, 730);
      focus(t, {
        r: 0.63,
        n: 83,
        a: 0.46,
        wide: 0.79,
      });
      burst(t, 743, 404, 740, honey, 80, 1040, 26);
      words("うわああああ！！", t, 400, 724, 93, nagiInk, {
        at: 150,
        from: 1.115,
        step: 29,
        r: -0.05,
      });
      credit(startingCredit - perPayment);
      advance(t);
    },
  };

  // 5Gの連続決済。引く間隔を 800 → 600 → 400ms と詰める。
  // 飛ぶ札も手札の赤い表と無地の裏にそろえる。表にだけICチップを1つ付ける。
  function plastic(face) {
    return bake("plastic-" + face, 272, 176, (q) => {
      box(6, 6, 260, 164, {
        fill: grad(q, 8, 164, ["#db483d", "#ad2229", "#7b1521"]),
        edge: "#34131e",
        ew: 6,
        r: 14,
      });
      poly(
        [
          [14, 12],
          [183, 12],
          [66, 161],
          [14, 161],
        ],
        {
          fill: "#fff",
          a: 0.103,
        },
      );
      if (!face) return;
      box(34, 61, 58, 44, {
        fill: grad(q, 61, 106, ["#ffffbb", "#e09b33", "#ffe48c"]),
        edge: "#7d4e25",
        ew: 3,
        r: 8,
      });
      q.strokeStyle = "#9b652e";
      q.lineWidth = 2;
      for (const y of [74, 90]) {
        q.beginPath();
        q.moveTo(35, y);
        q.lineTo(91, y);
        q.stroke();
      }
      box(55, 63, 17, 41, {
        fill: "#ffe685",
        edge: "#935b29",
        ew: 2,
        r: 4,
      });
    });
  }
  // 中央の顔を避け、左右の奥から手前へ飛び出す札。奥行きに応じて遠近と回転を付ける。
  function volley(t, i) {
    const u = seg(t, draws[i], 690);
    if (u <= 0 || u >= 1) return;
    for (let j = 0; j < 4; j++) {
      const f = i * 13 + j * 3,
        side = j % 2 ? 1 : -1,
        p = clamp(u * 1.18 - hs(f) * 0.18);
      if (!p || p >= 1) continue;
      const z = 1 / (3.2 - p * 2.65),
        x = 800 + side * (357 + 560 * z + hs(f + 4) * 125),
        y =
          (j >= 2 ? 95 : 463) + (hs(f + 2) - 0.5) * 170 - 438 * p + 506 * p * p;
      const spin = Math.cos(p * 5 + f),
        size = z * 1.86;
      c.save();
      c.translate(x, y);
      c.rotate(side * (p * 2.68 + f * 0.944));
      c.scale(size, size * Math.max(0.05, Math.abs(spin)));
      c.globalAlpha = seg(p, 0, 0.16);
      put(plastic(spin > 0), -136, -88);
      c.restore();
    }
  }
  more({
    ...kit,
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
  });
}
