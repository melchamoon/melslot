import more from "./sentai-1.js";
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
    eio,
    hs,
    font,
    glow,
    pic,
    sprite,
    crop,
    bake,
    put,
    title,
    nextTag,
    duck,
  } = kit;
  // 放課後戦隊フタリジャー。場面の時刻 t は、場面が始まってからのミリ秒
  // 仲間はレバーの瞬間に画面の上から降り、290 ミリ秒後に着地する
  const RED = "#e2322e",
    BLUE = "#2f62d8",
    PINK = "#ff86b4",
    WHITE = "#ffffff",
    GOLD = "#ffcf2e",
    TEAM = [RED, BLUE, PINK, WHITE, GOLD],
    SAND = "#e9d3a8",
    LAND = 290,
    GLINT = LAND + 90,
    // 着地音の中で「キラン」が鳴る時刻
    PIGEON_X = 0.878 * W,
    PIGEON_H = 0.274 * H,
    FLY_IN = 1660,
    TURN = FLY_IN + 1120,
    FLY_END = TURN + 900;

  /* ---------- 動きの部品 ---------- */
  // CSS の cubic-bezier と同じ緩急
  const bezier = (x1, y1, x2, y2) => (p) => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    const axis = (locala, localb, u) =>
      3 * locala * u * (1 - u) ** 2 + 3 * localb * u * u * (1 - u) + u ** 3;
    let a = 0,
      b = 1;
    for (let i = 0; i < 18; i++) {
      const m = (a + b) / 2;
      if (axis(x1, x2, m) < p) a = m;
      else b = m;
    }
    return axis(y1, y2, a);
  };
  const settle = bezier(0.16, 0.8, 0.3, 1),
    flutter = bezier(0.3, 0.3, 0.7, 1);
  // [割合, 値, 値…] を並べた表から、p のときの値を直線でつないで返す
  function keys(p, list) {
    const i = Math.max(
      1,
      list.findIndex((k) => k[0] >= p),
    );
    const a = list[i - 1],
      b = list[i],
      q = seg(p, a[0], b[0] - a[0]);
    return a.slice(1).map((v, n) => lerp(v, b[n + 1], q));
  }
  // 着地で、画面が一度だけ沈む
  const thud = (t) =>
    keys(settle(seg(t, LAND, 190)), [
      [0, 0],
      [0.5, 0.011 * H],
      [1, 0],
    ])[0];
  // ぬいぐるみの息づかい。足元は動かさず、背だけがわずかに伸び縮みする
  const breath = (t, k = 0) =>
    1 + 0.012 * Math.sin(Math.max(0, t) * 0.0034 + k) - 0.012 * Math.sin(k);

  /* ---------- 絵の部品 ---------- */
  // 採石場。拡大の中心は少し上に置き、揺れは絵の端が見えない範囲に収める
  function world(scale, dx, dy, draw) {
    const m = scale - 1,
      x = clamp(dx, -W * 0.5 * m, W * 0.5 * m),
      y = clamp(dy, -H * 0.62 * m, H * 0.38 * m);
    c.save();
    c.translate(W * 0.5 + x, H * 0.38 + y);
    c.scale(scale, scale);
    c.translate(-W * 0.5, -H * 0.38);
    draw();
    c.restore();
  }
  // 描いた物の全体に影や縁を付けて、一枚の絵にする
  const stamp = (key, w, h, filter, draw) =>
    bake(key + " 影", w, h, (x) => {
      const flat = bake(key, w, h, draw);
      x.filter = filter;
      put(flat);
    });
  // 着地する場所に落ちる影。くまとハトは布や翼を除いた両足の中心に合わせる
  function ground(name, x, h, p = 1) {
    if (!p) return;
    const wide = name === "c-kuma" ? 0.33 : name === "c-usagi" ? 0.22 : 0.26;
    c.save();
    c.fillStyle = "#403039";
    c.globalAlpha = 0.32 * p;
    c.beginPath();
    c.ellipse(
      x - 0.05 * h,
      0.79 * H - 0.018 * h,
      h * wide * (1.35 - 0.35 * p),
      0.036 * h,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.restore();
  }
  // 仲間を、足元を x, y にして置く。回転の軸だけは体の中心
  function doll(name, x, y, h, o = {}) {
    const { r = 0, sx = 1, sy = 1 } = o,
      // 飛行中は高さが変わる。初回にどの時刻を描いても同じになるよう原寸を固定する
      base = 360,
      side = base * 1.5,
      size = h * 1.5,
      e = stamp(name, side, side, "drop-shadow(0 8px 4.8px #3a240055)", () =>
        sprite(name, side / 2, side * 0.88, base),
      );
    c.save();
    c.translate(x, y - (h * sy) / 2);
    c.rotate(r);
    c.scale(sx, sy);
    put(e, -size / 2, -size * 0.88 + h / 2, size, size);
    c.restore();
  }
  // 空中では加速して降り、着地音の瞬間に接地。反動で伸びた瞬間にランプが光る
  function drop(name, x, h, t, turn) {
    const y = 0.79 * H,
      u = seg(t, 0, LAND),
      p = u * (0.62 + 0.38 * u);
    ground(name, x, h, p);
    if (t < LAND) {
      // ハトは右上から斜めに入る。ぬいぐるみは自分の中心で一回転する
      const bird = name === "c-hato";
      const dx = bird
        ? W * 0.14 * (1 - u) ** 2
        : name === "c-usagi"
          ? -62 * (1 - eio(u))
          : 0;
      return doll(name, x + dx, lerp(bird ? 0.425 * H : 0.34 * h, y, p), h, {
        r: turn * (1 - eio(u)),
      });
    }
    const [sx, sy] = keys(seg(t, LAND, 180), [
      [0, 1, 1],
      [0.2, 1.12, 0.8],
      [0.5, 0.96, 1.08],
      [1, 1, 1],
    ]);
    doll(name, x, y, h, {
      sx,
      sy: sy * breath(t - LAND - 180),
    });
  }
  function standing(name, x, h, t, phase) {
    ground(name, x, h);
    doll(name, x, 0.79 * H, h, {
      sy: breath(t, phase),
    });
  }
  const kuma = (t) => standing("c-kuma", 0.135 * W, 0.37 * H, t, 0);
  const usagi = (t) => standing("c-usagi", 0.305 * W, 0.4 * H, t, 1.3);
  // 色つきの煙。左右にまんべんなく散らす。t は煙が出てからの時間
  function puff(t, seed, x, y, cols, n, size, spread, up) {
    if (t < 0 || t > 1150) return;
    for (let i = 0; i < n; i++) {
      const k = seed + i * 6,
        p = settle(seg(t, 0, lerp(650, 1150, hs(k)))),
        dx = lerp(-spread, spread, (i + hs(k + 1)) / n),
        dy = lerp(-up, up * 0.15, hs(k + 2)),
        w = lerp(0.6, 1.2, hs(k + 3)) * size,
        [a, go, z] = keys(p, [
          [0, 0, 0, 0.3],
          [0.3, 0.95, 0.6, 1],
          [1, 0, 1, 1.5],
        ]);
      if (a <= 0) continue;
      const col = cols[i % cols.length],
        e = bake("煙" + col, 128, 128, (q) => {
          const g = q.createRadialGradient(64, 64, 0, 64, 64, 64);
          g.addColorStop(0, col);
          g.addColorStop(0.42, col);
          g.addColorStop(1, col + "00");
          q.fillStyle = g;
          q.fillRect(0, 0, 128, 128);
        });
      c.globalAlpha = a;
      put(
        e,
        x + dx * go - (w * z) / 2,
        y + dy * go - (w * z) / 2,
        w * z,
        w * z,
      );
    }
    c.globalAlpha = 1;
  }
  // 着地の砂煙。仲間の色と砂の色を混ぜる
  const dust = (t, seed, x, col) =>
    puff(t - LAND, seed, x, 0.78 * H, [col, SAND], 12, 112, 144, 45);
  // 五色の紙吹雪。落ちきったあとは半分の枚数だけが降り直し、次のレバーまで続く
  function shower(t) {
    for (let i = 0; i < 46; i++) {
      const k = 900 + i * 9,
        life = lerp(2000, 3900, hs(k)),
        u = t - hs(k + 1) * 700;
      if (u < 0) continue;
      const lap = Math.floor(u / life);
      if (lap > 0 && i % 2) continue;
      const p = flutter(u / life - lap),
        x = hs(k + 2 + lap * 0.37) * W + lerp(-144, 144, hs(k + 3)) * p,
        y = lerp(-0.12, -0.02, hs(k + 4)) * H + lerp(1020, 1180, hs(k + 5)) * p,
        w = lerp(11, 24, hs(k + 6)),
        h = lerp(14, 30, hs(k + 7));
      // 紙吹雪を目や口に通さない
      const face =
        (x > 732 && x < 865 && y > 190 && y < 330) ||
        (x > 1070 && x < 1220 && y > 200 && y < 350) ||
        (x > 95 && x < 245 && y > 408 && y < 550) ||
        (x > 390 && x < 532 && y > 434 && y < 544) ||
        (x > 1360 && x < 1470 && y > 490 && y < 590);
      c.save();
      if (face) c.globalAlpha = 0.1;
      c.translate(x, y);
      c.rotate(lerp(-12.2, 12.2, hs(k + 8)) * p);
      c.fillStyle = TEAM[i % 5];
      c.fillRect(-w / 2, -h / 2, w, h);
      c.restore();
    }
  }

  /* ---------- 文字の部品 ---------- */
  // 名乗りは下の余白に収める。薄い外縁で背景と、濃い内縁で字同士を分ける
  const INK = {
    [RED]: ["#ff9962", "#ff4933", "#ee2923"],
    [PINK]: ["#ffe4ee", "#ff98c4", "#ff629f"],
    [WHITE]: ["#fff", "#fff", "#cfecff"],
    [GOLD]: ["#fff49f", "#ffdf35", "#ffb01a"],
  };
  function shout(s, col, t, localat, out = 1e9) {
    if (t < localat || t >= out) return;
    const p = settle(seg(t, localat, 220)),
      z =
        lerp(1.22, 1, p) +
        0.01 * Math.sin(Math.max(0, t - localat - 220) * 0.004),
      e = stamp("言葉" + s, W, 220, "drop-shadow(0 8px 0 #0007)", () =>
        title(s.replace("！", " ！"), 790, 52, 109, {
          mid: 1,
          gap: 0.11,
          skew: 0.09,
          fill: INK[col],
          edges: [
            ["#fffaf2", 0.29],
            ["#151936", 0.21],
          ],
        }),
      );
    c.save();
    c.globalAlpha = p * seg(out - t, 0, 80);
    c.translate(W / 2, 793);
    c.scale(z, z);
    put(e, -W / 2, -106);
    c.restore();
  }
  // 先に「五人そろって」。題字は左右を切らずに着地させ、白と紺の縁を残す
  function logo(t, localat2) {
    if (t < localat2) return;
    const top = bake("題字の上", W, 130, () =>
      title("五人そろって", 848, 16, 76, {
        mid: 1,
        gap: 0.15,
        skew: 0.1,
        font: "round",
        fill: "#ffffff",
        edges: [["#151936", 0.24]],
      }),
    );
    const head = eo(seg(t, localat2, 160));
    c.save();
    c.globalAlpha = head;
    put(top, -42 * (1 - head), 498);
    c.restore();
    const p = eo(seg(t, localat2 + 185, 215));
    if (!p) return;
    const main = bake("題字", W, 300, () =>
      title("フタリジャー ！", 800, 39, 181, {
        mid: 1,
        gap: 0.116,
        skew: 0.13,
        fill: [
          "#fffbd8",
          "#ffec67",
          "#ffdf21",
          "#ffc91b",
          "#ffba15",
          "#ff930e",
        ],
        edges: [
          ["#151936", 0.32],
          ["#fffdf6", 0.27],
          ["#bd121f", 0.196],
        ],
        drop: ["#151936", 0, 10],
      }),
    );
    const z = lerp(1.12, 1, p);
    c.save();
    c.globalAlpha = Math.min(1, p * 2);
    c.translate(W / 2, 743);
    c.rotate(-0.032);
    c.scale(z, z);
    put(main, -W / 2, -130);
    c.restore();
  }
  // ナギの顔と吹き出し。x は顔の左端、y は中心。face は表情の一覧（横4×縦3）の番号
  function nagi(s, face, x, y, size, t, localat3, lift = 0) {
    if (t < localat3) return;
    const D = 3.35 * size,
      e = bake("吹き出し" + s, 1120, 300, (q) => {
        const cx = 40 + D / 2,
          cy = 150,
          r = D / 2 - 0.13 * size,
          left = 40 + D + 0.72 * size,
          top = cy - 1.15 * size - lift,
          high = 2.3 * size;
        q.font = font("round", size);
        const wide = q.measureText(s).width + 1.84 * size;
        const disc = (radius, col) => {
          q.fillStyle = col;
          q.beginPath();
          q.arc(cx, cy, radius, 0, 7);
          q.fill();
        };
        const slab = (dy, col) => {
          q.fillStyle = col;
          q.beginPath();
          q.roundRect(left, top + dy, wide, high, size);
          q.fill();
        };
        // 影は一番下の面だけに付ける
        q.shadowColor = "#010616aa";
        q.shadowBlur = 0.5 * size;
        q.shadowOffsetY = 0.12 * size;
        disc(D / 2 + 0.14 * size, "#65c9ff");
        slab(0.14 * size, "#65c9ff");
        q.shadowColor = "transparent";
        disc(D / 2, "#ffffff");
        q.save();
        q.beginPath();
        q.arc(cx, cy, r, 0, 7);
        q.clip();
        const w = 1 / 4.92,
          h = 1 / 3.69;
        crop(
          "faces-n",
          [
            ((face % 4) + 0.5) / 4 - w / 2,
            (Math.floor(face / 4) + 0.5) / 3 - h / 2,
            w,
            h,
          ],
          cx - r,
          cy - r,
          r * 2,
          r * 2,
        );
        q.restore();
        slab(0, "#f2fcff");
        q.beginPath();
        q.moveTo(left - 0.46 * size, cy - lift);
        q.lineTo(left + 0.24 * size, cy - 0.4 * size - lift);
        q.lineTo(left + 0.24 * size, cy + 0.4 * size - lift);
        q.fill();
        q.fillStyle = "#14243f";
        q.fillText(s, left + 0.92 * size, cy + 0.433 * size - lift);
      });
    // 出たあとも、小さく上下に揺れ続ける
    const p = settle(seg(t, localat3, 260)),
      z = lerp(0.94, 1, p),
      bob = 4 * Math.sin(Math.max(0, t - localat3 - 260) * 0.003);
    c.save();
    c.globalAlpha = p;
    c.translate(x + 380, y + 0.6 * size * (1 - p) + bob);
    c.scale(z, z);
    put(e, -420, -150);
    c.restore();
  }
  // 右上の「n/5」の印。そろった人数だけ、その人の色で光る
  function lamps(n, a = 1, lift = 0) {
    const e = bake("印" + n, 560, 170, (q) => {
      const wide = 472,
        high = 85,
        x = 44,
        y = 42;
      q.fillStyle = "#ffffff";
      q.beginPath();
      q.roundRect(x - 4, y - 4, wide + 8, high + 8, 47);
      q.roundRect(x, y, wide, high, 43);
      q.fill("evenodd");
      q.fillStyle = "#0d1a3cc9";
      q.beginPath();
      q.roundRect(x, y, wide, high, 43);
      q.fill();
      TEAM.forEach((col, i) => {
        const on = i < n,
          cx = x + 50.4 + i * 64,
          cy = y + high / 2,
          g = q.createRadialGradient(cx - 7, cy - 10, 0, cx - 7, cy - 10, 21);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(1, col);
        q.save();
        q.fillStyle = on ? g : "#33415f";
        q.shadowColor = on ? col : "transparent";
        q.shadowBlur = 22;
        q.beginPath();
        q.arc(cx, cy, 24.8, 0, 7);
        q.fill();
        q.restore();
        q.strokeStyle = on ? "#ffffff" : "#8593b3";
        q.lineWidth = 4.8;
        q.beginPath();
        q.arc(cx, cy, 22.4, 0, 7);
        q.stroke();
      });
      q.font = font("round", 52.8);
      q.textAlign = "right";
      q.fillStyle = "#ffffff";
      q.fillText(n + "/5", x + wide - 25.6, y + high / 2 + 23);
    });
    c.globalAlpha = a;
    put(e, 1561.6 - 472 - 44, 38.4 - 42 - 142 * lift);
    c.globalAlpha = 1;
  }
  // 降りてくる仲間は、着地した瞬間に人数へ加わる
  function count(t, before, lift = 0) {
    lamps(t < LAND ? before : before + 1, 1, lift);
    const p = seg(t, LAND, 300);
    if (p > 0 && p < 1) {
      const a = seg(t, LAND, GLINT - LAND) * (1 - seg(t, GLINT, 210));
      c.save();
      glow(1140 + before * 64, 81, 30 + p * 68, "255,251,215", 0.93 * a);
      c.restore();
    }
  }

  /* ---------- 1G：五人そろって……と名乗るのに、二人しかいない ---------- */
  S.pose = {
    tr: "bands",
    bands: TEAM,
    bgm: [
      "sentai-a",
      {
        at: 760,
        fade: 0.05,
      },
    ],
    done: 2010,
    enter(a) {
      a(0, "pose");
      a(1660, () => duck(0.52, 0.09));
      a(1750, "mokugyo");
      a(2120, () => duck(1, 0.26));
    },
    draw(t) {
      world(lerp(1, 1.02, settle(seg(t, 340, 900))), 0, 0, () => pic("s-base"));
      if (t >= 720) lamps(2, settle(seg(t, 720, 240)));
      shout("五人そろって……！", RED, t, 760, 1750);
      nagi("二人しか、いないよ。", 8, 48, 752, 68, t, 1750);
      nextTag(t);
    },
  };

  /* ---------- 2G：レバーでピンクのくまが降ってくる ---------- */
  // 同じ採石場の続きなので、絵は切り替えず、くまだけが加わる
  S.kuma = {
    tr: "cut",
    done: 1920,
    enter(a) {
      a(0, "flap");
      a(LAND, "landKuma");
    },
    draw(t) {
      world(1.02, 0, thud(t), () => {
        pic("s-base");
        drop("c-kuma", 0.135 * W, 0.37 * H, t, -Math.PI * 2);
        dust(t, 100, 0.135 * W, PINK);
      });
      count(t, 2);
      shout("ピンク、くま！", PINK, t, GLINT, 1700);
      shout("あと二人……！", RED, t, 1700);
      nextTag(t);
    },
  };

  /* ---------- 3G：レバーで白いうさぎ。ハトは一度通り過ぎる ---------- */
  // ハトは二人の頭上を横切る。左でこちらへ向きを変えてから右上へ去る
  function fly(t) {
    if (t < FLY_IN || t >= FLY_END) return;
    const inward = t < TURN;
    const u = inward
      ? (TURN - t) / (TURN - FLY_IN)
      : (t - TURN) / (FLY_END - TURN);
    const x = 0.154 + 0.96 * (u - 0.086 * Math.sin(u * Math.PI));
    const near = 1 - eio(seg(u, 0.015, 0.21));
    const y =
      0.179 +
      0.158 * near +
      0.006 * Math.sin(((t - FLY_IN) * 2 * Math.PI) / 260);
    const h = (0.151 + 0.07 * near) * H;
    const front = 1 - eio(seg(Math.abs(t - TURN), 35, 48));
    const r = clamp((t - TURN) / 110, -1, 1) * near * 0.14;
    c.save();
    if (front < 1) {
      c.globalAlpha = 1 - front;
      doll("c-fly", x * W, y * H, h, {
        sx: inward ? 1 : -1,
        r,
      });
    }
    if (front > 0) {
      c.globalAlpha = front;
      doll("c-hato", x * W, y * H, h, {
        r,
      });
    }
    c.restore();
  }
  more({
    ...kit,
    RED,
    BLUE,
    PINK,
    WHITE,
    GOLD,
    LAND,
    GLINT,
    PIGEON_X,
    PIGEON_H,
    FLY_IN,
    TURN,
    FLY_END,
    settle,
    keys,
    thud,
    world,
    drop,
    standing,
    kuma,
    usagi,
    puff,
    dust,
    shower,
    shout,
    logo,
    nagi,
    lamps,
    count,
    fly,
  });
}
