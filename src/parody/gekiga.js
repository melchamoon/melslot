export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    clamp,
    seg,
    eo,
    eio,
    hs,
    glow,
    lit,
    embers,
    heat,
    burst,
    focus,
    pic,
    at,
    push,
    jolt,
    bake,
    put,
    tate,
    title,
    nextTag,
    duck,
  } = kit;
  // 地下の豪遊「一本だけなら」。見開きの右から左に読ませ、最後は豪遊の一枚に口上を重ねて終わる。
  const INK = "#160f0d";
  const SUN = ["255,223,123", "255,252,214", "255,184,73"];
  // slash は風切り音から約120ms後に打撃のピークが来る。
  const SLASH_PEAK = 120;

  // 紙の短冊は最初に一度だけ描く。縁取りごと上から開くと、文字が潰れない。
  function slip(
    words,
    x,
    y,
    size,
    t,
    {
      red = false,
      slant = 0,
      speed: localspeed = 190,
      font: localfont = "serif",
    } = {},
  ) {
    if (t <= 0) return;
    const lines = words.split("\n");
    const pitch = size * 1.12;
    const w = Math.ceil((lines.length - 1) * pitch + 1.62 * size);
    const h = Math.ceil(
      Math.max(...lines.map((l) => [...l].length)) * 1.06 * size + 0.65 * size,
    );
    const e = bake(
      "slip" + words + size + red + localfont,
      w + 26,
      h + 26,
      (localx) => {
        localx.fillStyle = INK;
        localx.fillRect(13, 15, w, h);
        localx.fillStyle = red ? "#841812" : "#fffcf1";
        localx.fillRect(5, 5, w, h);
        localx.lineWidth = 8;
        localx.strokeStyle = INK;
        localx.strokeRect(5, 5, w, h);
        if (red) {
          localx.strokeStyle = "#ffd886";
          localx.lineWidth = 3;
          localx.strokeRect(15, 15, w - 20, h - 20);
        }
        tate(words, 1e4, {
          x: w - 0.81 * size + 5,
          y: size * 0.325 + 5,
          size,
          lh: 1.12,
          weight: 900,
          font: localfont,
          col: red ? "#ffefb1" : INK,
          edge: "none",
        });
      },
    );
    const p = eo(seg(t, 0, localspeed));
    c.save();
    c.translate(x, y - 24 * (1 - p));
    c.rotate(slant);
    c.beginPath();
    c.rect(-w / 2 - 6, 0, e.width, e.height * p);
    c.clip();
    put(e, -w / 2 - 5, 0);
    c.restore();
  }

  // 劇画の描き文字。一音ずつずらした後、字の傾きは保ったまま小さく震わせる。
  function scratch(words, t, x, y, size, angle, fade = 1) {
    if (t <= 0 || fade <= 0) return;
    const pulse = Math.floor(t / 90);
    const dx = (hs(pulse + x) - 0.5) * 5;
    const dy = (hs(pulse + y) - 0.5) * 6;
    title(words, x + dx, y + dy, size, {
      t,
      mid: 1,
      r: angle,
      font: "serif",
      weight: 900,
      from: 1.12,
      skew: 0.19,
      step: 53,
      d: 130,
      gap: 0.075,
      fill: "#180e0c",
      edges: [["#fffceb", 0.17]],
      a: fade,
    });
  }
  function specks(t) {
    embers(t, 37, SUN);
    heat(t, 0.32, SUN);
  }

  // 1G\u3000がま口はまだふくらんでいる。鼓動の二拍に「そわ…」を合わせ、最後の一打で誓いを出す。
  const VOW_HIT = 1420;
  S.vow = {
    tr: "flash",
    bgm: [
      "gekiga-a",
      {
        fade: 0.04,
      },
    ],
    done: VOW_HIT + 270,
    enter(a) {
      a(0, "taiko");
      a(370, "beat", 0.84);
      a(VOW_HIT, "taiko", 0.77);
    },
    draw(t) {
      const z = push(t, 1.022, 1.12, 4800);
      pic("vow", z, 0.5, 0.5, ...jolt(t - VOW_HIT, 8, 270));
      focus(t, {
        x: 765,
        y: 438,
        r: 0.73,
        n: 73,
        wide: 0.62,
        col: "18,15,15",
        a: 0.58 * (1 - seg(t, 100, 470)),
      });
      slip("使わない…っ！", 1467, 43, 82, t - 210, {
        slant: 0.024,
      });
      slip("今月こそ…\n貯めるっ！", 148, 268, 80, t - VOW_HIT, {
        slant: -0.021,
      });
      scratch("そわ…", t - 570, 1070, 154, 85, -0.135);
      scratch("そわ…", t - 1220, 1210, 562, 79, 0.093);
      nextTag(t);
    },
  };

  // 2G\u3000差し出した一本の湯気がのぼる。太い輪郭と糸目を読ませるため、言葉は両端に置く。
  function steam(t, x, y) {
    // 細い湯気を一度ぼかして、原画の湯気の上で少しずつほどく。
    const plume = bake("plume", 108, 198, (g) => {
      g.lineCap = "round";
      g.lineWidth = 10;
      g.filter = "blur(7px)";
      g.strokeStyle = "#fff8d9";
      g.beginPath();
      g.moveTo(64, 178);
      g.bezierCurveTo(5, 98, 99, 84, 43, 18);
      g.stroke();
    });
    c.save();
    for (let i = 0; i < 4; i++) {
      const p = (t / 2240 + i * 0.25) % 1;
      const w = 70 + 97 * p,
        h = 89 + 144 * p;
      const drift = 14 * Math.sin(p * 7 + i * 2) + i * 9;
      c.globalAlpha = 0.5 * Math.sin(Math.PI * p);
      put(plume, x + drift - w / 2, y - h - 56 * p, w, h);
    }
    c.restore();
    lit(() =>
      glow(x + 66, y - 2, 60, SUN[0], 0.15 + 0.12 * Math.sin(t * 0.004)),
    );
  }
  const OFFER_LINE = 1430;
  S.offer = {
    tr: "whip",
    done: OFFER_LINE + 190,
    enter(a) {
      a(280 - SLASH_PEAK, "slash", 0.95);
      a(0, "beat", 0.75);
      a(OFFER_LINE, "beat", 0.56);
    },
    draw(t) {
      const z = push(t, 1.016, 1.098, 4900);
      pic("offer", z);
      const [x, y] = at("offer", z, 0.5, 0.5, 0.317, 0.462);
      steam(t, x, y);
      slip("一本くらい…\nいいじゃないか", 1440, 37, 76, t - 325, {
        slant: 0.029,
      });
      slip("おごりだよ…\nメルくん", 128, 69, 70, t - OFFER_LINE, {
        slant: -0.023,
      });
      nextTag(t);
    },
  };

  // 3G\u3000一口で緊張から恍惚へ。次のコマを出す直前まで明るさを保つ。
  const TASTE = 2390;
  const CRUNCH = 245;
  // soft の切り替えが終わるまで同じ画角を保ち、顔を二重に見せない。
  const PANEL_START = 220;
  const PANEL_HIT = PANEL_START + 220;
  function tasteFrame(t, panel = 0) {
    const z = push(t, 1.043, 1.125, 3200);
    const [dx, dy] = jolt(t - CRUNCH, 12, 320);
    pic("bite", z, 0.5, 0.5, dx - 238 * panel, dy);
    focus(t, {
      r: 0.67,
      n: 98,
      step: 110,
      wide: 0.73,
      a: 0.56 * (1 - seg(t, 450, 910)),
    });
    burst(t - CRUNCH, 714, 660, 660, SUN, 47, 480, 23);
    embers(t, 29, SUN);
    scratch("サクッ", t - CRUNCH, 1184, 385, 122, -0.19, 1 - seg(t, 880, 175));
    c.save();
    c.globalAlpha = 1 - panel;
    slip("ホクホクに…", 1467, 62, 82, t - 620, {
      slant: 0.03,
    });
    slip("揚がって\nやがるっ！", 144 - 300 * panel, 237, 82, t - 1070, {
      slant: -0.033,
      red: true,
    });
    c.restore();
  }
  S.bite = {
    tr: "zoom",
    len: TASTE,
    enter(a) {
      a(0, () => duck(0.43, 0.11));
      a(CRUNCH, "crunch");
      a(620, "angel", 0.56);
      a(1070, "taiko", 0.72);
      a(TASTE - 980, "tension", 0.88);
    },
    draw: tasteFrame,
  };

  // 右から斜めに割り込む注文ボタン。台詞が引いて、左には涙目で食べる顔だけが残る。
  // 直前の画角より引かない。次のレバーを待つ間はボタンの直前で指が迷う。
  function tremble(t, x, y, s) {
    if (t < 0) return;
    const tick = Math.floor(t / 96);
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.globalAlpha = eo(seg(t, 0, 140)) * (0.86 + 0.14 * Math.sin(t / 220));
    for (const side of [0, 1]) {
      c.save();
      if (side) {
        c.translate(166, -40);
        c.rotate(Math.PI);
      }
      const wiggle = (hs(tick + 7 * side) - 0.5) * 12;
      c.translate(wiggle, wiggle / 2);
      c.beginPath();
      c.moveTo(-49, -1);
      c.quadraticCurveTo(-55, -45, -3, -77);
      c.moveTo(-73, -25);
      c.quadraticCurveTo(-68, -69, -32, -87);
      for (const [width, col] of [
        [13, "#fff8dc"],
        [7, INK],
      ]) {
        c.strokeStyle = col;
        c.lineWidth = width;
        c.stroke();
      }
      c.restore();
    }
    c.restore();
  }
  S.order = {
    tr: "soft",
    bgm: [
      null,
      {
        fade: 0.09,
      },
    ],
    keep: 0.08,
    done: PANEL_HIT + 310,
    enter(a) {
      a(PANEL_HIT - SLASH_PEAK, "slash", 0.73);
    },
    draw(t) {
      const p = eio(seg(t, PANEL_START, PANEL_HIT - PANEL_START));
      tasteFrame(TASTE + t, p);
      const x = W + 175 - 835 * p,
        skew = 145;
      c.save();
      c.beginPath();
      c.moveTo(x + skew, 0);
      c.lineTo(W, 0);
      c.lineTo(W, H);
      c.lineTo(x - skew, H);
      c.closePath();
      c.clip();
      const z = push(t, 1.035, 1.105, 4100);
      const [dx, dy] = jolt(t - PANEL_HIT, 11, 310);
      pic("order", z, 0.5, 0.5, x + dx - 520, dy);
      const [u, v, s] = at("order", z, 0.5, 0.5, 0.503, 0.478);
      tremble(t - PANEL_HIT, u + x + dx - 520, v + dy, s);
      c.restore();
      for (const [width, col] of [
        [30, "#fffdf3"],
        [16, INK],
      ]) {
        c.beginPath();
        c.moveTo(x + skew + 3, -10);
        c.lineTo(x - skew - 3, H + 10);
        c.strokeStyle = col;
        c.lineWidth = width;
        c.stroke();
      }
      scratch("そわ…", t - PANEL_HIT - 30, 1232, 127, 94, -0.132);
      nextTag(t);
    },
  };

  // 4G\u3000ごちそうと曲が一緒に飛び込む。右の短冊、下の大きな口上の順に読ませて終わる。
  const FEAST_HIT = 1020;
  function feastTitle(t) {
    // 全体を一枚の版にして、飛び込む途中も各文字の間を空けておく。
    const p = seg(t, FEAST_HIT - SLASH_PEAK, SLASH_PEAK);
    if (!p) return;
    const e = bake("feastTitle", W, 270, () => {
      title("メル…豪遊っ！！", W / 2, 50, 166, {
        font: "round",
        mid: 1,
        gap: 0.145,
        fill: ["#fffbe0", "#ffe27a", "#ffb52e"],
        edges: [
          ["#fffdf3", 0.24],
          [INK, 0.19],
          ["#931711", 0.088],
        ],
        drop: [INK, 4, 8],
      });
    });
    const scale = 1 + 0.13 * (1 - p) ** 2;
    c.save();
    c.globalAlpha = clamp(p * 2);
    put(
      e,
      (W - e.width * scale) / 2,
      765 - (e.height * scale) / 2,
      e.width * scale,
      e.height * scale,
    );
    c.restore();
  }
  S.feast = {
    tr: "flash",
    bgm: [
      "gekiga-b",
      {
        fade: 0.025,
      },
    ],
    done: FEAST_HIT + 350,
    hold: 3500,
    enter(a) {
      a(0, "taiko", 1.03);
      a(125, "angel", 0.8);
      a(FEAST_HIT - SLASH_PEAK, "slash", 0.83);
    },
    draw(t) {
      const impact = t >= FEAST_HIT ? t - FEAST_HIT : t;
      const z = push(t, 1.05, 1.12, 5800);
      pic("feast", z, 0.487, 0.5, ...jolt(impact, 14, 330));
      focus(impact, {
        r: 0.75,
        n: 96,
        a: 0.58 * (1 - seg(impact, 160, 350)),
        step: 105,
      });
      // 最初は皿から、口上の着地では文字の上端から光を散らす。
      burst(t, 582, 638, 780, SUN, 55, 760, 24);
      burst(t - FEAST_HIT, 800, 704, 680, SUN, 68, 940, 26);
      specks(t);
      slip("大盛りで…っ！！", 1500, 25, 70, t - 155, {
        slant: 0.022,
      });
      feastTitle(t);
    },
  };
}
