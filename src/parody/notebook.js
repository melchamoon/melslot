import more from "./notebook-1.js";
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
    eio,
    hs,
    font,
    glow,
    lit,
    tint,
    embers,
    burst,
    pic,
    at,
    push,
    jolt,
    sprite,
    bake,
    put,
    sub,
    tate,
    title,
    nextTag,
  } = kit;
  // 25 メルノート。画面の言葉、時計の針、ノートに書かれる字は、すべてここで描く
  const RED = "255,70,50",
    BLUE = "70,130,255",
    GOLD = "255,190,80",
    INK = "#17131c",
    P2 = Math.PI * 2;
  // 揺れで絵の端が画面の内側に入らないように、ずらす量を余白までに抑える
  const pan = (k, s, fx, fy, dx = 0, dy = 0) => {
    const [x0, y0] = at(k, s, fx, fy, 0, 0),
      [x1, y1] = at(k, s, fx, fy, 1, 1);
    const X = clamp(dx, W - x1, -x0),
      Y = clamp(dy, H - y1, -y0);
    pic(k, s, fx, fy, X, Y);
    return [X, Y];
  };
  // 左右から赤と青のぼんやりした光を足す（人物の縁を染める）
  const duel = (a = 1, l = 0.2, r = 0.2) =>
    tint("rgba(" + RED + "," + l * a + ")", "rgba(" + BLUE + "," + r * a + ")");
  // ペン先から散る火花。明るい紙の上でも見えるように、重ね塗りの光で描く
  const sparks = (t, x, y, n, seed, cols, far = 230, size = 15) => {
    for (let i = 0; i < n; i++) {
      const L = 260 + hs(seed + i) * 260,
        p = (t / L + hs(seed + i + 40)) % 1,
        k = Math.floor(t / L + hs(seed + i + 40)),
        an = hs(seed + i * 3 + k * 7) * P2,
        q = eo(p) * far * (0.35 + hs(seed + i + k) * 0.75);
      glow(
        x + Math.cos(an) * q,
        y + Math.sin(an) * q * 0.8 + p * p * 90,
        size * (0.5 + hs(seed + i + 9)) * (1 - p * 0.55),
        cols[i % cols.length],
        (1 - p) * 0.95,
      );
    }
  };
  // 一筆の軌跡に沿った光の粒
  const arc = (t, at0, pts, col, n = 34, size = 34) => {
    const p = seg(t, at0, 190),
      f = 1 - seg(t, at0 + 170, 620);
    if (p <= 0 || f <= 0) return;
    lit(() => {
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        if (u > p) break;
        const a = (1 - u) ** 2,
          b = 2 * u * (1 - u),
          d = u * u,
          x = a * pts[0] + b * pts[2] + d * pts[4],
          y = a * pts[1] + b * pts[3] + d * pts[5];
        glow(
          x + (hs(i) - 0.5) * 26 * (1 - f),
          y + (hs(i + 5) - 0.5) * 26 + (1 - f) * 60 * hs(i + 2),
          size * (0.45 + u * 0.9) * (0.6 + f * 0.5),
          i % 3 ? col : "255,240,210",
          f * (0.25 + u * 0.6),
        );
      }
    });
  };

  /* ---- 1G 窓の外を落ちていくノート ---- */
  S.fall = {
    tr: "soft",
    bgm: [
      "theme",
      {
        at: 0,
        fade: 0.03,
      },
    ],
    done: 1500,
    enter(a) {
      a(0, "fall");
    },
    draw(t) {
      const s = push(t, 1.02, 1.1, 2400),
        fx = 0.62,
        fy = 0.42;
      pic("class", s, fx, fy);
      // 窓ガラスの内側だけに描き、ノートが窓枠の向こう（外）を落ちるように見せる
      const g = PT.panes.map((localq) =>
          localq.map(([u, v]) => at("class", s, fx, fy, u, v)),
        ),
        q = g[0],
        top = -60,
        bot = q[2][1],
        mid = (q[0][0] + q[1][0]) / 2;
      c.save();
      c.beginPath();
      g.forEach((localq2) => {
        localq2.forEach(([x, localy], i) =>
          i ? c.lineTo(x, localy) : c.moveTo(x, localy),
        );
        c.closePath();
      });
      c.clip();
      // 速く入り、窓のまん中でゆっくりになり、速く抜ける
      const p = seg(t, -190, 1500),
        e = p + 0.125 * Math.sin(P2 * p),
        y = lerp(top - 30, bot + 110, e),
        w = Math.sin(t * 0.024);
      sprite("note", mid - 4 + Math.sin(t * 0.0042) * 28, y, 112, {
        ay: 0.5,
        r: -0.35 + 0.75 * p + w * 0.05,
        sx: 0.9 + 0.12 * Math.sin(t * 0.031),
        sy: 0.94 + 0.1 * w,
      });
      c.restore();
      embers(t, 14, ["255,236,190", "255,255,255"], -0.6);
      nextTag(t, { y: 50 });
    },
  };
  // 2G 拾って開く
  S.pick = {
    tr: "whipD",
    len: 1700,
    enter(a) {
      a(90, "land");
      a(495, "hit", 0.65);
    },
    draw(t) {
      const [x, y] = jolt(t - 110, 16, 420),
        s = push(t, 1.022, 1.062, 3200);
      pan("pick", s, 0.42, 0.5, x, y);
      burst(
        t - 110,
        ...at("pick", s, 0.42, 0.5, PT.note.u, PT.note.v).slice(0, 2),
        900,
        ["214,240,170", "255,250,225"],
        34,
        460,
        20,
      );
      embers(t, 14, ["255,230,170", "255,255,255"], 0.6);
      // 右列を読んだところで、短い打音とともに左列へ移る。
      const style = {
        size: 86,
        weight: 900,
        ew: 0.19,
        step: 34,
      };
      tate("この", t, {
        ...style,
        x: 1435,
        y: 76,
        at: 175,
      });
      tate("ノートに", t, {
        ...style,
        x: 1435,
        y: 290,
        at: 280,
      });
      tate("書いた", t, {
        ...style,
        x: 1300,
        y: 76,
        at: 495,
      });
      tate("ことは……", t, {
        ...style,
        x: 1300,
        y: 382,
        at: 635,
      });
    },
  };
  S.open = {
    tr: "zoom",
    done: 950,
    enter(a) {
      a(0, "omen");
    },
    draw(t) {
      const [x, y] = jolt(t, 20, 560),
        s = push(t, 1.03, 1.15, 3600);
      pan("open", s, 0.46, 0.42, x, y);
      duel(0.5 + 0.16 * Math.sin(t * 0.0024), 0.14, 0.14);
      lit(() =>
        glow(
          W * 0.4,
          H * 1.06,
          420 + 24 * Math.sin(t * 0.003),
          "255,250,230",
          0.2,
        ),
      );
      embers(t, 30, ["255,120,90", "130,170,255", "255,240,220"]);
      title("かならず 起こる！？", W / 2, 660, 137, {
        t: t - 150,
        font: "serif",
        weight: 900,
        step: 31,
        from: 1.12,
        d: 180,
        mid: 1,
        fill: ["#ffffff", "#fff8ef", "#ffddd8"],
        edges: [
          ["#270f1a", 0.23],
          ["#9c0c20", 0.12],
        ],
        gap: 0.105,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* ---- 3G 名前を書く ---- */
  // 3Gと5Gの同じ位置に「16時40分」。数字は2桁ずつ縦中横にし、時と分の間を少し空ける。
  function deadline(t, mark, step = 0) {
    const parts = [
      ["16", 184, 168, 0],
      ["時", 184, 316, 1],
      ["40", 184, 498, 2],
      ["分", 184, 646, 3],
      [mark, 269, 715, 3],
    ];
    c.save();
    c.lineJoin = "round";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.strokeStyle = "#590e20";
    c.lineWidth = 21;
    for (const pass of ["outline", "face"]) {
      for (const [word, x, y, order] of parts) {
        c.globalAlpha = seg(t, order * step, 110);
        const numeric = word.length === 2;
        c.font = font("serif", numeric ? 146 : 126, 900);
        if (pass === "outline") c.strokeText(word, x, y);
        else {
          c.fillStyle = numeric ? "#fff3cd" : "#fff";
          c.fillText(word, x, y);
        }
      }
    }
    c.restore();
  }
  const SLASH = 200; // slashの低い一打
  S.pen = {
    tr: "flash",
    len: 1050,
    enter(a) {
      a(0, "slash");
    },
    draw(t) {
      const shake = jolt(t - SLASH, 22, 460),
        s = push(t, 1.03, 1.12, 2200),
        fx = 0.6,
        fy = 0.4;
      const [x, y] = pan("pen", s, fx, fy, ...shake);
      duel(0.8, 0.2, 0.16);
      const [tx, ty] = at("pen", s, fx, fy, PT.tip.u, PT.tip.v);
      arc(
        t,
        SLASH - 190,
        [W * 0.34, H * 0.98, W * 0.98, H * 0.8, tx + x, ty + y],
        GOLD,
      );
      sparks(
        t,
        tx + x,
        ty + y,
        22,
        3,
        ["255,170,60", "255,235,170", "255,110,60"],
        260,
      );
      embers(t, 18, ["255,130,80", "140,175,255"]);
      deadline(t - SLASH, "、", 77);
    },
  };

  // ノートの紙。罫線と、左右の赤と青の光
  const LINES = ["ナギが ポテチを", "持ってくる……！"],
    CELL = 164,
    FONT = 150,
    X0 = 155,
    YS = [352, 640],
    STEP = 80;
  const paper = () =>
    bake("paper", W + 200, H + 200, (x) => {
      const g = x.createLinearGradient(0, 0, W + 200, 0);
      g.addColorStop(0, "#ffd9cb");
      g.addColorStop(0.34, "#fffaf0");
      g.addColorStop(0.7, "#fbfbff");
      g.addColorStop(1, "#cfdcff");
      x.fillStyle = g;
      x.fillRect(0, 0, W + 200, H + 200);
      x.strokeStyle = "rgba(92,110,160,.42)";
      x.lineWidth = 4;
      for (let y = 96; y < H + 200; y += 96) {
        x.beginPath();
        x.moveTo(0, y);
        x.lineTo(W + 200, y);
        x.stroke();
      }
      x.strokeStyle = "rgba(200,70,80,.5)";
      x.lineWidth = 5;
      x.beginPath();
      x.moveTo(168, 0);
      x.lineTo(168, H + 200);
      x.stroke();
      for (let i = 0; i < 900; i++) {
        x.fillStyle = "rgba(120,100,90," + (0.03 + hs(i) * 0.05) + ")";
        x.fillRect(
          hs(i + 7) * (W + 200),
          hs(i + 11) * (H + 200),
          1 + hs(i + 3) * 3,
          1 + hs(i + 5) * 2,
        );
      }
    });
  // 分かち書きの空きは、半字ぶんにする
  const cells = LINES.flatMap((l, j) => {
      let x = X0 + 26;
      return Array.from(l).map((ch) => {
        const w = ch === " " ? CELL * 0.5 : CELL,
          q = {
            ch,
            x: x + w / 2,
            y: YS[j],
          };
        x += w;
        return q;
      });
    }).filter((q) => q.ch !== " "),
    LINE_BREAK = cells.findIndex((q) => q.y === YS[1]),
    // writeには80ms刻みで17打ある。15文字に加え、改行の2打はペンを浮かせて行頭へ運ぶ。
    RETURN = 2,
    WRITE = (cells.length + RETURN) * STEP;
  S.page = {
    tr: "whip",
    len: 1560,
    enter(a) {
      a(0, "write");
    },
    draw(t) {
      const z = push(t, 1.02, 1.09, 2600),
        beat = t / STEP,
        travel = seg(beat, LINE_BREAK, RETURN),
        returning = beat >= LINE_BREAK && travel < 1,
        n = returning ? LINE_BREAK : beat - travel * RETURN,
        i = Math.min(cells.length - 1, Math.floor(n)),
        u = clamp(n - i),
        q = cells[i],
        end = seg(t, WRITE, 160),
        shake = (1 - end) * 5;
      c.translate(W / 2, H / 2);
      c.rotate(-0.045);
      c.scale(z * 1.05, z * 1.05);
      c.translate(
        -W / 2 + Math.sin(t * 0.09) * shake,
        -H / 2 + Math.cos(t * 0.11) * shake,
      );
      put(paper(), -100, -100);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = font("serif", FONT, 900);
      // 1字ずつ、左上から右下へ書かれていく。書いた直後の字は、赤く熱を持つ
      cells.forEach((g, k) => {
        const p = clamp(n - k);
        if (p <= 0) return;
        const hot =
          1 - seg(t, (k + 1 + (k < LINE_BREAK ? 0 : RETURN)) * STEP, 420);
        c.save();
        if (p < 1) {
          c.beginPath();
          c.moveTo(g.x - CELL, g.y - CELL);
          const d = CELL * 2.4 * p;
          c.lineTo(g.x - CELL + d * 1.7, g.y - CELL);
          c.lineTo(g.x - CELL, g.y - CELL + d * 1.7);
          c.closePath();
          c.clip();
        }
        c.fillStyle = INK;
        c.fillText(g.ch, g.x, g.y);
        if (hot > 0) {
          c.globalAlpha = hot * 0.85;
          c.fillStyle = "#e0242c";
          c.fillText(g.ch, g.x, g.y);
        }
        c.restore();
      });
      // ペン先：字の中を細かく往復する
      const lift = Math.sin(Math.PI * travel),
        contact = (1 - lift) * (1 - end),
        last = cells[LINE_BREAK - 1],
        nx =
          (returning
            ? lerp(last.x + 54, q.x - 52, eio(travel))
            : q.x + lerp(-52, 54, u)) +
          Math.sin(t * 0.12) * 20 +
          end * 190,
        ny =
          (returning
            ? lerp(last.y + 52, q.y - 50, travel) - lift * 50
            : q.y + lerp(-50, 52, u)) +
          Math.cos(t * 0.15) * 22 -
          end * 150;
      for (let k = 0; k < 3; k++)
        glow(
          nx,
          ny,
          150 - k * 42,
          k ? "255,170,70" : "255,90,50",
          0.3 * contact,
        );
      sparks(
        t,
        nx,
        ny,
        Math.round(34 * contact),
        11,
        ["255,140,40", "255,70,40", "255,200,90"],
        250,
        16,
      );
      sprite("hand", nx, ny, 980, {
        ax: PT.nib.x,
        ay: PT.nib.y,
        r: 0.045 + Math.sin(t * 0.05) * 0.02 * (1 - end),
      });
    },
  };
  const FINISH = 100; // strokeのペン先の音に続く打撃
  S.pen2 = {
    tr: "flash",
    done: 950,
    enter(a) {
      a(0, "stroke");
    },
    draw(t) {
      const s = push(t, 1.026, 1.068, 3400),
        fx = 0.52,
        fy = 0.465;
      const [x, y] = pan("pen2", s, fx, fy, ...jolt(t - FINISH, 22, 520));
      duel(0.7 + 0.15 * Math.sin(t * 0.0022), 0.14, 0.22);
      const [nx, ny] = at("pen2", s, fx, fy, PT.nib2.u, PT.nib2.v);
      burst(
        t - FINISH,
        nx + x,
        ny + y,
        900,
        ["255,200,90", "255,120,60", "170,200,255"],
        60,
        900,
        24,
      );
      sparks(
        t,
        nx + x,
        ny + y,
        20,
        5,
        ["255,180,70", "255,240,190", "150,185,255"],
        210,
      );
      embers(t, 30, ["255,150,90", "130,170,255", "255,240,220"]);
      // ペンと接点が見えるように、手と反対の側で改行する。
      sub("ナギが ポテチを\n持ってくる……！", t, {
        at: 195,
        x: 1110,
        size: 102,
        y: 834,
        edge: "#620d20",
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* ---- 4G 16時39分 ---- */
  // 文字盤。1〜12だけの普通の掛け時計。目盛りと数字は乗算で重ね、絵の光と影をそのまま残す
  const dial = () =>
    bake("dial", 900, 900, (x) => {
      x.translate(450, 450);
      x.strokeStyle = x.fillStyle = "#2b2630";
      for (let i = 0; i < 60; i++) {
        x.save();
        x.rotate((i / 60) * P2);
        x.lineWidth = i % 5 ? 4 : 12;
        x.beginPath();
        x.moveTo(0, -420);
        x.lineTo(0, i % 5 ? -402 : -382);
        x.stroke();
        x.restore();
      }
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.font = font("sans", 84, 700);
      for (let i = 1; i <= 12; i++) {
        const a = (i / 12) * P2;
        x.fillText(String(i), Math.sin(a) * 322, -Math.cos(a) * 322 + 4);
      }
    });
  // 針。根元から先へ細くなり、角は丸い。長針は分の目盛りまで届く
  const needle = (ang, len, w, tip, localback, col) => {
    c.save();
    c.rotate(ang);
    c.beginPath();
    c.moveTo(-w * 0.36, localback);
    c.lineTo(-w / 2, 0);
    c.lineTo(-tip / 2, -len);
    c.lineTo(tip / 2, -len);
    c.lineTo(w / 2, 0);
    c.lineTo(w * 0.36, localback);
    c.closePath();
    c.fillStyle = c.strokeStyle = col;
    c.lineJoin = "round";
    c.lineWidth = 5;
    c.fill();
    c.stroke();
    c.restore();
  };
  const TICKS = [180, 1180];
  more({
    ...kit,
    INK,
    P2,
    pan,
    duel,
    arc,
    deadline,
    dial,
    needle,
    TICKS,
  });
}
