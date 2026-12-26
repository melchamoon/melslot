import { W, H, clamp, lerp, seg, eo, hs, mk, dot, light } from "./palette.js";
export function drawing({ state, bad, im, D }) {
  const pick = (k) => {
    const i = im[k];
    if (i === undefined && !(k in D.img)) bad("画像がありません: " + k);
    return i?.naturalWidth ? i : null;
  };
  const crisp = (k) => D.pixel?.includes(k);
  /* ---------- 描画の部品：光 ---------- */
  const glow = (x, y, r, col = "255,255,255", a = 1) => {
    if (a <= 0 || r <= 0) return;
    state.c.globalAlpha = Math.min(1, a);
    state.c.drawImage(dot(col), x - r, y - r, r * 2, r * 2);
  };
  const lit = (f) => {
    state.c.save();
    state.c.globalCompositeOperation = "lighter";
    f();
    state.c.restore();
    state.c.globalAlpha = 1;
  };
  // 画面全体を明るい色で覆う。暗い色は使えない（画面を暗くする演出は失敗の合図なので）
  const wash = (col, a) => {
    if (a <= 0) return;
    if (light(col) < 0.35) {
      bad("wash に暗い色は使えません: " + col);
      return;
    }
    state.c.save();
    state.c.globalAlpha = Math.min(1, a);
    state.c.fillStyle = /^\d/.test(col) ? "rgb(" + col + ")" : col;
    state.c.fillRect(0, 0, W, H);
    state.c.restore();
  };
  const tint = (l, r, x0 = 0, x1 = W) => {
    const g = state.c.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, l);
    g.addColorStop(1, r);
    state.c.save();
    state.c.globalCompositeOperation = "lighter";
    state.c.fillStyle = g;
    state.c.fillRect(0, 0, W, H);
    state.c.restore();
  };
  function embers(t, n = 46, cols = ["255,190,90", "255,120,50"], up = 1) {
    lit(() => {
      for (let i = 0; i < n; i++) {
        const L = 1700 + hs(i) * 2200,
          p = (t / L + hs(i + 50)) % 1,
          x =
            hs(i + 9) * W +
            Math.sin(t * 0.0011 + i) * 46 +
            (hs(i + 3) - 0.5) * 170 * p,
          y = H * (1.06 - p * 1.15 * up);
        glow(
          x,
          y,
          5 + hs(i + 20) * 12,
          cols[i % cols.length],
          Math.sin(p * Math.PI) * 0.95,
        );
      }
    });
  }
  function heat(t, a = 1, cols = ["255,110,30", "255,170,60"]) {
    lit(() => {
      for (let i = 0; i < 16; i++) {
        const p = (t / (900 + hs(i) * 700) + hs(i + 7)) % 1;
        glow(
          ((i + 0.5) / 16) * W + Math.sin(t * 0.002 + i * 2) * 50,
          H + 70 - p * 190,
          190 * (1 - p * 0.5),
          cols[i % cols.length],
          (1 - p) * 0.3 * a,
        );
      }
    });
  }
  const fire = (t, a = 1) => {
    heat(t, a);
    embers(t);
  };
  function aura(t, x, y, rx, ry, cols, n = 40, a = 0.5, sp = 1, z = 1) {
    lit(() => {
      for (let i = 0; i < n; i++) {
        const p = ((t * sp) / (520 + hs(i) * 520) + hs(i + 31)) % 1,
          an = hs(i + 77) * Math.PI * 2,
          X =
            x +
            Math.cos(an) * rx * (1 - p * 0.35) +
            Math.sin(t * 0.004 + i) * 16,
          Y = y + Math.sin(an) * ry - p * ry * 1.25,
          r = z * (80 + hs(i + 5) * 110) * (1 - p * 0.5),
          al = Math.sin(Math.min(1, p * 1.25) * Math.PI) * a;
        if (al > 0) {
          state.c.globalAlpha = al;
          state.c.drawImage(
            dot(cols[i % cols.length]),
            X - r * 0.55,
            Y - r * 1.7,
            r * 1.1,
            r * 3.4,
          );
        }
      }
    });
  }
  function burst(t, x, y, d, cols, n = 60, r = 900, size = 26) {
    const p = t / d;
    if (p < 0 || p > 1) return;
    lit(() => {
      for (let i = 0; i < n; i++) {
        const an = hs(i + 1) * Math.PI * 2,
          v = 0.25 + hs(i + 2) * 0.75,
          q = eo(p);
        glow(
          x + Math.cos(an) * r * v * q,
          y + Math.sin(an) * r * v * q * 0.8 + p * p * 120,
          size * (0.5 + hs(i + 3)) * (1 - p * 0.6),
          cols[i % cols.length],
          (1 - p) ** 1.3,
        );
      }
    });
  }
  function ring(t, x, y, d, col = "255,255,255", r = 900) {
    const p = t / d;
    if (p < 0 || p > 1) return;
    lit(() => {
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        glow(
          x + Math.cos(a) * r * eo(p),
          y + Math.sin(a) * r * eo(p) * 0.72,
          130 * (1 - p * 0.4),
          col,
          (1 - p) * 0.45 * Math.min(1, p * 5),
        );
      }
    });
  }
  // 稲妻は、広くぼけた光を重ねて描く
  function bolt(x0, y0, x1, y1, seed, amp, col, w = 1, a = 1) {
    let p = [
      [x0, y0],
      [x1, y1],
    ];
    for (let k = 0, m = amp; k < 6; k++, m *= 0.55)
      p = p.flatMap((q, i) =>
        i
          ? [
              [
                (p[i - 1][0] + q[0]) / 2 +
                  (hs(seed + i * 3.1 + k * 17) - 0.5) * m,
                (p[i - 1][1] + q[1]) / 2 +
                  (hs(seed + i * 5.7 + k * 29) - 0.5) * m,
              ],
              q,
            ]
          : [q],
      );
    lit(() => {
      state.c.lineJoin = state.c.lineCap = "round";
      for (const [lw, al, cl] of [
        [74, 0.06, col],
        [52, 0.08, col],
        [34, 0.13, col],
        [20, 0.2, col],
        [12, 0.24, "255,255,255"],
        [6, 0.26, "255,255,255"],
      ]) {
        state.c.globalAlpha = Math.min(1, al * a);
        state.c.strokeStyle = "rgb(" + cl + ")";
        state.c.lineWidth = lw * w;
        state.c.beginPath();
        p.forEach(([x, y], i) =>
          i ? state.c.lineTo(x, y) : state.c.moveTo(x, y),
        );
        state.c.stroke();
      }
    });
  }
  // 集中線。step ミリ秒ごとにコマ送りする。r は中央の空きの大きさ
  function focus(t, o = {}) {
    const {
        x = W / 2,
        y = H * 0.45,
        r = 0.62,
        n = 84,
        col = "255,255,255",
        a = 0.8,
        step = 90,
        wide = 1,
      } = o,
      f = Math.floor(t / step) % 4;
    state.c.save();
    state.c.globalAlpha = a;
    state.c.fillStyle = "rgb(" + col + ")";
    state.c.beginPath();
    for (let i = 0; i < n; i++) {
      const s = i * 4.7 + f * 131,
        an = ((i + hs(s) * 0.9) / n) * Math.PI * 2,
        q = r * (1 + hs(s + 1) * 0.55),
        w = (0.004 + hs(s + 2) * 0.016) * wide,
        X = Math.cos(an),
        Y = Math.sin(an);
      state.c.moveTo(x + X * q * W * 0.56, y + Y * q * H * 0.62);
      state.c.lineTo(
        x + Math.cos(an - w) * W * 1.2,
        y + Math.sin(an - w) * W * 1.2,
      );
      state.c.lineTo(
        x + Math.cos(an + w) * W * 1.2,
        y + Math.sin(an + w) * W * 1.2,
      );
    }
    state.c.fill();
    state.c.restore();
  }
  // 速度線。dir は流れる向き（-1 で左へ）、ang は傾き（ラジアン）
  function speed(t, o = {}) {
    const {
      dir = -1,
      n = 46,
      col = "255,255,255",
      a = 0.55,
      y0 = 0,
      y1 = H,
      ang = 0,
      v = 1,
    } = o;
    state.c.save();
    state.c.translate(W / 2, H / 2);
    state.c.rotate(ang);
    state.c.translate(-W / 2, -H / 2);
    state.c.fillStyle = "rgb(" + col + ")";
    for (let i = 0; i < n; i++) {
      const L = 260 + hs(i) * 620,
        d = (420 + hs(i + 7) * 420) / v,
        p = (t / d + hs(i + 3)) % 1,
        x = dir < 0 ? lerp(W + 300, -L - 300, p) : lerp(-L - 300, W + 300, p),
        y = lerp(y0, y1, hs(i + 11)),
        h = 2 + hs(i + 5) * 7;
      state.c.globalAlpha = a * (0.35 + hs(i + 13) * 0.65);
      state.c.beginPath();
      state.c.moveTo(x, y);
      state.c.lineTo(x + L, y - h / 2);
      state.c.lineTo(x + L, y + h / 2);
      state.c.lineTo(x, y + h * 0.2);
      state.c.fill();
    }
    state.c.restore();
  }
  function confetti(t, o = {}) {
    const {
      n = 70,
      cols = ["#ff5f8f", "#ffd34d", "#58c8ff", "#7be08a", "#ffffff"],
      a = 1,
    } = o;
    state.c.save();
    for (let i = 0; i < n; i++) {
      const L = 2400 + hs(i) * 2200,
        p = (t / L + hs(i + 50)) % 1,
        x = hs(i + 9) * W + Math.sin(t * 0.0016 + i) * 70,
        y = -40 + p * (H + 80),
        q = 8 + hs(i + 2) * 12;
      state.c.save();
      state.c.globalAlpha = a * Math.min(1, (1 - p) * 6);
      state.c.translate(x, y);
      state.c.rotate(t * 0.002 * (hs(i + 4) - 0.5) * 3 + i);
      state.c.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 0.004 + i)));
      state.c.fillStyle = cols[i % cols.length];
      state.c.fillRect(-q / 2, -q / 2, q, q * 0.7);
      state.c.restore();
    }
    state.c.restore();
  }

  /* ---------- 描画の部品：絵 ---------- */
  const box0 = (i, s, fx, fy) => {
    const b = Math.max(W / i.naturalWidth, H / i.naturalHeight) * s,
      w = i.naturalWidth * b,
      h = i.naturalHeight * b;
    return [
      clamp(W / 2 - fx * w, W - w, 0),
      clamp(H / 2 - fy * h, H - h, 0),
      w,
      h,
    ];
  };
  // 一枚絵。s は拡大率（1で画面ちょうど）、fx・fy は寄る先（絵の中の割合）、dx・dy は揺れ
  function pic(k, s = 1, fx = 0.5, fy = 0.5, dx = 0, dy = 0) {
    const i = pick(k);
    if (!i) return;
    const [x, y, w, h] = box0(i, s, fx, fy);
    state.c.save();
    state.c.imageSmoothingEnabled = !crisp(k);
    state.c.drawImage(i, x + dx, y + dy, w, h);
    state.c.restore();
  }
  // 絵の中の位置（割合 u, v）が、pic と同じ s・fx・fy で画面のどこに来るか。[x, y, 倍率]
  const at = (k, s, fx, fy, u, v) => {
    const i = pick(k) || {
        naturalWidth: W,
        naturalHeight: H,
      },
      [x, y, w, h] = box0(i, s, fx, fy);
    return [x + u * w, y + v * h, w / W];
  };
  // ゆっくり寄る倍率。a から b へ、d ミリ秒。終わっても少しずつ寄り続け、止まって見えない
  const push = (t, a = 1.03, b = 1.12, d = 4600) =>
    lerp(a, b, eo(seg(t, 0, d))) +
    0.02 * (1 - Math.exp(-Math.max(0, t - d * 0.6) / 9000));
  const jolt = (t, a = 14, d = 420) => {
    if (t < 0) return [0, 0];
    const p = 1 - clamp(t / d);
    return [
      Math.sin(t * 0.09) * a * p * p,
      Math.cos(t * 0.117 + 1) * a * p * p,
    ];
  };
  // 切り抜いた人物や小物。足元（ax, ay）を x, y に置く。h は表示する高さ
  function sprite(k, x, y, h, o = {}) {
    const i = pick(k);
    if (!i) return;
    const w = (h * i.naturalWidth) / i.naturalHeight,
      {
        ax = 0.5,
        ay = 1,
        a = 1,
        r = 0,
        flip = false,
        sx = 1,
        sy = 1,
        shadow = 0,
      } = o;
    if (shadow) {
      state.c.save();
      state.c.globalAlpha = 0.28 * a;
      state.c.fillStyle = "#3a2a30";
      state.c.beginPath();
      state.c.ellipse(x, y, w * 0.34 * shadow, h * 0.035 * shadow, 0, 0, 7);
      state.c.fill();
      state.c.restore();
    }
    state.c.save();
    state.c.imageSmoothingEnabled = !crisp(k);
    state.c.globalAlpha = clamp(a);
    state.c.translate(x, y);
    state.c.rotate(r);
    state.c.scale((flip ? -1 : 1) * sx, sy);
    state.c.drawImage(i, -w * ax, -h * ay, w, h);
    state.c.restore();
  }
  // 絵の一部だけを置く。r は切り出す範囲 [左, 上, 幅, 高さ]（絵の中の割合）、x, y は置く場所の左上
  function crop(k, r, x, y, w, h, o = {}) {
    const i = pick(k);
    if (!i) return;
    state.c.save();
    state.c.imageSmoothingEnabled = !crisp(k);
    state.c.globalAlpha = clamp(o.a ?? 1);
    state.c.drawImage(
      i,
      r[0] * i.naturalWidth,
      r[1] * i.naturalHeight,
      r[2] * i.naturalWidth,
      r[3] * i.naturalHeight,
      x,
      y,
      w,
      h,
    );
    state.c.restore();
  }
  // ドット絵。1ドットを n 画素の整数倍で置く
  function pix(k, x, y, n = 5, o = {}) {
    const i = pick(k);
    if (!i) return;
    n = Math.max(1, Math.round(n));
    sprite(
      k,
      Math.round(x / n) * n,
      Math.round(y / n) * n,
      i.naturalHeight * n,
      o,
    );
  }
  // 同じ key の絵は一度だけ作って使い回す。f(x) の x は作る絵の描画先。中で部品を呼ぶとそこに描かれる
  const cache = {};
  const bake = (key, w, h, f) =>
    (cache[key] ??= (() => {
      const e = mk(w, h),
        x = e.getContext("2d"),
        o = state.c;
      state.c = x;
      try {
        f(x);
      } finally {
        state.c = o;
      }
      return e;
    })());
  const soft = (k, b = 9, s = 1) =>
    bake("soft" + k + b + s, W, H, (x) => {
      x.filter = "blur(" + b + "px)";
      pic(k, 1.08 * s);
    });
  const put = (e, x = 0, y = 0, w = e.width, h = e.height) =>
    state.c.drawImage(e, x, y, w, h);
  return {
    pick,
    glow,
    lit,
    wash,
    tint,
    embers,
    heat,
    fire,
    aura,
    burst,
    ring,
    bolt,
    focus,
    speed,
    confetti,
    pic,
    at,
    push,
    jolt,
    sprite,
    crop,
    pix,
    cache,
    bake,
    soft,
    put,
  };
}
