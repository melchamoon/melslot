import more from "./shinken-1.js";
export default function install(kit) {
  const {
    W,
    H,
    c,
    PT,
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
    burst,
    ring,
    focus,
    pic,
    at,
    bake,
    put,
    title,
    poly,
  } = kit;
  // 5 甘党神拳。台本と、変えてはいけない所は PLAN.md にある
  const HOOK = 13.026; // 戦闘曲で、主旋律が高く伸びる8小節の頭（秒）

  // ばんそうこう7枚。並びは北斗七星
  const DIP = [
    [-1, -0.62],
    [-0.52, -0.44],
    [-0.16, -0.16],
    [0.2, 0.12],
    [0.3, 0.62],
    [0.92, 0.5],
    [0.86, -0.02],
  ];
  // k は絵の名前。demo.json の points に、胸の中心 x・y、大きさ w、傾き r、横幅の縮み sx を書く
  function aids(k, s, fx, fy, dx = 0, dy = 0) {
    const p = PT[k];
    if (!p) return;
    const [x, y, z] = at(k, s, fx, fy, p.x, p.y);
    plasters(x + dx, y + dy, p.w * W * z, p.r, p.sx);
  }
  // (x, y) を中心に、大きさ u で7枚を貼る。切り抜きの人物には直接使う
  function plasters(x, y, u, r = 0, q = 1) {
    DIP.forEach(([a, b], i) => {
      const w = u * 0.4,
        h = w * 0.36,
        X = a * u * q,
        Y = b * 0.8 * u;
      c.save();
      c.translate(
        x + X * Math.cos(r) - Y * Math.sin(r),
        y + X * Math.sin(r) + Y * Math.cos(r),
      );
      c.rotate(r);
      c.scale(q, 1);
      c.rotate([0.5, -0.4, 0.7, -0.2, 0.45, -0.55, 0.3][i]);
      c.fillStyle = "rgba(60,30,20,.35)";
      c.beginPath();
      c.roundRect(-w / 2 + 2, -h / 2 + 4, w, h, h / 2);
      c.fill();
      c.fillStyle = "#e9b483";
      c.strokeStyle = "#4d2a1c";
      c.lineWidth = Math.max(1.5, u * 0.012);
      c.beginPath();
      c.roundRect(-w / 2, -h / 2, w, h, h / 2);
      c.fill();
      c.stroke();
      c.fillStyle = "#d99a66";
      c.fillRect(-w * 0.17, -h / 2, w * 0.34, h);
      c.fillStyle = "#8a5736";
      for (const m of [-0.33, -0.26, 0.26, 0.33])
        for (const n of [-0.18, 0.18]) {
          c.beginPath();
          c.arc(m * w, n * h, Math.max(1, w * 0.016), 0, 7);
          c.fill();
        }
      c.restore();
    });
  }
  // 衝撃の揺れ幅（時間とともに小さくなる）
  const swing = (t, a, d) => (t < 0 ? 0 : a * (1 - clamp(t / d)) ** 2);
  // 一枚絵を揺らして描く。揺れ幅 ax・ay のぶんだけ寄る先をずらし、絵の端が画面の内側に入らないようにする。
  // 返り値は実際に動かした量。絵に重ねる物も同じだけ動かす
  function shaken(k, s, fx, fy, x, y, ax, ay = ax) {
    const [l, u] = at(k, s, fx, fy, 0, 0),
      [r, b] = at(k, s, fx, fy, 1, 1),
      dx = clamp(l, W - (r - l) + ax, -ax) - l + x,
      dy = clamp(u, H - (b - u) + ay, -ay) - u + y;
    pic(k, s, fx, fy, dx, dy);
    return [dx, dy];
  }
  const RED = ["255,70,20", "255,150,50"],
    BLUE = ["40,110,255", "110,200,255"],
    SPARK = ["255,214,120", "255,170,80", "255,255,230"];

  // 台詞は極太の明朝に統一。小さい「ぁ」は「あ」の縮小、同梱の明朝にない「冥」は同じ太さの字を描く。
  const MEI = new Path2D(
    "M12 4L16 10H81L87 4L99 15L93 17L80 26L78 25L81 14H16Q17 30 6 26Q0 22 7 16Q11 12 12 4Z" +
      "M21 20L34 25H66L72 19L84 27L79 31V56L67 59V54H33V56L21 59Z" +
      "M33 29V37H67V29ZM33 41V50H67V41Z" +
      "M43 55Q66 59 54 69H77L85 60L97 70L95 73H5L3 69H48Q47 62 42 57Z" +
      "M30 73L46 81L39 82Q25 93 5 97L4 95Q22 84 30 73ZM58 76Q96 81 90 95Q84 101 78 93Q72 85 57 78Z",
  );
  const GOLD_INK = ["#fffdeb", "#ffe68a", "#ffbe44"];
  // 測った字幅で句読点と連続する感嘆符を詰める。縁と影は、字面を載せる前に行全体に打つ。
  function dialogueLine(text, size, cool, gold) {
    const key = ["台詞", text, size, cool, gold].join("/");
    return bake(key, W, Math.ceil(size * 1.42), (g) => {
      const runs = text.split(/(冥|ぁ|[！？、。 ])/).filter(Boolean);
      let w = 0;
      const letters = runs.map((s) => {
        const small = s === "ぁ",
          narrow = "！？".includes(s);
        g.font = font("serif", small ? size * 0.8 : size, 900);
        const x = w + (small ? size * 0.06 : narrow ? -size * 0.19 : 0);
        w += small
          ? size * 0.86
          : s === "冥"
            ? size
            : narrow
              ? size * 0.62
              : "、。".includes(s)
                ? size * 0.55
                : g.measureText(s).width;
        return {
          s: small ? "あ" : s,
          x,
          face: g.font,
        };
      });
      const h = g.canvas.height;
      if (w + size * 0.36 > W) throw Error("台詞が長すぎます「" + text + "」");
      g.translate((W - w) / 2, h / 2 + size * 0.36);
      g.lineJoin = "round";
      for (const [edge, weight, dy] of [
        ["rgba(10,4,12,.78)", 0.26, 0.057],
        [cool ? "#060d22" : "#20060a", 0.22, 0],
        [cool ? "#14325a" : "#571815", 0.105, 0],
        [null, 0, 0],
      ]) {
        if (edge) {
          g.strokeStyle = edge;
          g.lineWidth = size * weight;
        } else
          g.fillStyle = gold
            ? grad(g, -size * 0.85, size * 0.12, GOLD_INK)
            : "#fffef6";
        for (const { s, x, face } of letters) {
          const y = dy * size;
          if (s === "冥") {
            g.save();
            g.translate(x, y - size * 0.87);
            g.scale(size / 100, size / 100);
            g.lineWidth = 100 * weight;
            if (edge) g.stroke(MEI);
            else g.fill(MEI, "evenodd");
            g.restore();
          } else {
            g.font = face;
            if (edge) g.strokeText(s, x, y);
            else g.fillText(s, x, y);
          }
        }
      }
    });
  }
  function say(
    text,
    t,
    {
      at: localat = 0,
      out = Infinity,
      size = 82,
      y = 785,
      cool = false,
      accent = false,
      delay = 0,
    } = {},
  ) {
    const lines = text.split("\n");
    lines.forEach((s, i) => {
      const p = seg(t, localat + delay * i, 128);
      if (!p || t >= out + 105) return;
      const line = dialogueLine(
        s,
        size,
        cool,
        accent && i === lines.length - 1,
      );
      const top = Math.round(
        y -
          (lines.length - 1 - i) * size * 1.23 -
          line.height / 2 +
          0.19 * size * (1 - eo(p)),
      );
      if (top < 0 || top + line.height > H)
        throw Error("台詞が画面外です「" + s + "」");
      c.save();
      c.globalAlpha = Math.min(1, p * 1.6) * (1 - seg(t, out, 105));
      put(line, 0, top);
      c.restore();
    });
  }
  // 立ち上る炎と闘気。(x, y) は根元の中心、rx は根元の半幅、h は炎の高さ。粒は上るほど細く小さくなり、中央へ寄る
  function flame(t, x, y, rx, h, cols, n = 90, a = 0.5, sp = 1, z = 1) {
    if (a <= 0) return;
    lit(() => {
      for (let i = 0; i < n; i++) {
        const p = ((t * sp) / (460 + hs(i) * 520) + hs(i + 31)) % 1,
          e = hs(i + 77) * 2 - 1,
          tall = h * (1 - 0.55 * e * e) * (0.55 + 0.45 * hs(i + 5)),
          X =
            x + e * rx * (1 - 0.3 * p) + Math.sin(t * 0.007 + i * 1.7) * 22 * p,
          Y = y - tall * p,
          r = z * (34 + hs(i + 9) * 52) * (1 - 0.72 * p);
        c.save();
        c.translate(X, Y);
        c.rotate(Math.sin(t * 0.006 + i) * 0.22);
        c.scale(1, 1.75);
        glow(
          0,
          0,
          r,
          cols[i % cols.length],
          a * Math.sin(Math.min(1, 0.12 + p) * Math.PI) ** 0.8,
        );
        c.restore();
      }
    });
  }
  // 仮面に当たる音。角を払って太さを変えた描き文字。1字の高さを100とし、幅と小書きの位置を個別に取る。
  const marks = "M50 6L64 9L68 27L55 20ZM68 0L82 3L85 22L73 15Z";
  const soundLetters = {
    ド: [
      77,
      "M1 7L31 0L26 35L68 41L78 70L25 51L22 91L3 101L8 61L6 76L10 18Z" + marks,
    ],
    ゴ: [
      86,
      "M0 25L51 20L70 29L85 31L73 81L78 87L0 96L7 75L52 70L57 41L8 50L1 43L31 35L3 39Z" +
        marks,
    ],
    ォ: [
      70,
      "M0 48L38 40L33 24L53 20L54 37L68 34L70 50L54 52L55 93L33 100L25 88L38 87L37 65L1 95L9 84L0 88L29 55L4 61Z",
    ],
    ッ: [
      72,
      "M0 45L15 41L21 66L8 69ZM21 39L37 35L37 61L27 64ZM51 31L72 33Q59 87 6 101L25 85L15 88Q46 66 51 31Z",
    ],
    バ: [
      92,
      "M17 22L41 29Q35 73 0 96L8 78L0 86Q16 49 17 22ZM48 33Q77 48 92 80L68 96Q63 61 48 33Z" +
        marks,
    ],
    キ: [
      90,
      "M0 27L26 20L19 6L45 0L49 16L77 9L82 28L54 34L58 46L88 39L90 57L63 64L72 94L47 101L41 69L4 78L1 60L36 52L32 39L5 47Z",
    ],
    ィ: [64, "M0 69Q29 50 46 23L64 33L43 56L46 96L26 102L29 66L2 77L14 68Z"],
    ズ: [
      92,
      "M0 21L48 17L59 27L80 28L61 55L91 77L77 99L49 68Q33 88 0 100L17 83L3 89Q35 62 45 40L8 45Z" +
        marks,
    ],
    ガ: [
      83,
      "M0 28L24 26L24 5L49 1L45 23L57 22L67 29L83 30L71 91L48 99L34 77L52 78L58 43L41 44Q32 83 0 100L10 83L0 90Q16 69 20 46L4 48Z" +
        marks,
    ],
    ァ: [
      71,
      "M0 40L67 30L71 44L42 73L40 59L50 49L4 58ZM21 58L40 56L37 82L9 101L17 87L10 92Z",
    ],
    ン: [
      82,
      "M7 8L43 19L31 43L2 21ZM0 73Q39 71 82 15L76 43L82 38Q57 86 9 100Z",
    ],
    "！": [30, "M1 7L30 0L16 69L5 73ZM4 81L19 77L16 97L0 100Z"],
  };
  // 描き文字と材料名は、次の絵に切り替わる直前まで一緒に残す。
  const hitAlpha = (remaining) => seg(remaining, 22, 92);
  function smack(text, m, u, remaining, fill, tilt) {
    if (u < 0 || !hitAlpha(remaining)) return;
    const em = m.size / 100;
    const w = [...text].reduce((sum, ch) => sum + soundLetters[ch][0] + 8, -8);
    const localink = bake("墨" + text, (w + 100) * em, 166 * em, (g) => {
      g.scale(em, em);
      g.translate(44, 31);
      g.transform(1, 0, -0.14, 1, 7, 0);
      const path = new Path2D();
      let x = 0;
      for (const [i, ch] of [...text].entries()) {
        const [width, d] = soundLetters[ch];
        path.addPath(
          new Path2D(d),
          new DOMMatrix().translate(x, [0, -6, 3, 0, -2, -7][i]),
        );
        x += width + 8;
      }
      g.fillStyle = "#120d14";
      for (let i = 0; i < 64; i++) {
        const localx = hs(i) * (w + 52) - 26,
          y = hs(i + 52) * 148 - 24;
        g.beginPath();
        g.ellipse(
          localx,
          y,
          1 + hs(i + 17) ** 3 * 9,
          0.6 + hs(i + 31) * 2,
          -0.58,
          0,
          7,
        );
        g.fill();
      }
      g.lineJoin = "round";
      for (const [color, width] of [
        ["#140b13", 24],
        ["#fff6df", 13],
        ["#1c0811", 6],
      ]) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.stroke(path);
      }
      g.fillStyle = grad(g, 0, 100, fill);
      g.fill(path);
    });
    const p = eo5(seg(u, 0, 135)),
      z = 1.08 - 0.08 * p;
    c.save();
    c.globalAlpha = clamp(u / 32) * hitAlpha(remaining);
    c.translate(m.sx * W, m.sy * H + 29 * (1 - p));
    c.rotate(tilt * (1.6 - 0.6 * p));
    c.scale(z, z);
    put(localink, -localink.width / 2, -localink.height / 2);
    c.restore();
  }
  // 命中の瞬間。集中線は短く出し、粒と輪を接点から広げる
  // lines を false にすると集中線を描かない（9ゲーム目は rays で長く出す）
  function impact(t, x, y, z = 1, lines = true) {
    if (t < 0) return;
    if (lines && t < 260)
      focus(t, {
        x,
        y,
        r: 0.7,
        n: 70,
        a: 0.5 * (1 - t / 260),
        step: 70,
      });
    burst(t, x, y, 700, SPARK, Math.round(54 * z), 900 * z, 26);
    ring(t, x, y, 520, "255,235,190", 640 * z);
    lit(() => glow(x, y, 330 * z, "255,240,200", 0.9 * (1 - seg(t, 0, 240))));
  }
  // 9ゲーム目の寄り。u は命中からの時間。命中の直後に from から to へ一気に寄り、そのあともゆっくり寄り続ける
  const slam = (u, from, to) =>
    lerp(from, to, eo5(seg(u, 30, 380))) + 0.05 * seg(u, 300, 900);
  // 一気に寄る間だけ、少し大きい同じ絵を薄く重ね、中央から外へ流れて見せる
  function streak(u, k, s, fx, fy, dx, dy) {
    const p = seg(u, 30, 260);
    if (p <= 0 || p >= 1) return;
    c.save();
    for (const [m, a] of [
      [0.07, 0.34],
      [0.15, 0.22],
    ]) {
      c.globalAlpha = a * (1 - p);
      pic(k, s + m, fx, fy, dx, dy);
    }
    c.restore();
  }
  // 9ゲーム目の集中線。寄りに合わせて外から中央へ締まり、次の絵に替わるまで残る
  function rays(u, x, y, o = {}) {
    if (u < 0) return;
    const { r = 0.5, a = 0.82, d = 300, ...rest } = o;
    focus(u, {
      x,
      y,
      r: lerp(r + 0.55, r, eo(seg(u, 0, d))),
      n: 92,
      a: a * clamp(u / 80),
      step: 80,
      wide: 1.9,
      ...rest,
    });
  }
  // 三発とも「何の分か」を同じ場所に置く。助詞は明朝で先に出し、打音で材料名を金に光らせる。
  const INK_EDGE = [
    ["#160911", 0.25],
    ["#69101a", 0.13],
  ];
  const FOIL = [
    "#fffbd2",
    "#ffe181",
    "#ffb22e",
    "#fff3a0",
    "#ffbc2c",
    "#e3660a",
  ];
  function share(word, t, u, end) {
    // 絵が溶け合う間、前の一打の材料名が次の材料名に透けないよう、文字だけ先に退ける。
    const a = hitAlpha(end - t);
    if (!a) return;
    const size = word === "砂糖" ? 184 : 173,
      w = size * word.length + (word.length - 1) * 20;
    const sides = {
      t,
      a,
      mid: 0,
      d: 86,
      from: 1.04,
      font: "serif",
      weight: 900,
      fill: "#fffef8",
      gap: 0.075,
      edges: INK_EDGE,
    };
    title("これは", W / 2 - w / 2 - 33, 714, 103, {
      ...sides,
      right: 1,
    });
    title(
      word === "卵" ? "の分だ！！" : "の分！！",
      W / 2 + w / 2 + 33,
      714,
      103,
      sides,
    );
    const pop = u < 0 ? 0 : 1 - eo(seg(u, 0, 155));
    const top = 837 - size - (u < 0 ? eo(seg(u, -70, 70)) : pop) * 14;
    title(word, W / 2, top, size, {
      t,
      a,
      mid: 1,
      from: 1,
      d: 65,
      gap: 0.105,
      font: "round",
      fill: FOIL,
      edges: [
        ["#180609", 0.24],
        ["#9e1810", 0.14],
        ["#481310", 0.055],
      ],
    });
    if (pop)
      title(word, W / 2, top, size, {
        mid: 1,
        gap: 0.105,
        font: "round",
        fill: "#fff8db",
        edges: [],
        a: pop * 0.84,
      });
  }
  // 鉄の破片。(x, y) から飛び散る。floor を渡すと、その高さのあたりで床に落ちて止まる
  function shards(t, x, y, n, o = {}) {
    if (t < 0) return;
    // gap は、中央の顔にかからないように空ける半径
    const {
        v = 1,
        floor = 0,
        size = 26,
        seed = 0,
        up = 0.5,
        gap = 0,
        eyeLine = 0,
      } = o,
      s = t / 1000;
    for (let i = 0; i < n; i++) {
      const k = i * 7 + seed,
        an = hs(k) * 6.283,
        // 砕けた仮面は顔の左右から散る。上に飛んだ破片も、落ちるときに顔を横切らない。
        side = Math.cos(an),
        vx = side * (300 + hs(k + 1) * 900) * v,
        y0 = y + Math.sin(an) * gap * 0.6,
        vy = (Math.sin(an) * 520 - up * 520) * v,
        G = 2100,
        end = floor ? floor + (hs(k + 2) - 0.5) * 70 : 1e9,
        land = floor
          ? (-vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, end - y0))) / G
          : 1e9,
        q = Math.min(s, land),
        X = x + Math.sign(side) * gap * (0.76 + 0.24 * Math.abs(side)) + vx * q,
        Y = y0 + vy * q + (G * q * q) / 2,
        z = size * (0.4 + hs(k + 3)),
        r = hs(k + 4) * 6 + q * (hs(k + 5) - 0.5) * 22;
      if (Y > H + 60 || X < -60 || X > W + 60 || (eyeLine && Y >= eyeLine))
        continue;
      c.save();
      // 砂糖の一撃はひびが主役。目元に届く前に細片を消す。
      if (eyeLine) c.globalAlpha = 1 - seg(Y, eyeLine - 90, 80);
      c.translate(X, Y);
      if (floor && s >= land) c.scale(1, 0.55);
      c.rotate(r);
      const P = [0, 1, 2, 3, 4].map((j) => {
        const a = (j / 5) * 6.283,
          m = z * (0.55 + hs(k + 10 + j) * 0.6);
        return [Math.cos(a) * m, Math.sin(a) * m * 0.7];
      });
      poly(P, {
        fill: hs(k + 6) > 0.62 ? "#b8862e" : "#4a4744",
        edge: "#130c0a",
        ew: Math.max(2, z * 0.14),
        a: c.globalAlpha,
      });
      c.strokeStyle = "rgba(255,240,205,.8)";
      c.lineWidth = Math.max(1.5, z * 0.08);
      c.beginPath();
      c.moveTo(P[3][0] * 0.62, P[3][1] * 0.62);
      c.lineTo(P[4][0] * 0.62, P[4][1] * 0.62);
      c.stroke();
      c.restore();
    }
  }

  // 登場札の四文字。小さな金属活字だと「神」「拳」の横画が潰れるので、筆の入りと払いを字ごとに取る。
  const crest = [
    "M0 29L83 19L97 24L100 30L4 40Z M17 8L33 12L36 89L25 98L20 80Z M65 3L83 7L76 90L65 97L62 82Z M30 55L55 48L65 55L57 59L30 65Z M29 81L67 75L67 85L32 91Z",
    "M42 0L56 3L53 25L43 26Z M13 8L29 10L34 23L25 22Z M74 1L88 9L61 23Z M9 22L16 26L84 19L98 27L81 " +
      "42L82 29L17 35L6 50L2 43Z M21 38L34 40L69 35L79 41L71 63L61 65L62 45L36 48L37 65L27 67Z M30 58" +
      "L68 54L67 62L30 67Z M32 65L47 67Q39 91 0 100L20 85L8 90Q30 76 32 65Z M53 62L66 63L65 81Q65 88 " +
      "82 83L88 69L92 82L100 88Q99 98 67 97Q52 96 52 87Z",
    "M10 4L30 9L31 22L21 19Z M1 28L32 21L40 28Q30 51 0 65L16 46L6 51L23 33L4 38Z M18 46L28 43L25 95" +
      "L17 100L14 89Z M26 45L40 53L38 65L25 55Z M40 23L51 26L87 19L99 26L92 71L82 74L84 29L52 34L53 7" +
      "3L43 76Z M47 44L86 39L86 46L47 52Z M44 64L85 58L85 66L44 72Z M60 3L74 0L72 85L66 100L61 90Z",
    "M20 5L37 9L40 20L31 19Z M71 0L84 6L59 19Z M14 22L77 14L87 21L18 31Z M4 37L84 28L99 35L9 46Z M4" +
      "4 20L59 18Q45 54 0 63L14 52L3 56Q37 38 44 20Z M64 33L76 35L100 50L88 58Z M32 50L58 43L70 49L31" +
      " 57Z M22 60L68 54L77 60L24 67Z M12 73L74 65L88 72L17 80Z M43 53L56 51L57 88L50 100L31 87L44 89" +
      "Z",
  ];
  more({
    ...kit,
    HOOK,
    aids,
    plasters,
    swing,
    shaken,
    RED,
    BLUE,
    SPARK,
    say,
    flame,
    smack,
    impact,
    slam,
    streak,
    rays,
    FOIL,
    share,
    shards,
    crest,
  });
}
