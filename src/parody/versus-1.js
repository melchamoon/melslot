import more from "./versus-2.js";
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
    wash,
    jolt,
    sprite,
    pix,
    bake,
    put,
    nextTag,
    N,
    q,
    SZ,
    MEL,
    RED,
    DARK,
    fig,
    disc,
    portrait,
    big,
  } = kit;

  // 舞台。格納庫の時計だけはコードで針を描き、ゲームごとに門限の時刻へ近づける
  function stage(g, x = 0, y = 0) {
    pix("stage", W / 2 + q(x), H + 16 + q(y), N);
    const k = PT.clock,
      m = [0, 0, 40, 48, 56][g];
    if (k) {
      const cx = q(k.x + q(x)),
        cy = q(k.y + q(y)),
        dot = (i, j, col) => {
          c.fillStyle = col;
          c.fillRect(cx + i * N, cy + j * N, N, N);
        },
        // 針は、太さの分だけ平行に並べた1ドットの線で描く
        hand = (a, l, s, col) => {
          for (let i = -2; i <= l; i += 0.5)
            for (let b = 0; b < s; b++)
              for (let d = 0; d < s; d++)
                dot(
                  Math.round(Math.sin(a) * i) + b,
                  Math.round(-Math.cos(a) * i) + d,
                  col,
                );
        };
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6,
          l = i % 3 ? 1 : 3;
        for (let j = 0; j < l; j++) {
          const X = Math.round(Math.sin(a) * (k.r - 3 - j)),
            Y = Math.round(-Math.cos(a) * (k.r - 2 - j));
          dot(X, Y, i % 3 ? "#8a8298" : DARK);
          if (l > 1) dot(X + (i % 6 ? 0 : 1), Y + (i % 6 ? 1 : 0), DARK);
        }
      }
      hand(((5 + m / 60) * Math.PI) / 6, k.r * 0.5, 3, DARK);
      hand((m * Math.PI) / 30, k.r * 0.74, 2, DARK);
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) dot(i, j, "#d8262e");
    }
    if (g > 2) wash("#ffd6a0", g === 3 ? 0.1 : 0.2);
  }
  // 体力と残り時間。減った分は中央に近い側から消える。帯は5段の色で塗り、枠の角を1ドット落とす
  const plate = (x, y, w, h, col) => {
    c.fillStyle = col;
    c.fillRect(x + N, y, w - N * 2, h);
    c.fillRect(x, y + N, w, h - N * 2);
  };
  const BAR = [
      "#fffbd0",
      "#ffe94a",
      "#ffe94a",
      "#ffd028",
      "#ffd028",
      "#ffab1e",
      "#ffab1e",
      "#e07a14",
    ],
    LOST = [
      "#7a1424",
      "#a81c2c",
      "#c4242e",
      "#c4242e",
      "#c4242e",
      "#c4242e",
      "#b01e2c",
      "#8c1826",
    ];
  function bar(x, y, w, v, localghost, flip) {
    plate(x - 12, y - 12, w + 24, 56, DARK);
    plate(x - 8, y - 8, w + 16, 48, "#ffffff");
    c.fillStyle = "#b9c0d8";
    c.fillRect(x - 4, y + 32, w + 8, 4);
    c.fillStyle = DARK;
    c.fillRect(x - 4, y - 4, w + 8, 36 + 4);
    const run = (localv, f) => {
      const locall = q(w * clamp(localv));
      if (locall)
        for (let j = 0; j < 8; j++) {
          c.fillStyle = f(j);
          c.fillRect(flip ? x + w - locall : x, y + j * N, locall, N);
        }
      return locall;
    };
    run(1, (j) => LOST[j]);
    run(localghost, () => "#ffffff");
    const l = run(v, (j) => BAR[j]);
    // 減った端に、1ドットの濃い区切り
    if (l && l < w) {
      c.fillStyle = "#7a3408";
      c.fillRect(flip ? x + w - l : x + l - N, y, N, 32);
    }
  }
  function hud(t, o = {}) {
    const { n = 1, m = 1, gn = n, gm = m, time = 99 } = o;
    c.save();
    // 技名の行と触れないよう、ゲージまわり全体を7ドット上げる
    c.translate(0, -28);
    bar(100, 56, 612, n, gn, true);
    bar(888, 56, 612, m, gm, false);
    plate(716, 40, 168, 72, DARK);
    plate(720, 44, 160, 64, "#ffffff");
    plate(724, 48, 152, 56, "#c41f2e");
    c.fillStyle = "#ee4a44";
    c.fillRect(728, 52, 144, 4);
    c.fillStyle = "#8c1424";
    c.fillRect(728, 96, 144, 4);
    big("K.O.", W / 2, 56, 1, 1e6, {
      mid: 1,
      h: 10,
      cols: ["#ffffff", "#fff3a0", "#ffd83c"],
      edge: "#4a0c1a",
      rim: "",
    });
    big(String(Math.max(10, time)).padStart(2, "0"), W / 2, 120, 1, 1e6, {
      mid: 1,
      h: 15,
      cols: ["#ffffff", "#ffffff", "#dfe8ff", "#b7c8f4"],
      rim: "",
      thick: 1,
    });
    plate(88, 112, 88, 56, DARK);
    plate(92, 116, 80, 48, "#c41f2e");
    big("1P", 104, 120, 1, 1e6, {
      h: 10,
      cols: ["#ffffff", "#fff3a0"],
      edge: "#4a0c1a",
      rim: "",
    });
    const name = {
      cols: ["#ffffff", "#fff6c8", "#ffe27a"],
      rim: "",
      thick: 1,
    };
    big("ナギ", 192, 120, 1, 1e6, name);
    big("メル", 1504, 120, 1, 1e6, {
      ...name,
      right: 1,
    });
    c.restore();
  }
  const clockOf = (base, t, from = 0) =>
    base - Math.min(8, Math.max(0, Math.floor((t - from) / 1000)));
  // 飛び道具。玉は炎の尾が波打つ2コマ、刃は4方向の回転
  const ball = (x, y, t) =>
    fig(Math.floor(t / 70) % 2 ? "ball2" : "ball", x, y, {
      ax: 0.3,
      ay: 0.5,
    });
  const boom = (x, y, t) =>
    fig("boom", x, y, {
      ax: 0.5,
      ay: 0.5,
      r: ((Math.floor(t / 60) % 4) * Math.PI) / 2,
    });
  // 当たりの光。弾ける、広がる、散るの3コマ。大きい当たりは大きい絵を使う
  const pop = (t, x, y, k = "hit", d = 150) => {
    if (t >= 0 && t < d)
      fig(k + (t < d * 0.25 ? 0 : t < d * 0.68 ? 1 : 2), x, y, {
        ax: 0.5,
        ay: 0.5,
      });
  };
  // ためている気。渦の筋が回る玉を、半径のドット数で描く
  const orb = (x, y, r, t) => {
    const f = Math.floor(t / 60) % 6,
      e = bake("玉" + r + "/" + f, 40, 40, (localx) => {
        for (let j = -r - 1; j <= r + 1; j++)
          for (let i = -r - 1; i <= r + 1; i++) {
            const d = Math.hypot(i, j) / r,
              s = Math.sin(Math.atan2(j, i) * 3 + d * 5 - (f * Math.PI) / 3);
            if (d > 1 + 1 / r) continue;
            localx.fillStyle =
              d > 1
                ? "#1b2266"
                : d < 0.42
                  ? "#ffffff"
                  : d < 0.66
                    ? s > 0.2
                      ? "#ffffff"
                      : "#72f0ff"
                    : d < 0.86
                      ? s > 0.5
                        ? "#c8fbff"
                        : "#3cb8f4"
                      : "#2f78dc";
            localx.fillRect(20 + i, 20 + j, 1, 1);
          }
      });
    c.save();
    c.imageSmoothingEnabled = false;
    c.drawImage(e, q(x) - 20 * N, q(y) - 20 * N, 40 * N, 40 * N);
    c.restore();
  };
  // 1色の市松にした絵。残像と、地図に落ちる飛行機の影に使う
  const ghost = (k, x, y, col, thin = false, ay = 1) => {
    const [w, h] = SZ[k],
      e = bake("残像" + k + col + thin, w, h, (g) => {
        g.imageSmoothingEnabled = false;
        sprite(k, w / 2, h, h);
        g.globalCompositeOperation = "source-in";
        g.fillStyle = col;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "source-over";
        for (let b = 0; b < h; b++)
          for (let a = 0; a < w; a++)
            if (thin ? a % 2 || b % 2 : (a + b) % 2) g.clearRect(a, b, 1, 1);
      });
    c.save();
    c.imageSmoothingEnabled = false;
    c.drawImage(e, q(x - (w * N) / 2), q(y - h * N * ay), w * N, h * N);
    c.restore();
  };
  const BLUE = ["#ffffff", "#7be6ff", "#2a86e8"],
    GOLD = ["#ffffff", "#ffe24a", "#f5871e"];
  // 星。目を回したメルの頭の上を、裏表に回りながら巡る。R は半径のドット数
  const star = (x, y, R, turn) => {
    const f = Math.floor(turn) % 6,
      k = [1, 0.85, 0.5, 0.3, 0.5, 0.85][f],
      n = R * 2 + 5,
      e = bake("星" + R + "/" + f, n, n, (g) => {
        const inside = (i, j) => {
            const a = Math.atan2(i / k, -j),
              r = Math.hypot(i / k, j),
              s = Math.PI / 5,
              u = Math.abs(((((a + s) % (2 * s)) + 2 * s) % (2 * s)) - s),
              // 外の角と内の角（半径は約半分）を結ぶ線より内側か
              I = R * 0.52;
            return (
              r *
                (Math.cos(u) * I * Math.sin(s) +
                  Math.sin(u) * (R - I * Math.cos(s))) <=
              R * I * Math.sin(s)
            );
          },
          M = R + 2;
        const localnear = (i, j) =>
          inside(i, j) || (k < 0.2 && i === 0 && Math.abs(j) < R * 0.8);
        for (let j = -M; j <= M; j++)
          for (let i = -M; i <= M; i++) {
            const v = localnear(i, j);
            if (
              !v &&
              !(
                localnear(i - 1, j) ||
                localnear(i + 1, j) ||
                localnear(i, j - 1) ||
                localnear(i, j + 1)
              )
            )
              continue;
            g.fillStyle = !v
              ? "#6b2a10"
              : i + j < -R * 0.45
                ? "#fffbd0"
                : i + j > R * 0.35
                  ? "#ffa01e"
                  : "#ffe24a";
            g.fillRect(M + i, M + j, 1, 1);
          }
      });
    c.save();
    c.imageSmoothingEnabled = false;
    c.drawImage(e, q(x - (n * N) / 2), q(y - (n * N) / 2), n * N, n * N);
    c.restore();
  };
  const stars = (t, x, y, r, front, R = 5) => {
    for (let i = 0; i < 4; i++) {
      const a = t / 420 + (i * Math.PI) / 2,
        f = Math.sin(a) > 0;
      if (f === front)
        star(
          x + Math.cos(a) * r,
          y + Math.sin(a) * r * 0.28,
          R,
          t / 110 + i * 2,
        );
    }
  };

  // NEXT は共通部品のドット絵。1ドット＝6画素（4は小さく、8は画面の下端に詰まって見える）
  const next = (t) =>
    nextTag(t, {
      x: 800,
      dot: 6,
    });

  // 1. 世界地図と飛行機
  S.map = {
    tr: "flash",
    bgm: [
      "theme",
      {
        at: 0,
        fade: 0.05,
      },
    ],
    len: 1950,
    enter(a) {
      a(0, "plane");
    },
    draw(t) {
      pix("map", W / 2, H, N);
      const A = [624, 318],
        B = [1080, 322],
        arrival = 1760,
        p = clamp(t / arrival),
        pos = (localp) => [
          lerp(A[0], B[0], localp),
          lerp(A[1], B[1], localp) - Math.sin(localp * Math.PI) * 110,
        ];
      for (let i = 0; i <= 26; i++) {
        const s = i / 26;
        if (s > p - 0.05) break;
        const [localx2, localy] = pos(s);
        c.fillStyle = "#5a1420";
        c.fillRect(q(localx2) - 8, q(localy) + 44, 16, 16);
        c.fillStyle = i % 2 ? "#fff3d0" : "#ff5a3a";
        c.fillRect(q(localx2) - 4, q(localy) + 48, 8, 8);
      }
      const [x, y] = pos(p),
        Y = y - 52 + (Math.floor(t / 160) % 2) * N;
      ghost("plane", x + 32, Y + 76, "#0c2f78", false, 0.5);
      // 目的地に着いた瞬間に輪が広がる。機影で印を隠さない。
      [A, B].forEach(([localx3, localy2], i) => {
        const k =
            i && p === 1
              ? Math.floor((t - arrival) / 40)
              : Math.floor(t / 110) % 8,
          localY = localy2 + 52;
        if (k < 5) {
          disc(localx3, localY, 5 + k, "#fff3d0");
          disc(localx3, localY, 4 + k, "#1650b8");
        }
        disc(localx3, localY, 5, DARK);
        disc(localx3, localY, 4, "#ffffff");
        disc(localx3, localY, 3, i ? "#2a62e0" : "#e8322a");
        c.fillStyle = "#ffffff";
        c.fillRect(q(localx3) - 8, q(localY) - 8, 4, 4);
      });
      fig("plane", x, Y, {
        ax: 0.5,
        ay: 0.5,
      });
      // 回るプロペラ
      const f = Math.floor(t / 45) % 3,
        px = q(x) + 18 * N,
        py = q(Y) + 9 * N;
      c.fillStyle = DARK;
      c.fillRect(px - N, py - [8, 5, 2][f] * N, N * 3, [17, 11, 5][f] * N);
      c.fillStyle = "#dbe4ec";
      c.fillRect(px, py - [7, 4, 1][f] * N, N, [15, 9, 3][f] * N);
      c.fillStyle = "#ffd83c";
      c.fillRect(px - N, py - N, N * 2, N * 2);
      big("ブーン", W / 2 + 70, 560, 3, t, {
        at: 120,
        step: 110,
        mid: 1,
        cols: MEL,
        wave: 14,
      });
    },
  };
  // 対戦前の二人。左右から滑りこむ
  S.vs = {
    tr: "mosaic",
    done: 1500,
    enter(a) {
      // 左右からの風切り音の200ms後に打音。モザイクがほどける瞬間に合わせる。
      a(280, "versus");
      a(1000, "tap", 1.4);
    },
    draw(t) {
      const bg = (key, a, b) =>
          bake("vs" + key, W / 2 + 160, H, (x) => {
            x.fillStyle = a;
            x.fillRect(0, 0, W / 2 + 160, H);
            x.fillStyle = b;
            for (let j = 0; j < H / N; j++)
              for (let i = -40; i < (W / 2 + 160) / N; i += 40)
                x.fillRect((i + (j % 40)) * N, j * N, 20 * N, N);
          }),
        o = (Math.floor(t / 36) * N) % 160;
      c.save();
      c.beginPath();
      c.rect(0, 0, W / 2, H);
      c.clip();
      put(bg("l", "#4f8df0", "#6aa4fa"), o - 160, 0);
      c.restore();
      c.save();
      c.beginPath();
      c.rect(W / 2, 0, W / 2, H);
      c.clip();
      put(bg("r", "#ff8a5a", "#ffa272"), W / 2 - o, 0);
      c.restore();
      const p = eo(seg(t, 248, 232)),
        [jx, jy] = jolt(t - 480, 14, 360);
      // 火花は二人の後ろに通し、目元には掛けない。
      pop(t - 460, W / 2, 408, "bang", 200);
      portrait("n-vs", 348 - (1 - p) * 760 + q(jx), 900, t, 520);
      portrait("m-vs", 1236 + (1 - p) * 760 + q(jx), 876, t + 260, 520);
      // 左右から入る間も、胸像の下端は名前の帯で受ける。
      const top = 692,
        localbar = top + q((1 - p) * 140);
      [
        ["#2f5fd0", "#5c8cf4", "#1f3f96", 0],
        ["#d8403a", "#ff7a5c", "#94202e", W / 2],
      ].forEach(([a, b, d, x]) => {
        c.fillStyle = a;
        c.fillRect(x, localbar, W / 2, H - localbar);
        c.fillStyle = b;
        c.fillRect(x, localbar + 16, W / 2, 8);
        // 下へ向かって、市松で濃い色に変わる
        put(
          bake("帯" + a, W / 2, H - top, (g) => {
            g.fillStyle = d;
            for (let j = 0; j < (H - top) / N; j++)
              for (let i = 0; i < W / 2 / N; i++)
                if (
                  j > 40 ||
                  (j > 34 && (i + j) % 2) ||
                  (j > 28 && i % 2 && j % 2)
                )
                  g.fillRect(i * N, j * N, N, N);
          }),
          x,
          localbar,
        );
      });
      c.fillStyle = DARK;
      c.fillRect(0, localbar, W, 16);
      c.fillStyle = "#fffaf0";
      c.fillRect(0, localbar + 4, W, 8);
      // 左右の境目
      c.fillStyle = DARK;
      c.fillRect(W / 2 - 8, 0, 16, H);
      c.fillStyle = "#fffaf0";
      c.fillRect(W / 2 - 4, 0, 8, H);
      big("ナギ", 330, 736, 2, t, {
        at: 590,
        step: 60,
        mid: 1,
        cols: ["#ffffff", "#fff6c8", "#ffe27a"],
      });
      big("メル", 1270, 736, 2, t, {
        at: 720,
        step: 60,
        mid: 1,
        cols: ["#ffffff", "#fff6c8", "#ffe27a"],
      });
      big("VS", W / 2, 324 + q(jy), 2, t, {
        at: 480,
        step: 0,
        mid: 1,
        cols: RED,
        h: 42,
      });
      if (t >= 1000) {
        const b = (Math.floor((t - 1000) / 500) % 2) * N;
        plate(40, 36 + b, 152, 112, DARK);
        plate(44, 40 + b, 144, 104, "#fffaf0");
        plate(52, 48 + b, 128, 88, "#c41f2e");
        c.fillStyle = "#ee4a44";
        c.fillRect(56, 52 + b, 120, 8);
        big("1P", 116, 64 + b, 1, 1e6, {
          mid: 1,
          h: 14,
          cols: ["#ffffff", "#fff3a0", "#ffd83c"],
          edge: "#4a0c1a",
          rim: "",
        });
      }
      next(t);
    },
  };
  more({
    ...kit,
    stage,
    plate,
    hud,
    clockOf,
    ball,
    boom,
    pop,
    orb,
    ghost,
    BLUE,
    GOLD,
    stars,
    next,
  });
}
