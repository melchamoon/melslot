import more from "./shinken-2.js";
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
    eo5,
    eio,
    hs,
    font,
    grad,
    glow,
    lit,
    tint,
    embers,
    fire,
    aura,
    burst,
    ring,
    bolt,
    pic,
    at,
    push,
    jolt,
    sprite,
    bake,
    put,
    tate,
    title,
    mtext,
    nextTag,
    aids,
    plasters,
    swing,
    shaken,
    RED,
    BLUE,
    SPARK,
    say,
    flame,
    FOIL,
    crest,
  } = kit;
  function schoolMark(t) {
    const p = seg(t, 275, 190);
    if (!p) return;
    const name = bake("甘党神拳", 560, 172, (g) => {
      g.translate(48, 31);
      g.transform(1.08, -0.045, -0.13, 1.19, 0, 0);
      const localink = new Path2D();
      crest.forEach((d, i) =>
        localink.addPath(new Path2D(d), new DOMMatrix().translate(i * 111, 0)),
      );
      g.lineJoin = "round";
      g.strokeStyle = "#14070c";
      g.lineWidth = 9;
      g.stroke(localink);
      g.fillStyle = grad(g, 0, 100, ["#fffbe0", "#ffda77", "#ffc455"]);
      g.fill(localink);
      // 細い掠れは文字の中だけに残す
      g.clip(localink);
      g.fillStyle = "rgba(79,19,4,.4)";
      for (let i = 0; i < 170; i++) {
        g.beginPath();
        g.ellipse(
          hs(i) * 440,
          hs(i + 23) * 100,
          hs(i + 45) * 11,
          0.22 + hs(i + 68) * 0.53,
          -0.15,
          0,
          7,
        );
        g.fill();
      }
    });
    c.save();
    c.globalAlpha = clamp(p * 2);
    c.translate(8, 9);
    c.beginPath();
    c.rect(0, 0, name.width * eo(p), name.height);
    c.clip();
    put(name);
    c.restore();
  }
  function bars(p, t) {
    const bar = bake("登場の帯", W + 400, 260, (x) => {
      x.fillStyle = grad(x, 0, 260, [
        "#260108",
        "#7e0814",
        "#38020a",
        "#13040b",
      ]);
      x.fillRect(0, 0, W + 400, 260);
      for (let i = 0; i < 500; i++) {
        const l = 28 + hs(i) ** 2 * 470,
          u = hs(i + 41) * (W + 720),
          v = hs(i + 121) * 360 - 25;
        x.fillStyle = i % 6 ? "rgba(18,0,5,.23)" : "rgba(255,68,26,.17)";
        x.beginPath();
        x.moveTo(u, v);
        x.lineTo(u - l, v + l * 0.24);
        x.lineTo(u - l * 0.8, v + l * 0.19 + hs(i + 10) ** 3 * 29);
        x.fill();
      }
    });
    const s = (localpoly, ox, oy) => {
      c.save();
      c.beginPath();
      localpoly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      const rim = c.createLinearGradient(0, 0, W, 0);
      ["#ffbc56", "#fffde7", "#ca6726", "#fffde7", "#ffbc56"].forEach(
        (col, i) => rim.addColorStop(i / 4, col),
      );
      c.fillStyle = rim;
      c.fill();
      c.restore();
      c.save();
      c.beginPath();
      localpoly.forEach(([x, y], i) => {
        const d = oy < 100 ? -9 : 9;
        if (i) c.lineTo(x, y + (y > 0 && y < H ? d : 0));
        else c.moveTo(x, y + (y > 0 && y < H ? d : 0));
      });
      c.closePath();
      c.clip();
      c.drawImage(bar, ox - ((t * 0.02) % 200), oy);
      c.restore();
    };
    const a = (1 - eo(p)) * W;
    s(
      [
        [-a, 0],
        [W - a, 0],
        [W - a, 92],
        [-a, 210],
      ],
      -a,
      -20,
    );
    s(
      [
        [a, H],
        [W + a, H],
        [W + a, H - 214],
        [a, H - 96],
      ],
      a,
      H - 230,
    );
  }

  /* 1〜3 登場と問い詰め */
  S.card = {
    tr: "flash",
    bgm: "battle",
    len: 2600,
    enter(a) {
      a(0, "entry");
    },
    draw(t) {
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#1b1470");
      g.addColorStop(0.45, "#7a7dff");
      g.addColorStop(0.6, "#c9c8ff");
      g.addColorStop(1, "#2a1a86");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      lit(() => {
        glow(700 + Math.sin(t * 0.001) * 60, 430, 760, "120,110,255", 0.42);
        glow(1300, 250, 460, "70,120,255", 0.3);
      });
      const n = Math.floor(t / 170),
        f = 1 - (t % 170) / 170;
      bolt(
        -40,
        200 + hs(n) * 260,
        W + 40,
        300 + hs(n + 1) * 300,
        n * 7,
        340,
        "130,120,255",
        1.5,
        0.5 + 0.5 * f,
      );
      bolt(
        -40,
        620 - hs(n + 4) * 240,
        W + 40,
        240 + hs(n + 5) * 320,
        n * 13 + 3,
        300,
        "90,170,255",
        1.1,
        0.4 + 0.6 * f,
      );
      // 人物は右から滑り込む。残像は動いている間だけ
      const p = eo5(seg(t, 60, 380)),
        q = PT.card,
        h = H * q.h * lerp(1, 1.07, seg(t, 300, 6000)),
        x = W * q.x + (1 - p) * 900,
        y = H * q.y,
        a = clamp(p * 1.6);
      if (p < 0.98)
        for (let i = 3; i; i--)
          sprite("c-card", x + i * 70 * (1 - p), y, h, {
            ay: 0.5,
            a: 0.16 * (1 - p),
          });
      sprite("c-card", x, y, h, {
        ay: 0.5,
        a,
      });
      bars(seg(t, 90, 260), t);
      embers(t, 30, ["170,170,255", "120,190,255"], 0.8);
      schoolMark(t);
      // 三音にそれぞれの文字が着地する。最後の濁点には右端に余白を残す。
      const [jx, jy] = jolt(t - 1120, 9, 260);
      c.save();
      c.translate(jx, jy);
      mtext("メルギ", W - 70, H - 388, 246, "silver", t - 700, {
        right: 1,
        gap: 0.21,
        step: 150,
        d: 120,
        from: 1.31,
        flare: 1,
      });
      c.restore();
      for (let i = 0; i < 3; i++)
        burst(t - 820 - i * 150, 832 + 276 * i, 716, 360, SPARK, 19, 280, 15);
      c.save();
      const r = seg(t, 1250, 240);
      c.globalAlpha = r;
      c.font = font("serif", 61, 900);
      c.textAlign = "right";
      c.lineJoin = "round";
      c.translate((1 - eo(r)) * 25, 0);
      c.transform(1, 0, -0.07, 1, 0.07 * (H - 42), 0);
      c.strokeStyle = "#12060a";
      c.lineWidth = 14;
      c.strokeText("ナギシロウの プリンを食べた ドラマー", W - 52, H - 42);
      c.fillStyle = "#fff";
      c.fillText("ナギシロウの プリンを食べた ドラマー", W - 52, H - 42);
      c.restore();
    },
  };
  S.boast = {
    tr: "whip",
    done: 900,
    hold: 2500,
    enter(a) {
      a(0, "whip");
      a(230, "hitA");
    },
    draw(t) {
      const s = lerp(1.03, 1.12, eo(seg(t, 0, 5000))),
        [jx, jy] = jolt(t - 230, 12, 420),
        [x, y] = shaken(
          "m-boast",
          s,
          0.5,
          0.42,
          jx,
          jy,
          swing(t - 230, 12, 420),
        );
      aids("m-boast", s, 0.5, 0.42, x, y);
      fire(t);
      say("フハハハハ！\nあたしの名を 言ってみな！", t, {
        at: 200,
        delay: 280,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };
  // 構えと炎の包囲で共通の絵。マフラーの下で途切れるサラシを、上着の内側に沿って一巻き補う。
  // 座標は n-stance の原画（2688×1512）上。画角の変化と衝撃の揺れに同じ倍率で追従させる。
  function collar(s, fx, fy, dx = 0, dy = 0) {
    const [x, y, z] = at("n-stance", s, fx, fy, 0, 0);
    c.save();
    c.translate(x + dx, y + dy);
    c.scale((z * W) / 2688, (z * W) / 2688);
    c.fillStyle = grad(c, 686, 758, [
      "#51413c",
      "#87746d",
      "#e5d9c7",
      "#eee2cf",
    ]);
    c.fill(
      new Path2D(
        "M1273 685Q1308 720 1332 723Q1347 728 1412 698L1436 697L1414 758Q1330 768 1252 743Z",
      ),
    );
    c.strokeStyle = "#312623";
    c.lineWidth = 2;
    c.stroke(
      new Path2D(
        "M1253 739Q1340 746 1425 728M1262 716L1299 721M1390 717L1431 705",
      ),
    );
    c.restore();
  }
  S.stance = {
    tr: "whipR",
    len: 1700,
    enter(a) {
      a(0, "whip");
      a(230, "hitB");
    },
    draw(t) {
      const s = lerp(1.03, 1.12, eo(seg(t, 0, 5000)));
      pic("n-stance", s, 0.42, 0.5);
      collar(s, 0.42, 0.5);
      fire(t);
      say("メルギ……。\n冷蔵庫の プリンを 食べたな。", t, {
        at: 170,
        cool: true,
        delay: 110,
      });
    },
  };
  S.eye = {
    tr: "zoom",
    len: 500,
    enter(a) {
      a(0, "pulse", 1.3);
    },
    draw(t) {
      pic("n-eye", lerp(1.16, 1.58, eo(seg(t, 0, 640))), 0.615, 0.42);
      aura(t, 900, 620, 900, 360, BLUE, 34, 0.2);
      embers(t, 26);
    },
  };
  S.deny = {
    tr: "whip",
    done: 1200,
    hold: 2300,
    enter(a) {
      a(0, "whip");
      a(160, "hitC");
    },
    draw(t) {
      const s = lerp(1.42, 1.67, eo(seg(t, 0, 3400)));
      pic("m-boast", s, 0.5, 0.36);
      aids("m-boast", s, 0.5, 0.36);
      fire(t);
      say("プリンに 名前なんて\n書いてなかったねえ！", t, {
        at: 190,
        delay: 140,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };
  S.point = {
    tr: "whipR",
    len: 2100,
    enter(a) {
      a(0, "whip");
      a(240, "hitD");
    },
    draw(t) {
      const s = lerp(1.035, 1.11, eo(seg(t, 0, 5200))),
        [x, y] = jolt(t - 240, 14, 420);
      shaken("n-point", s, 0.55, 0.4, x, y, swing(t - 240, 14, 420));
      fire(t);
      // 指を立てた姿の左側を、右から左へ読み下す。最後の一列だけ大きくする。
      const column = {
        weight: 900,
        edge: "#0b1227",
        ew: 0.19,
        size: 96,
      };
      tate("きさまには", t, {
        ...column,
        at: 185,
        x: 538,
        y: 72,
      });
      tate("おやつ抜きすら", t, {
        ...column,
        at: 375,
        x: 383,
        y: 96,
      });
      tate("生ぬるい！", t, {
        ...column,
        at: 710,
        x: 181,
        y: 190,
        size: 120,
        col: "#ffe396",
      });
    },
  };
  // 二人が離れて構え、赤と青の闘気が立ち上る。手は触れない
  S.duel = {
    tr: "zoom",
    done: 1800,
    hold: 2400,
    enter(a) {
      a(0, "aura");
    },
    draw(t) {
      const p = eo5(seg(t, 0, 420)),
        up = eo(seg(t, 200, 1100)),
        b = 1 + 0.006 * Math.sin(t * 0.005);
      pic("bg-roof", push(t, 1.04, 1.12, 5000), 0.5, 0.45);
      tint("rgba(255,60,10,.3)", "rgba(20,80,255,.36)");
      ring(t - 500, 290, 590, 680, "255,100,40", 493);
      ring(t - 500, W - 280, 590, 680, "90,191,255", 493);
      flame(
        t,
        270,
        H * 0.98,
        400,
        520 + 680 * up,
        RED,
        150,
        0.34 + 0.12 * up,
        1,
        1.15,
      );
      flame(
        t,
        W - 270,
        H * 0.98,
        400,
        520 + 680 * up,
        BLUE,
        150,
        0.3 + 0.1 * up,
        1,
        1.15,
      );
      sprite("c-mel", -150 - (1 - p) * 700, H + 24, 690, {
        ax: 0,
        sy: b,
      });
      const m = PT["c-mel"];
      plasters(
        -150 - (1 - p) * 700 + m.x * 690,
        H + 24 - m.y * 690 * b,
        m.w * 690,
        m.r,
      );
      sprite("c-nagi", W + 96 + (1 - p) * 700, H + 24, 690, {
        ax: 1,
        sy: b,
      });
      flame(t + 700, 250, H * 1.06, 330, 330, RED, 36, 0.4 * up);
      flame(t + 700, W - 250, H * 1.06, 330, 330, BLUE, 36, 0.4 * up);
      embers(t, 40, ["255,170,90", "150,200,255"]);
      // 闘気は二人の足元から別々に噴き上がる。拳の間を空けて、まだ打ち合わない。
      burst(t - 1240, 334, 821, 560, RED, 26, 435, 19);
      burst(t - 1240, W - 337, 821, 560, BLUE, 26, 435, 39);
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* 4〜5 スイカの種とフタ */
  const SEED = 790; // 種が飛び始める時刻
  S.seed = {
    tr: "whip",
    len: 2260,
    enter(a) {
      a(0, "whip");
      a(130, "hitA", 0.7);
      a(SEED, "seeds");
    },
    draw(t) {
      const s = lerp(1.03, 1.1, eo(seg(t, 0, 4600))),
        j = t > SEED ? 5 : 0;
      const [dx, dy] = shaken(
        "m-seed",
        s,
        0.4,
        0.5,
        Math.sin(t * 0.08) * j,
        Math.cos(t * 0.1) * j * 0.6,
        j,
      );
      aids("m-seed", s, 0.4, 0.5, dx, dy);
      fire(t);
      const m = PT.mouth,
        [mx, my] = at("m-seed", s, 0.4, 0.5, m.x, m.y),
        X = mx + dx,
        Y = my + dy;
      for (let i = 0; i < 28; i++) {
        const L = 620,
          q = t - SEED - i * 62;
        if (q < 0 || q > L) continue;
        const p = q / L,
          x = lerp(X, W * 1.22, p),
          y =
            Y +
            (hs(i) - 0.5) * 70 * p +
            Math.pow(p, 2) * (hs(i + 8) - 0.4) * 560,
          z = lerp(9, 88, p * p);
        c.save();
        c.translate(x, y);
        c.rotate(0.15 + (hs(i + 2) - 0.5) * 0.9);
        c.fillStyle = "rgba(20,8,6,.3)";
        c.beginPath();
        c.ellipse(-z * 0.8, 0, z * 1.5, z * 0.36, 0, 0, 7);
        c.fill();
        c.fillStyle = "#140c0a";
        c.beginPath();
        c.ellipse(0, 0, z * 0.86, z * 0.5, 0, 0, 7);
        c.fill();
        c.fillStyle = "rgba(255,220,180,.65)";
        c.beginPath();
        c.ellipse(-z * 0.2, -z * 0.2, z * 0.3, z * 0.09, -0.2, 0, 7);
        c.fill();
        c.restore();
      }
      title("含みスイカの種", W - 56, 43, 115, {
        t: t - (SEED - 200),
        right: 1,
        step: 25,
        d: 120,
        from: 1.2,
        skew: 0.12,
        gap: 0.06,
        font: "serif",
        weight: 900,
        fill: FOIL,
        edges: [
          ["#160911", 0.21],
          ["#73151b", 0.105],
        ],
        drop: ["#160911", 2, 7],
      });
      say("食らえっ！！", t, {
        at: 140,
        out: SEED - 105,
        size: 104,
      });
      title("ププププププッ！！", W / 2, 714, 102, {
        t: t - SEED,
        step: 62,
        d: 90,
        from: 1.13,
        mid: 1,
        font: "serif",
        weight: 900,
        gap: 0.09,
        skew: 0.12,
        fill: "#fffbef",
        edges: [["#20060a", 0.22]],
      });
    },
  };
  S.catch = {
    tr: "flash",
    len: 750,
    enter(a) {
      a(0, "pinch");
    },
    draw(t) {
      const s = lerp(1.03, 1.12, eo(seg(t, 0, 1500))),
        m = PT.pinch,
        [X, Y] = at("n-catch", s, 0.45, 0.45, m.x, m.y);
      pic("n-catch", s, 0.45, 0.45);
      embers(t);
      ring(t, X, Y, 700, "150,210,255", 620);
      lit(() =>
        glow(
          X,
          Y,
          210 * (1 + 0.1 * Math.sin(t * 0.01)),
          "120,200,255",
          0.12 + 0.55 * (1 - seg(t, 200, 700)),
        ),
      );
    },
  };
  S.catch2 = {
    tr: "soft",
    keep: 0.8,
    done: 900,
    hold: 2400,
    enter(a) {
      a(160, "pulse");
    },
    draw(t) {
      const q = eio(seg(t, 0, 900)),
        s = lerp(1.12, 1.36, q) + 0.03 * seg(t, 900, 3000);
      pic("n-catch", s, lerp(0.45, 0.62, q), lerp(0.45, 0.36, q));
      embers(t);
      aura(t, W * 0.6, H * 0.8, 700, 260, ["255,90,40", "255,150,60"], 26, 0.2);
      say("……そのスイカも 私のだな？", t, {
        at: 200,
        size: 88,
        cool: true,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };
  more({
    ...kit,
    collar,
  });
}
