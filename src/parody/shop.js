import more from "./shop-1.js";
export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    lerp,
    seg,
    eo,
    hs,
    font,
    burst,
    sprite,
    crop,
    bake,
    put,
    balloon,
    box,
    poly,
    nextTag,
    snd,
    mode,
  } = kit;
  // 深夜の通販番組。1G は商品の紹介だけで、2G から1ゲームに1段ずつ、おまけと上乗せが一緒に増える
  // 画面の作りは全部の場面で同じ：スタジオの絵 → 紙吹雪 → 番組名 → 売り文句 → 値札の星と数字 → 注意書き → 吹き出し
  // 前の場面から残る番組名・数字・注意書きは毎回描くので、早押しで途中の場面が飛んでも抜けない
  // 上乗せの単位は mode() で変わる：'mai' は枚数（最後は+500枚）、'pt' はポイント（最後は MAX）

  const PAPER = ["#ffd34d", "#ff7d9c", "#7dd8ff", "#ffffff"];
  const PAPER_LAST = [...PAPER, "#b48cff"];
  const easeOut = (p) => 1 - (1 - p) ** 2;

  // ---- スタジオ ----

  // 絵を倍率 s で置く。寄る中心は二人の顔の高さ。extra は絵と一緒に動かすもの
  function studio(name, s, dx = 0, extra, a = 1) {
    // 両手を広げるカットでは画面左の指先を残し、箱のカットでは頭のパッドを番組名から離す。
    const x = (W / 2) * (1 - s) + dx + (name === "t-3" ? 20 : 0);
    const y = H * (name === "t-4" ? 0.12 : 0.38) * (1 - s);
    crop(name, [0, 0, 1, 1], x, y, W * s, H * s, {
      a,
    });
    if (!extra) return;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    extra();
    c.restore();
  }

  // おまけが増えた絵へ0.2秒で溶かす。言葉は溶かさず、その瞬間に替える（前の言葉と重なって読めなくなるため）
  function restock(t, before, name, from, to, extra) {
    if (t < 200) studio(before, from, 0, extra);
    studio(name, zoom(t, from, to), 0, extra, easeOut(seg(t, 0, 200)));
  }

  // 2.6秒で少しだけ寄る。次の場面は寄り終わった倍率から始めるので、画角が戻らない
  const zoom = (t, from, to) => lerp(from, to, easeOut(seg(t, 0, 2600)));

  // 溜めの間の小刻みな横揺れ（0.24秒を4回）
  function rattle(t) {
    if (t >= 960) return 0;
    const u = ((t % 240) / 240) * 3;
    if (u < 1) return 4 * u;
    if (u < 2) return 4 - 8 * (u - 1);
    return -4 + 4 * (u - 2);
  }

  // 砂嵐。96×54 の絵を引き伸ばす。粒は 1/30 秒ごとのコマ番号から決める
  function snow(t) {
    const f = Math.floor(t / 33);
    const grain = bake("snow" + f, 96, 54, (x) => {
      const d = x.createImageData(96, 54);
      for (let y = 0; y < 54; y++) {
        const band = Math.sin(y * 0.35 + ((f * 33) / 520) * 7) > 0.2;
        for (let i = 0; i < 96; i++) {
          const n = y * 96 + i;
          const v = 130 + hs(n + f * 5189) * 125;
          d.data[n * 4] = v * (band ? 1 : 0.9);
          d.data[n * 4 + 1] = v * (band ? 0.93 : 1);
          d.data[n * 4 + 2] = v;
          d.data[n * 4 + 3] = 255;
        }
      }
      x.putImageData(d, 0, 0);
    });
    c.save();
    c.globalAlpha = 1 - seg(t, 286, 234);
    c.imageSmoothingEnabled = false;
    put(grain, 0, 0, W, H);
    c.restore();
  }

  // おまけの「もう一膳」。机の左端に置いたスティック1組
  const STICK =
    "M4 2Q0 2 0 9T4 16L300 14.5Q352 12 366 10.6Q371 15.6 384 15Q398 13.6 398 9T384 3Q371 2.4 366 7.4Q352 6 300 3.5Z";
  const pair = () =>
    bake("pair", 420, 76, (x) => {
      for (const [y, r] of [
        [16, -1.5],
        [38, 1.2],
      ]) {
        x.save();
        x.translate(8, y);
        x.rotate((r * Math.PI) / 180);
        x.lineJoin = x.lineCap = "round";
        x.lineWidth = 3;
        x.fillStyle = "#d9ab72";
        x.strokeStyle = "#5b3a22";
        x.fill(new Path2D(STICK));
        x.stroke(new Path2D(STICK));
        x.strokeStyle = "#f0d3a4";
        x.stroke(new Path2D("M8 6L300 6.5L356 8"));
        x.restore();
      }
    });
  const pairShadow = () =>
    bake("pairShadow", 420, 96, (x) => {
      x.shadowColor = "rgba(107,74,42,.33)";
      x.shadowOffsetY = 8;
      x.shadowBlur = 5;
      x.drawImage(pair(), 0, 0);
    });
  // 上から落ちて、一度はねて止まる
  function sticks(t) {
    if (t < 0) return;
    const p = eo(seg(t, 0, 340));
    const h = 41.3;
    let y = 0;
    if (p < 0.75) y = lerp(-2.6, 0, p / 0.75);
    else if (p < 0.87) y = lerp(0, -0.14, (p - 0.75) / 0.12);
    else y = lerp(-0.14, 0, (p - 0.87) / 0.13);
    const r = p < 0.75 ? lerp(-16, 0, p / 0.75) : 0;
    c.save();
    c.globalAlpha = Math.min(1, p / 0.75);
    c.translate(121.6 + 124, 626.4 + h / 2 + y * h);
    c.rotate((r * Math.PI) / 180);
    put(pairShadow(), -124, -h / 2, 248, (248 * 96) / 420);
    c.restore();
  }

  // 紙吹雪。最初は上から一斉に降り、待っている間も半分の枚数で降り続ける
  function paper(t, n, cols) {
    for (let i = 0; i < n; i++) {
      const d = 1700 + hs(i) * 1700;
      const u = t - hs(i + 90) * 700;
      const lap = Math.floor(u / d);
      if (u < 0 || (lap > 0 && i % 2)) continue;
      const p = u / d - lap;
      const k = i + lap * 211;
      const w = 11 + hs(i + 20) * 13;
      const h = 14 + hs(i + 40) * 16;
      const x = hs(k + 300) * W + (hs(k + 500) - 0.5) * 288 * p;
      const y = lerp(-40 - hs(k + 700) * 80, H + 40, p);
      // 顔に近い紙は徐々に透かす。特にオチでナギの目を隠さない。
      const head = cols === PAPER_LAST ? 1040 : 1190;
      const distance = Math.hypot(
        Math.min(Math.abs(x - 440), Math.abs(x - head)),
        y - 230,
      );
      c.save();
      c.globalAlpha = seg(distance, 126, 72);
      c.translate(x, y);
      c.rotate((hs(k + 900) - 0.5) * 24 * p);
      c.scale(0.35 + 0.65 * Math.abs(Math.cos(p * 12 + i)), 1);
      c.fillStyle = cols[i % cols.length];
      c.fillRect(-w / 2, -h / 2, w, h);
      c.restore();
    }
  }

  // ---- 文字と札 ----

  // 行の中心の高さから、文字の下端の線を求める
  function baseline(cy, x = c) {
    const m = x.measureText("あ");
    return cy + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
  }

  // 左上の番組名。局名と番組名を色で分け、両手を上げても指先にかからない高さに収める。
  const logo = () =>
    bake("logo", 860, 96, (x) => {
      x.font = font("title", 38);
      const a = x.measureText("ジャカネットめるた").width;
      x.font = font("round", 37);
      const b = x.measureText("テレビショッピング").width;
      const w = a + b + 66;
      x.shadowColor = "rgba(98, 16, 44, .36)";
      x.shadowBlur = 8;
      x.shadowOffsetY = 4;
      box(12, 8, w, 58, {
        fill: "#fff",
        r: 16,
      });
      x.shadowColor = "transparent";
      box(16, 12, w - 8, 50, {
        fill: "#bd0745",
        r: 12,
      });
      box(16, 12, a + 32, 50, {
        fill: "#ffe365",
        r: 12,
      });
      x.fillStyle = "#fff";
      x.fillText("テレビショッピング", a + 61, baseline(37, x));
      x.font = font("title", 38);
      x.fillStyle = "#a00f36";
      x.fillText("ジャカネットめるた", 32, baseline(37, x));
    });
  function header(t = 1e9) {
    const p = eo(seg(t, 0, 320));
    if (p <= 0) return;
    c.save();
    c.globalAlpha = p;
    put(logo(), 8, -75 * (1 - p));
    c.restore();
  }

  // 売り文句。上段の呼びかけを小さく、下段の売りを太く。ファンファーレでは下段と数字が一緒に決まる。
  function pitch(t, first, second, delay = 0) {
    const lines = second
      ? [
          [first, "round", 48, 710, 0],
          [second, "title", 70, 776, delay],
        ]
      : [[first, "title", 96, 756, 0]];
    c.save();
    c.lineJoin = "round";
    for (const [col, dy] of [
      ["#710725", 5],
      ["#cc0938", 0],
      [null, 0],
    ]) {
      lines.forEach(([s, face, size, y, localat], i) => {
        const p = eo(seg(t, localat, 200));
        if (!p) return;
        c.globalAlpha = p;
        c.font = font(face, size);
        c.letterSpacing = i ? "2px" : "0px";
        const left = 38 - 26 * (1 - p);
        if (col) {
          c.lineWidth = i ? 17 : 15;
          c.strokeStyle = col;
          c.strokeText(s, left, baseline(y) + dy);
        } else {
          c.fillStyle = i ? "#fff462" : "#fff";
          c.fillText(s, left, baseline(y));
        }
      });
    }
    c.restore();
  }

  // 左下の注意書き。ここが笑いどころなので、売り文句・値札・紙吹雪のどれとも重ねない。hot は最後の赤い帯
  function notice(s, t = 1e9, hot = false) {
    const p = seg(t, 0, 240);
    if (p <= 0) return;
    const size = hot ? 50 : 46;
    const h = 60;
    const y = H - 10 - h;
    c.save();
    c.globalAlpha = p;
    c.font = font("round", size);
    box(34, y, c.measureText(s).width + 24, h, {
      fill: hot ? "#c90638" : "#fff",
      r: 10,
      a: p,
    });
    c.fillStyle = hot ? "#fff" : "#352031";
    c.fillText(s, 54.4, baseline(y + h / 2));
    c.restore();
  }

  // 右下の黄色い星。登場時だけ回して広げ、数字の後ろで静止させる。
  const STAR =
    "50 0 57 13 68 3 71 17 84 9 83 24 96 22 90 36 100 43 91 53 100 63 88 69 94 82 80 81 80 95 67 86" +
    " 60 99 51 88 41 99 35 86 22 95 21 81 6 83 12 69 0 63 9 53 0 43 10 36 4 22 17 24 16 9 29 17 32 " +
    "3 43 13".split(" ").map(Number);
  const STAR_POINTS = [];
  for (let i = 0; i < STAR.length; i += 2)
    STAR_POINTS.push([
      (STAR[i] / 100 - 0.5) * 640,
      (STAR[i + 1] / 100 - 0.5) * 272,
    ]);
  function star(t) {
    const p = eo(seg(t, 0, 340));
    const z = lerp(0.2, 1, p);
    c.save();
    c.rotate((-Math.PI / 3) * (1 - p));
    c.scale(z, z);
    poly(STAR_POINTS, {
      fill: "#ffe14a",
      a: p,
    });
    c.restore();
  }

  // 数字の絵の幅（高さ252のとき）
  const SIZE = {
    plus: 231,
    0: 179,
    1: 150,
    5: 198,
  };

  // ゲームの数字の絵で「+10枚」を組む。x は描画先で、値札の中心が原点
  function digits(x, n) {
    const kind = n >= 300 ? "prism" : n >= 100 ? "gold" : "diamond";
    const tall = n >= 300 ? 153.6 : 137.6;
    const unit = mode() === "pt" ? "pt" : "枚";
    const list = ["plus", ...Array.from(String(n))].map((k) => {
      const h = k === "plus" ? tall * 0.698 : tall;
      return {
        name: kind + "-" + k,
        h,
        w: (h * SIZE[k]) / 252,
      };
    });
    x.font = font("round", 64);
    const total =
      list.reduce((sum, g) => sum + g.w - 9.6, 0) + x.measureText(unit).width;
    let left = -total / 2;
    for (const g of list) {
      left -= 9.6;
      sprite(g.name, left, 68.8 - tall / 2, g.h, {
        ax: 0,
        ay: 0.5,
      });
      left += g.w;
    }
    x.lineJoin = "round";
    x.lineWidth = 16;
    x.strokeStyle = "#7a1a00";
    x.fillStyle = "#fff";
    const y = baseline(24, x);
    x.strokeText(unit, left, y);
    x.fillText(unit, left, y);
  }

  // ポイント版の最後の「MAX」。数字の虹色と同じ並びで、横に色を変える
  function max(x) {
    x.font = font("title", 145);
    x.textAlign = "center";
    const w = x.measureText("MAX").width;
    const g = x.createLinearGradient(-w / 2, 0, w / 2, 0);
    ["#ff5476", "#ff9f3d", "#ffe64d", "#4fe08c", "#45b2ff", "#b46cff"].forEach(
      (s, i) => g.addColorStop(0.04 + i * 0.184, s),
    );
    const y = baseline(-8, x);
    x.transform(1, 0, -0.25, 1, 0, 0);
    x.lineJoin = "round";
    x.lineWidth = 27.2;
    x.strokeStyle = "#2b0d33";
    x.strokeText("MAX", 0, y);
    x.fillStyle = g;
    x.fillText("MAX", 0, y);
  }

  // 上乗せが始まる前の、1ゲーム目の売り文句
  function feature(x) {
    x.textAlign = "center";
    x.lineJoin = "round";
    x.strokeStyle = "#fff";
    x.fillStyle = "#c50d2c";
    for (const [s, size, y] of [
      ["本日の", 56, -50],
      ["目玉！", 96, 28],
    ]) {
      x.font = font("round", size);
      x.lineWidth = 14;
      x.strokeText(s, 0, baseline(y, x));
      x.fillText(s, 0, baseline(y, x));
    }
  }

  // 数字と単位を一枚の絵にまとめておく。飛び込む途中で、重なった所だけ濃く見えるのを防ぐ
  const tag = (n) =>
    bake("tag" + n + mode(), 1000, 400, (x) => {
      x.translate(500, 200);
      if (n === 0) feature(x);
      else if (n === 500 && mode() === "pt") max(x);
      else digits(x, n);
    });

  // 効果音の最後の呼び鈴は2回目が130ms、3回目が260ms。ファンファーレの強拍は480ms。
  const CHORD = 480;
  function price(n, t = 1e9) {
    if (t < 0) return;
    const hit = n >= 100 ? CHORD : n === 50 ? 260 : 130;
    const p = seg(t, Math.max(0, hit - 220), Math.min(hit, 220));
    c.save();
    c.translate(1280, 789.6);
    star(t);
    const bounce = Math.sin(Math.PI * seg(t, hit, 150));
    const z = lerp(1.17, 1, easeOut(p)) - 0.075 * bounce;
    if (n >= 100)
      burst(t - hit, 0, 0, 430, ["255,230,132", "255,255,236"], 24, 325, 24);
    c.rotate(lerp(0.06, -0.055, p));
    c.scale(z, z);
    c.globalAlpha = Math.min(1, p * 2.5);
    put(tag(n), -500, -200);
    c.restore();
  }

  // ナギのひとこと。水色の縁の吹き出し
  const NAGI = {
    size: 51.2,
    fill: "#f2fcff",
    edge: "#65c9ff",
    col: "#14243f",
  };

  // BGM オフ時は短い前奏に切り替える。
  const quiet = () => !kit.musicOn();

  // ---- 1G 今夜のおすすめ ----

  // レバーでテレビの砂嵐。晴れると通販番組が始まっていて、注意書きが遅れて出る。上乗せはまだなく、値札の星は「本日の目玉！」
  S.channel = {
    tr: "cut",
    bgm: [
      "shop-a",
      {
        at: 420,
        fade: 0.05,
      },
    ],
    done: 1600,
    hold: 3250,
    enter(a) {
      a(0, "zap");
      a(420, () => quiet() && snd("jingle"));
      a(1350, "ding");
    },
    draw(t) {
      studio("t-1", zoom(t - 420, 1, 1.02));
      header(t - 420);
      pitch(t - 620, "今夜のおすすめは", "木のスティック、1組！", 280);
      price(0, t - 900);
      notice("※写真のナギは付属しません。", t - 1350);
      if (t < 520) snow(t);
      nextTag(t, {
        y: 50,
      });
    },
  };

  // ---- 2G さらに、もう一膳 ----

  // レバーで「さらに！」。星は「本日の目玉！」のまま溜める
  S.further = {
    tr: "cut",
    len: 700,
    enter(a) {
      a(0, "drumshort");
    },
    draw(t) {
      studio("t-1", 1.02);
      header();
      pitch(t, "さらに！");
      price(0);
      notice("※写真のナギは付属しません。");
    },
  };

  // 同じ絵のまま、スティックがもう1組落ちてきて、星が最初の上乗せに替わる
  S.again = {
    tr: "cut",
    white: [[0, 0.4]],
    done: 850,
    hold: 3250,
    enter(a) {
      a(0, "ding2");
      a(650, "mokugyo");
    },
    draw(t) {
      studio("t-1", zoom(t, 1.02, 1.035), 0, () => {
        burst(
          t - 130,
          246,
          648,
          380,
          ["255,229,105", "255,255,215"],
          12,
          138,
          16,
        );
        sticks(t);
      });
      header();
      pitch(t, "さらに！", "もう一膳！");
      price(10, t);
      notice("※写真のナギは付属しません。");
      balloon("お箸じゃ\nないんだから。", t, {
        ...NAGI,
        at: 650,
        x: 818,
        y: 225,
        tail: [1042, 282],
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  // ---- 3G 布団まで付いてくる ----

  // レバーで「今だけ！」。値札は前のまま溜める
  S.now = {
    tr: "cut",
    len: 950,
    enter(a) {
      a(0, "drum");
    },
    draw(t) {
      studio("t-1", 1.035, 0, () => sticks(1e9));
      header();
      pitch(t, "今だけ！");
      price(10);
      notice("※写真のナギは付属しません。");
    },
  };
  S.futon = {
    tr: "cut",
    white: [[0, 0.6]],
    done: 600,
    hold: 3250,
    enter(a) {
      a(0, "ding3");
    },
    draw(t) {
      restock(t, "t-1", "t-2", 1.035, 1.05, () => sticks(1e9));
      burst(
        t - 260,
        1085,
        606,
        340,
        ["255,229,105", "255,255,215"],
        8,
        132,
        16,
      );
      header();
      pitch(t, "今だけ！", "布団まで付いてくる！");
      price(50, t);
      notice("※それでもナギは付属しません。", t);
      nextTag(t, {
        y: 50,
      });
    },
  };

  // ---- 4G ぜんぶ付けて ----

  // レバーで「まだまだ……！」。スタジオごと小刻みに揺れる
  S.more = {
    tr: "cut",
    len: 1000,
    enter(a) {
      a(0, "drum");
    },
    draw(t) {
      studio("t-2", 1.05, rattle(t), () => sticks(1e9));
      header();
      pitch(t, "まだまだ……！");
      price(50);
      notice("※それでもナギは付属しません。");
    },
  };
  more({
    ...kit,
    PAPER,
    PAPER_LAST,
    studio,
    restock,
    rattle,
    paper,
    header,
    pitch,
    notice,
    CHORD,
    price,
    NAGI,
  });
  return () => tag(500);
}
