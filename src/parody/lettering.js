import {
  W,
  H,
  REST,
  clamp,
  lerp,
  seg,
  eo,
  eo5,
  back,
  hs,
  font,
  mk,
  COLS,
  grad,
  glyph,
} from "./palette.js";
export function lettering({
  state,
  bad,
  D,
  S,
  mode,
  pick,
  glow,
  lit,
  cache,
  bake,
  put,
}) {
  const fits = (kind, s, x0, y0, x1, y1) => {
    if (x0 < -2 || y0 < -2 || x1 > W + 2 || y1 > H + 2)
      bad(
        kind +
          "が画面からはみ出します: 「" +
          s.replace(/\n/g, "／") +
          "」（左" +
          Math.round(x0) +
          " 上" +
          Math.round(y0) +
          " 右" +
          Math.round(x1) +
          " 下" +
          Math.round(y1) +
          "）",
      );
  };
  const FILL = {
      red: "#ff5a4a",
      gold: "#ffe07a",
      blue: "#8fd8ff",
      white: "#fff",
    },
    ink1 = (k) => FILL[k] || k || "#fff";
  // 下の字幕。明朝の白文字に濃い縁取り。at ミリ秒で出て、out で消える
  function sub(s, t, o = {}) {
    const p = seg(t, o.at ?? 0, 130) * (1 - seg(t, o.out ?? 1e9, 160));
    if (p <= 0) return;
    const size = o.size || 66,
      y = o.y || 812,
      L = s.split("\n");
    state.c.save();
    state.c.globalAlpha = p;
    state.c.font = font(o.font || "serif", size);
    state.c.textAlign = "center";
    state.c.lineJoin = "round";
    const x = o.x ?? W / 2,
      w = Math.max(...L.map((l) => state.c.measureText(l).width)) + size * 0.24;
    fits(
      "字幕",
      s,
      x - w / 2,
      y - (L.length - 1) * size * 1.28 - size,
      x + w / 2,
      y + size * 0.3,
    );
    for (const pass of [0, 1])
      L.forEach((l, i) => {
        const Y = y + (i - (L.length - 1)) * size * 1.28;
        if (pass) {
          state.c.fillStyle = ink1(o.col);
          state.c.fillText(l, x, Y);
        } else {
          state.c.strokeStyle = o.edge || "rgba(8,4,10,.92)";
          state.c.lineWidth = size * 0.24;
          state.c.strokeText(l, x, Y);
        }
      });
    state.c.restore();
  }
  // 縦書き。x は最初の行の中心、y は上端。改行で左の行へ移る。step を渡すと1字ずつ出る
  const TURN = "ー〜～…‥―－（）()「」『』【】＝=:：-",
    SMALL = "ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ";
  function tate(s, t, o = {}) {
    const t0 = t - (o.at ?? 0);
    if (t0 <= 0) return;
    const size = o.size || 72,
      lh = o.lh || 1.5,
      x = o.x ?? W - 140,
      y = o.y ?? 90,
      L = s.split("\n"),
      step = o.step ?? 0,
      a0 = 1 - seg(t, o.out ?? 1e9, 160);
    fits(
      "縦書き",
      s,
      x - (L.length - 1) * size * lh - size * 0.6,
      y,
      x + size * 0.6,
      y + Math.max(...L.map((l) => [...l].length)) * size * 1.06,
    );
    state.c.save();
    state.c.font = font(o.font || "serif", size, o.weight || 700);
    state.c.textAlign = "center";
    state.c.textBaseline = "middle";
    state.c.lineJoin = "round";
    for (const pass of [0, 1]) {
      let n = 0;
      L.forEach((l, j) =>
        [...l].forEach((ch, i) => {
          const p = seg(t0, step * n++, 140);
          if (p <= 0 || ch === " " || ch === "\u3000") return;
          let X = x - j * size * lh,
            Y = y + (i + 0.5) * size * 1.06;
          state.c.save();
          state.c.globalAlpha = p * a0;
          if ("、。，．".includes(ch)) {
            X += size * 0.62;
            Y -= size * 0.62;
          } else if (SMALL.includes(ch)) {
            X += size * 0.1;
            Y -= size * 0.08;
          }
          state.c.translate(X, Y);
          if (TURN.includes(ch)) {
            state.c.rotate(Math.PI / 2);
            if ("ー〜～".includes(ch)) state.c.scale(1, -1);
          }
          if (pass) {
            state.c.fillStyle = ink1(o.col);
            state.c.fillText(ch, 0, 0);
          } else if (o.edge !== "none") {
            state.c.strokeStyle = o.edge || "rgba(8,4,10,.92)";
            state.c.lineWidth = size * (o.ew ?? 0.24);
            state.c.strokeText(ch, 0, 0);
          }
          state.c.restore();
        }),
      );
    }
    state.c.restore();
  }
  // 吹き出し。x, y は中心、tail は話し手の口元の位置。shape は round（会話）・shout（叫び）・box（語り）
  function balloon(s, t, o = {}) {
    const p = seg(t, o.at ?? 0, o.d ?? 170),
      a = 1 - seg(t, o.out ?? 1e9, 140);
    if (p <= 0 || a <= 0) return;
    const size = o.size || 56,
      L = s.split("\n"),
      x = o.x ?? W / 2,
      y = o.y ?? 150,
      shape = o.shape || "round";
    state.c.save();
    state.c.font = font(o.font || "round", size);
    const w =
        Math.max(...L.map((l) => state.c.measureText(l).width)) +
        size * (shape === "shout" ? 2.1 : 1.4),
      h = size * 1.3 * L.length + size * (shape === "shout" ? 1.5 : 0.8);
    fits("吹き出し", s, x - w / 2, y - h / 2, x + w / 2, y + h / 2);
    const z = lerp(0.55, 1, back(p));
    state.c.globalAlpha = Math.min(1, p * 2.5) * a;
    state.c.translate(x, y);
    state.c.scale(z, z);
    const body = () => {
        state.c.beginPath();
        if (shape === "shout") {
          const n = 26;
          for (let i = 0; i < n; i++) {
            const an = (i / n) * Math.PI * 2 - Math.PI / 2,
              q = i % 2 ? 0.98 : 1.14 + hs(i + s.length) * 0.16;
            state.c.lineTo(
              ((Math.cos(an) * w) / 2) * q,
              ((Math.sin(an) * h) / 2) * q,
            );
          }
          state.c.closePath();
        } else
          state.c.roundRect(
            -w / 2,
            -h / 2,
            w,
            h,
            shape === "box" ? 8 : Math.min(h / 2, size * 0.9),
          );
      },
      tail = () => {
        if (!o.tail) return;
        const tx = o.tail[0] - x,
          ty = o.tail[1] - y,
          q = Math.hypot(tx, ty) || 1,
          nx = (-ty / q) * size * 0.42,
          ny = (tx / q) * size * 0.42,
          bx = clamp(tx * 0.35, -w * 0.32, w * 0.32),
          by = clamp(ty * 0.35, -h * 0.2, h * 0.2);
        state.c.beginPath();
        state.c.moveTo(bx + nx, by + ny);
        state.c.lineTo(tx, ty);
        state.c.lineTo(bx - nx, by - ny);
        state.c.closePath();
      };
    state.c.lineJoin = "round";
    state.c.strokeStyle = o.edge || "#14243f";
    state.c.lineWidth = size * 0.2;
    tail();
    state.c.stroke();
    body();
    state.c.stroke();
    state.c.fillStyle = o.fill || "#fff";
    tail();
    state.c.fill();
    body();
    state.c.fill();
    state.c.fillStyle = o.col || "#14243f";
    state.c.textAlign = "center";
    state.c.textBaseline = "middle";
    L.forEach((l, i) =>
      state.c.fillText(
        l,
        0,
        (i - (L.length - 1) / 2) * size * 1.3 + size * 0.04,
      ),
    );
    state.c.restore();
  }
  // 字の実際の幅を測って並べる。cx は字の中心、m は字の原点から中心までの距離
  const wide = {};
  const face = (f, ch) =>
    (wide[f + ch] ??= (() => {
      const x = mk(4, 4).getContext("2d");
      x.font = f;
      const u = x.measureText(ch);
      return " \u3000".includes(ch)
        ? {
            l: 0,
            r: u.width * 0.8,
          }
        : {
            l: -u.actualBoundingBoxLeft,
            r: u.actualBoundingBoxRight,
          };
    })());
  function row(s, f, size, x, gap, o) {
    const G = [...s].map((ch) => ({
        ch,
        ...face(f, ch),
      })),
      tot = G.reduce((a, g) => a + g.r - g.l, 0) + gap * (G.length - 1);
    let X = o.right ? x - tot : o.mid ? x - tot / 2 : x;
    const x0 = X;
    return {
      tot,
      x0,
      G: G.map((g, i) => {
        const w = g.r - g.l,
          q = {
            ...g,
            p: seg(o.t ?? 1e9, (o.at ?? 0) + (o.step ?? 0) * i, o.d ?? 170),
            cx: X + w / 2,
            m: g.l + w / 2,
          };
        X += w + gap;
        return q;
      }),
    };
  }
  // 題字。edges は外側から順に [色, 太さ（字の大きさに対する割合）]。縁取りを全部描いてから字面を重ねる
  function title(s, x, y, size, o = {}) {
    const f = font(o.font || "title", size, o.weight || 900),
      { tot, x0, G } = row(s, f, size, x, size * (o.gap ?? 0.1), o),
      edges = o.edges || [
        ["#14182b", 0.34],
        ["#ffffff", 0.17],
      ],
      cy = y + size * 0.5,
      base = size * 0.38,
      ew = (edges[0]?.[1] * size) / 2 || 0;
    // WebKit can report the full advance for narrow glyphs such as 「！」.
    // Keep the anchor and letter height when the measured row is too wide.
    const room = o.right ? x : o.mid ? 2 * Math.min(x, W - x) : W - x;
    const scale = o.r ? 1 : Math.min(1, (room - 8) / (tot + 2 * ew));
    const fitX = (v) => x + (v - x) * scale;
    if (!o.r) fits("題字", s, fitX(x0 - ew), y, fitX(x0 + tot + ew), y + size);
    state.c.save();
    if (scale < 1) {
      state.c.translate(x, 0);
      state.c.scale(scale, 1);
      state.c.translate(-x, 0);
    }
    if (o.r) {
      const mx = x0 + tot / 2;
      state.c.translate(mx, cy);
      state.c.rotate(o.r);
      state.c.translate(-mx, -cy);
    }
    state.c.font = f;
    state.c.lineJoin = "round";
    const each = (draw) =>
      G.forEach((g) => {
        if (g.p <= 0) return;
        const z = lerp(o.from ?? 1.6, 1, eo(g.p));
        state.c.save();
        state.c.globalAlpha = clamp(g.p * 2.4) * (o.a ?? 1);
        state.c.translate(g.cx, cy);
        state.c.scale(z, z);
        state.c.transform(1, 0, -(o.skew || 0), 1, 0, 0);
        draw(g);
        state.c.restore();
      });
    if (o.drop)
      each((g) => {
        state.c.fillStyle = state.c.strokeStyle = o.drop[0];
        state.c.lineWidth = ew * 2;
        state.c.strokeText(g.ch, -g.m + o.drop[1], base + o.drop[2]);
      });
    for (const [col, w] of edges)
      each((g) => {
        state.c.strokeStyle = col;
        state.c.lineWidth = w * size;
        state.c.strokeText(g.ch, -g.m, base);
      });
    const fill = o.fill || "gold",
      paint =
        COLS[fill] || fill === "rain" || Array.isArray(fill)
          ? grad(state.c, -size * 0.44, size * 0.48, fill)
          : fill;
    each((g) => {
      state.c.fillStyle = paint;
      state.c.fillText(g.ch, -g.m, base);
    });
    state.c.restore();
    return tot;
  }
  // 金属の題字。引数は parody-st と同じ。col は silver・red・gold・green・blue・pink・rain
  const mcache = {};
  function metal(ch, size, col) {
    return (mcache[ch + size + col] ??= (() => {
      const f = font("title", size),
        t = mk(10, 10).getContext("2d");
      t.font = f;
      const u = t.measureText(ch),
        w = Math.ceil(u.width),
        P = Math.ceil(size * 0.42),
        X = P,
        Y = P + size * 0.93,
        lay = () => {
          const locale = mk(w + P * 2, Math.ceil(size * 1.12) + P * 2),
            localx = locale.getContext("2d");
          localx.font = f;
          localx.textBaseline = "alphabetic";
          localx.lineJoin = "round";
          localx.transform(1, 0, -0.16, 1, Y * 0.16, 0);
          return [locale, localx];
        },
        [b, y] = lay(),
        [e, x] = lay();
      y.shadowColor = "rgba(0,0,0,.75)";
      y.shadowBlur = size * 0.12;
      y.shadowOffsetY = size * 0.05;
      y.strokeStyle = "#12060a";
      y.lineWidth = size * 0.27;
      y.strokeText(ch, X, Y);
      const r = x.createLinearGradient(0, P, 0, Y);
      r.addColorStop(0, "#fff");
      r.addColorStop(0.5, "#8b93a2");
      r.addColorStop(0.55, "#f6f8fb");
      r.addColorStop(1, "#555d6b");
      x.strokeStyle = col === "silver" ? "#b1121b" : r;
      x.lineWidth = size * 0.16;
      x.strokeText(ch, X, Y);
      x.strokeStyle = "#1a0c10";
      x.lineWidth = size * 0.085;
      x.strokeText(ch, X, Y);
      x.fillStyle = grad(x, P + size * 0.06, Y + size * 0.06, col);
      x.fillText(ch, X, Y);
      const m = mk(e.width, e.height),
        q = m.getContext("2d");
      q.font = f;
      q.transform(1, 0, -0.16, 1, Y * 0.16, 0);
      q.fillStyle = "#000";
      q.fillText(ch, X, Y);
      q.setTransform(1, 0, 0, 1, 0, 0);
      q.globalCompositeOperation = "source-in";
      const n = mk(e.width, e.height),
        z = n.getContext("2d");
      for (let i = 0; i < size * 0.5; i++) {
        z.strokeStyle =
          hs(i + size) > 0.5 ? "rgba(255,255,255,.28)" : "rgba(0,0,0,.22)";
        z.lineWidth = 0.6 + hs(i + 3) * 1.6;
        const a = hs(i + 11) * e.width,
          b2 = hs(i + 13) * e.height,
          l = hs(i + 17) * size * 0.34;
        z.beginPath();
        z.moveTo(a, b2);
        z.lineTo(a + l, b2 - l * 0.5);
        z.stroke();
      }
      q.drawImage(n, 0, 0);
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.drawImage(m, 0, 0);
      return {
        b,
        e,
        P,
      };
    })());
  }
  function mtext(s, x, y, size, col = "gold", t = 1e9, o = {}) {
    const { tot, x0, G } = row(
        s,
        font("title", size),
        size,
        o.right ? x - size * 0.12 : o.mid ? x : x + size * 0.1,
        size * (o.gap ?? 0.2),
        {
          ...o,
          t,
        },
      ),
      cy = y + size * 0.55;
    fits(
      "金属の題字",
      s,
      x0 - size * 0.14,
      y,
      x0 + tot + size * 0.14,
      y + size,
    );
    for (const k of ["b", "e"])
      for (const { ch, p, cx, m } of G) {
        if (p <= 0 || " \u3000".includes(ch)) continue;
        const g = metal(ch, size, col),
          z = lerp(o.from ?? 1.6, 1, eo(p));
        state.c.save();
        state.c.globalAlpha = clamp(p * 2.4) * (o.a ?? 1);
        state.c.translate(cx, cy);
        state.c.scale(z, z);
        state.c.drawImage(g[k], -m - g.P, -size * 0.55 - g.P);
        state.c.restore();
      }
    if (o.flare)
      G.forEach(({ p, cx }, i) => {
        const f = 1 - seg(t, (o.at ?? 0) + (o.step ?? 0) * i + 120, 320);
        if (p >= 0.9 && f > 0)
          lit(() => glow(cx, cy, size * 1.05, "255,240,200", f * 0.5));
      });
    return tot;
  }
  // ドット文字。n は1ドットの画素数（整数）。字の高さは 16×n。edge を渡すと1ドットの縁取りが付く
  const dcache = {};
  function dotch(ch, col, edge) {
    return (dcache[ch + col + edge] ??= (() => {
      const { b, N } = glyph(ch),
        e = mk(N, N),
        x = e.getContext("2d"),
        on = (r, q) => r >= 0 && q >= 0 && r < N && q < N && b[r * N + q];
      if (edge) {
        x.fillStyle = edge;
        for (let r = 0; r < N; r++)
          for (let q = 0; q < N; q++)
            if (
              !on(r, q) &&
              (on(r - 1, q) ||
                on(r + 1, q) ||
                on(r, q - 1) ||
                on(r, q + 1) ||
                on(r - 1, q - 1) ||
                on(r + 1, q + 1) ||
                on(r - 1, q + 1) ||
                on(r + 1, q - 1))
            )
              x.fillRect(q, r, 1, 1);
      }
      x.fillStyle = col;
      for (let r = 0; r < N; r++)
        for (let q = 0; q < N; q++) if (on(r, q)) x.fillRect(q, r, 1, 1);
      return e;
    })());
  }
  function dots(s, x, y, n = 4, o = {}) {
    n = Math.max(1, Math.round(n));
    const L = s.split("\n"),
      t = o.t ?? 1e9,
      step = o.step ?? 0;
    let k = 0;
    const W1 = L.map((l) => [...l].reduce((a, ch) => a + glyph(ch).adv, 0) * n),
      lh = (o.lh ?? 20) * n,
      X0 = (w) => Math.round((o.right ? x - w : o.mid ? x - w / 2 : x) / n) * n,
      Y0 = Math.round(y / n) * n;
    fits(
      "ドット文字",
      s,
      Math.min(...W1.map(X0)),
      Y0,
      Math.max(...W1.map((w) => X0(w) + w)),
      Y0 + (L.length - 1) * lh + 16 * n,
    );
    state.c.save();
    state.c.imageSmoothingEnabled = false;
    for (const pass of o.edge ? [0, 1] : [1]) {
      k = 0;
      L.forEach((l, j) => {
        let X = X0(W1[j]);
        for (const ch of l) {
          const g = glyph(ch);
          if (t >= (o.at ?? 0) + step * k++ && ch !== " " && ch !== "\u3000")
            state.c.drawImage(
              dotch(ch, pass ? ink1(o.col) : o.edge, pass ? "" : o.edge),
              X - g.P * n,
              Y0 + j * lh - g.P * n,
              g.N * n,
              g.N * n,
            );
          X += g.adv * n;
        }
      });
    }
    state.c.restore();
  }
  // 時間で1字ずつ増える文字列
  const typed = (s, t, ms = 60) =>
    [...s].slice(0, Math.max(0, Math.floor(t / ms) + 1)).join("");
  // 筆文字：cut.py ink で作った白い筆の絵を、色と縁取りを付けた一枚に焼いて出す
  function ink(k, col = "gold", edge = "#1a0506") {
    const i = pick(k);
    if (!i) return null;
    return (cache["ink" + k + col + edge] ??= (() => {
      const w = i.naturalWidth,
        h = i.naturalHeight,
        P = 26,
        e = mk(w + P * 2, h + P * 2),
        x = e.getContext("2d"),
        dye = (f) => {
          const m = mk(w, h),
            q = m.getContext("2d");
          q.drawImage(i, 0, 0);
          q.globalCompositeOperation = "source-in";
          q.fillStyle = f(q);
          q.fillRect(0, 0, w, h);
          return m;
        };
      const d = dye(() => edge);
      x.shadowColor = "rgba(0,0,0,.6)";
      x.shadowBlur = 18;
      for (const r of [4, 8, 11])
        for (let a = 0; a < 16; a++)
          x.drawImage(
            d,
            P + Math.cos((a / 16) * 6.283) * r,
            P + Math.sin((a / 16) * 6.283) * r,
          );
      x.shadowColor = "transparent";
      x.drawImage(
        dye((q) => grad(q, 0, h, col)),
        P,
        P,
      );
      return e;
    })());
  }
  function brush(k, col, x, y, h, o = {}) {
    const i = pick(k),
      e = ink(k, col, o.edge);
    if (!e) return;
    const z = ((o.z ?? 1) * h) / i.naturalHeight;
    state.c.save();
    state.c.globalAlpha = clamp(o.a ?? 1);
    state.c.translate(x, y);
    state.c.rotate(o.r || 0);
    if (o.clip != null) {
      const cw = e.width * z;
      state.c.beginPath();
      state.c.rect(-cw / 2, -H, cw * o.clip, H * 2);
      state.c.clip();
    }
    state.c.drawImage(
      e,
      (-e.width * z) / 2,
      (-e.height * z) / 2,
      e.width * z,
      e.height * z,
    );
    state.c.restore();
  }

  /* ---------- 描画の部品：単純な図形 ---------- */
  function box(x, y, w, h, o = {}) {
    state.c.save();
    state.c.globalAlpha = o.a ?? 1;
    state.c.beginPath();
    state.c.roundRect(x, y, w, h, o.r ?? 12);
    if (o.fill !== "none") {
      state.c.fillStyle = o.fill || "#fff";
      state.c.fill();
    }
    if (o.edge) {
      state.c.strokeStyle = o.edge;
      state.c.lineWidth = o.ew ?? 6;
      state.c.stroke();
    }
    state.c.restore();
  }
  function poly(pts, o = {}) {
    state.c.save();
    state.c.globalAlpha = o.a ?? 1;
    state.c.lineJoin = "round";
    state.c.beginPath();
    pts.forEach(([x, y], i) =>
      i ? state.c.lineTo(x, y) : state.c.moveTo(x, y),
    );
    state.c.closePath();
    if (o.edge) {
      state.c.strokeStyle = o.edge;
      state.c.lineWidth = (o.ew ?? 6) * 2;
      state.c.stroke();
    }
    if (o.fill !== "none") {
      state.c.fillStyle = o.fill || "#fff";
      state.c.fill();
    }
    state.c.restore();
  }
  // 体力などのゲージ。v は今の量、ghost は減る前の量（0〜1）。flip で右端から左へ減る向きにする
  function gauge(x, y, w, h, v, o = {}) {
    const {
      ghost = v,
      flip = false,
      cols = ["#ffe45c", "#ff9d2e"],
      back: localback = "#7a2436",
      late = "#ffffff",
      edge = "#fff",
      ew = 6,
    } = o;
    state.c.save();
    state.c.fillStyle = edge;
    state.c.fillRect(x - ew, y - ew, w + ew * 2, h + ew * 2);
    state.c.fillStyle = localback;
    state.c.fillRect(x, y, w, h);
    const bar = (q, f) => {
      q = clamp(q);
      state.c.fillStyle = f;
      state.c.fillRect(flip ? x + w * (1 - q) : x, y, w * q, h);
    };
    bar(ghost, late);
    const g = state.c.createLinearGradient(0, y, 0, y + h);
    cols.forEach((s, i) => g.addColorStop(i / (cols.length - 1 || 1), s));
    bar(v, g);
    state.c.restore();
  }
  // NEXT を出す時刻。その場面の done と、enter で予約した効果音の鳴り終わりのうち、遅いほうの REST ミリ秒後。鳴り続ける音（loop）は数えない
  const cues = {},
    cue = (k) =>
      (cues[k + " " + mode] ??= (() => {
        const s = S[k];
        let e = s.done ?? 1200;
        try {
          s.enter?.((ms, f) => {
            const m = typeof f === "string" && D.sfx[f]?.[1];
            if (m && !m.loop) e = Math.max(e, ms + m.end);
          });
        } catch {}
        return e + REST;
      })());
  // ドット絵の画面で使う NEXT。n は1ドットの画素数、ox と oy は絵のドットの並びの始まり。動きも1ドットずつで、半透明は使わない
  const NEXTDOT = [
      "##...##.######.##...##.######",
      "###..##.######.##...##.######",
      "###..##.##......##.##....##..",
      "####.##.#####....###.....##..",
      "##.####.#####....###.....##..",
      "##..###.##......##.##....##..",
      "##..###.######.##...##...##..",
      "##...##.######.##...##...##..",
    ],
    NEXTARROW = ["##..", ".##.", "..##", "..##", ".##.", "##.."];
  function nextDots(u, x, y, n, ox, oy, col) {
    const localwide = 48,
      high = 11,
      L = ox + Math.round((x - ox - (localwide * n) / 2) / n) * n,
      T = oy + Math.round((y - oy - (high * n) / 2) / n) * n;
    fits("NEXT", "NEXT", L, T, L + localwide * n, T + high * n);
    if (u < 0) return;
    const cells = (M, X, Y, f) =>
        M.forEach((r, j) =>
          [...r].forEach((v, i) => v === "#" && f(X + i, Y + j)),
        ),
      arrow = (i, f) => cells(NEXTARROW, 33 + i * 5, 2, f),
      each = (f) => [0, 1, 2].forEach(f);
    const e = bake("NEXTのドット" + n, localwide * n, high * n, () => {
      const rim = (i, j) => {
          state.c.fillStyle = "#14182b";
          state.c.fillRect((i - 1) * n, (j - 1) * n, n * 3, n * 4);
        },
        localink = (s) => (i, j) => {
          state.c.fillStyle = s;
          state.c.fillRect(i * n, j * n, n, n);
        };
      cells(NEXTDOT, 1, 1, rim);
      each((i) => arrow(i, rim));
      /* E と X、T と矢印の間に残る隙間 */
      state.c.fillRect(15 * n, 4 * n, 2 * n, 2 * n);
      state.c.fillRect(31 * n, n, n, 4 * n);
      cells(NEXTDOT, 1, 1, localink("#ffffff"));
      each((i) => arrow(i, localink("#66709a")));
    });
    const beat = (u % 1100) / 1100,
      left =
        L +
        n * (beat > 0.2 && beat < 0.45 ? 1 : 0) -
        n * Math.round(6 * (1 - eo5(seg(u, 0, 320))));
    state.c.save();
    state.c.globalAlpha = 1;
    state.c.globalCompositeOperation = "source-over";
    state.c.filter = "none";
    put(e, left, T);
    each((i) => {
      const b = beat - 0.14 - i * 0.13;
      if (b > 0 && b < 0.38)
        arrow(i, (p, q) => {
          state.c.fillStyle = col;
          state.c.fillRect(left + p * n, T + q * n, n, n);
        });
    });
    state.c.restore();
  }
  // そのゲームの演出が終わった合図の「NEXT」。枠はなく、縁取りと影でどんな絵の上でも読める。x, y は中心で、画面のどこにでも置ける。矢印の向きへ少し滑って現れ、次のレバーまで矢印が流れ続ける
  function nextTag(t, o = {}) {
    const localat = cue(state.scene);
    if (o.dot)
      return nextDots(
        t - localat,
        o.x ?? 1430,
        o.y ?? 850,
        o.dot,
        o.ox ?? 0,
        o.oy ?? 0,
        o.col ?? "#ffd34d",
      );
    const { x = 1430, y = 850, size = 58, col = "#ffd34d" } = o,
      NAVY = "#14182b",
      ew = size * 0.13,
      pad = 30,
      step = size * 0.4,
      arrows = ew + size * 3.92,
      localwide2 = Math.round(arrows + step * 2 + size * 0.39 + ew),
      h = Math.round(size * 1.02),
      L = x - localwide2 / 2,
      T = y - h / 2;
    fits("NEXT", "NEXT", L, T, L + localwide2, T + h);
    if (t < localat) return;
    const arrow = (X, Y) => {
        const r = size * 0.27,
          w = size * 0.17;
        return [
          [X, Y - r],
          [X + w, Y - r],
          [X + w + r * 0.8, Y],
          [X + w, Y + r],
          [X, Y + r],
          [X + r * 0.8, Y],
        ];
      },
      each = (f) => [0, 1, 2].forEach(f);
    const e = bake(
      "NEXTの影" + size,
      localwide2 + pad * 2,
      h + pad * 2,
      (q) => {
        const flat = bake(
          "NEXT" + size,
          localwide2 + pad * 2,
          h + pad * 2,
          () => {
            const cy = pad + h / 2;
            each((i) =>
              poly(arrow(pad + arrows + i * step, cy), {
                fill: NAVY,
                edge: NAVY,
                ew,
              }),
            );
            title("NEXT", pad + ew + size * 0.08, cy - size / 2, size, {
              gap: 0.05,
              skew: 0.2,
              fill: "#ffffff",
              edges: [[NAVY, 0.26]],
            });
            each((i) =>
              poly(arrow(pad + arrows + i * step, cy), {
                fill: "#66709a",
              }),
            );
          },
        );
        q.filter =
          "drop-shadow(0 " + size * 0.05 + "px " + size * 0.09 + "px #000a)";
        put(flat);
      },
    );
    // 前に描いた物の透明度や合成の設定が残っていても、いつも同じに見えるようにする
    const u = t - localat,
      beat = (u % 1100) / 1100,
      a = seg(u, 0, 140),
      left =
        L -
        size * 0.7 * (1 - eo5(seg(u, 0, 320))) +
        5 * Math.sin(Math.PI * seg(beat, 0.1, 0.5));
    state.c.save();
    state.c.globalAlpha = a;
    state.c.globalCompositeOperation = "source-over";
    state.c.filter = "none";
    put(e, left - pad, T - pad);
    each((i) =>
      poly(arrow(left + arrows + i * step, y), {
        fill: col,
        a: a * Math.sin(Math.PI * seg(beat, 0.08 + i * 0.13, 0.5)),
      }),
    );
    state.c.restore();
  }
  return {
    sub,
    tate,
    balloon,
    title,
    mtext,
    dots,
    typed,
    ink,
    brush,
    box,
    poly,
    gauge,
    cue,
    nextTag,
  };
}
