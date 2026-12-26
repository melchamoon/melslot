import more from "./versus-1.js";
export default function install(kit) {
  const { W, H, c, clamp, eo, hs, sprite, bake, dots } = kit;
  // ストリートファイター門限。1ドットは4画素（仮想の画面は400×225）。動きも4画素きざみにして、本物のドット絵の動きに合わせる
  const N = 4,
    GY = 852,
    q = (v) => Math.round(v / N) * N,
    NX = 330,
    MX = 1270;
  // 絵の大きさ（ドット）
  const SZ = {
    ball: [66, 44],
    ball2: [66, 44],
    bang0: [151, 151],
    bang1: [151, 151],
    bang2: [151, 151],
    boom: [54, 54],
    hit0: [71, 71],
    hit1: [71, 71],
    hit2: [71, 71],
    "m-blow": [97, 77],
    "m-charge": [84, 116],
    "m-down": [103, 49],
    "m-face": [160, 166],
    "m-jump": [95, 92],
    "m-ken": [94, 114],
    "m-stand": [76, 123],
    "m-vs": [172, 166],
    "n-boom": [95, 126],
    "n-cross": [87, 121],
    "n-face": [118, 178],
    "n-flip": [113, 126],
    "n-stand": [77, 129],
    "n-vs": [154, 190],
    "n-wait": [77, 105],
    "n-win": [61, 136],
    plane: [80, 37],
  };
  const NAGI = ["#fffbd0", "#ffe45a", "#ffb52e", "#f5871e"],
    MEL = ["#ffffff", "#a8f0ff", "#5cc4ff", "#2f86e8"],
    RED = ["#fff3a0", "#ffc23a", "#ff7a2a", "#e02a2a"],
    DARK = "#241a3a";
  // 絵を4画素の升目に置く。幅や高さが奇数の絵も、背景のドットとずれないよう半ドット寄せる
  const fig = (k, x, y, o = {}) => {
    const [w, h] = SZ[k],
      turn = o.r && Math.abs(Math.sin(o.r)) > 0.5,
      [a, b] = turn ? [h, w] : [w, h],
      odd = (v, r) => (((v * N * r) % N) + N) % N;
    sprite(k, q(x) + odd(a, o.ax ?? 0.5), q(y) + odd(b, o.ay ?? 1), h * N, o);
  };
  const disc = (x, y, r, col) => {
    c.fillStyle = col;
    for (let j = -r; j <= r; j++) {
      const l = Math.round(Math.sqrt((r + 0.4) ** 2 - j * j));
      c.fillRect(q(x) - l * N, q(y) + j * N, (l * 2 + 1) * N, N);
    }
  };
  // 足元の影。足の裏が影の中に入るよう、足元の高さを中心に描く
  const shade = (x, y, w, a = 0.34) => {
    c.save();
    c.globalAlpha = a;
    c.fillStyle = "#3a3054";
    [
      [0.8, -3],
      [0.94, -2],
      [1, -1],
      [1, 0],
      [0.94, 1],
      [0.8, 2],
      [0.5, 3],
    ].forEach(([k, j]) =>
      c.fillRect(q(x - (w * k) / 2), q(y) + (j - 1) * N, q(w * k), N),
    );
    c.restore();
  };
  // 息づかい。腰から上だけを1ドット下げる。足は動かさない
  function man(k, x, y, t, o = {}) {
    const { waist = 0.5, ms = 420, ph = 0, still = false, shadow = 1 } = o,
      n = N,
      [w, h] = SZ[k],
      d = still ? 0 : Math.floor((t + ph) / ms) % 2,
      X = q(x),
      Y = q(y),
      cut = Y - h * n + Math.round(h * waist) * n;
    if (shadow) shade(X, Y, w * n * 1.02);
    if (!d) return fig(k, X, Y, o);
    c.save();
    c.beginPath();
    c.rect(0, cut, W, H);
    c.clip();
    fig(k, X, Y, o);
    c.restore();
    c.save();
    c.beginPath();
    c.rect(0, 0, W, cut + n);
    c.clip();
    fig(k, X, Y + n, o);
    c.restore();
  }
  // 胸像は下端が帯に隠れる。途中で分割せず、絵全体を1ドット上下する。
  function portrait(k, x, y, t, ms) {
    fig(k, x, y + (Math.floor(t / ms) % 2) * N);
  }
  // 四角い粒
  function chips(
    t,
    x,
    y,
    cols,
    n = 26,
    r = 300,
    d = 520,
    seed = 0,
    fall = 160,
  ) {
    const p = t / d;
    if (p < 0 || p > 1) return;
    for (let i = 0; i < n; i++) {
      const an = hs(i + seed) * 6.283,
        v = 0.3 + hs(i + seed + 50) * 0.7,
        e = eo(p),
        s =
          Math.max(
            1,
            (hs(i + seed + 90) < 0.4 ? 3 : 2) - (p > 0.45) - (p > 0.75),
          ) * N;
      c.fillStyle = cols[i % cols.length];
      c.fillRect(
        q(x + Math.cos(an) * r * v * e),
        q(y + Math.sin(an) * r * v * e * 0.8 + p * p * fall),
        s,
        s,
      );
    }
  }
  // 大きなドット文字。かなと漢字は dot 書体を整数倍にし、角の段差を埋めてから太らせる。英数字は形を計算で描く。
  // 倍率や大きさが違っても、画面の1ドットはいつも4画素になる。出る瞬間は白く光り、上から1拍で止まる
  const bits = (w, h, f) => {
    const b = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) b[y * w + x] = f(x, y) ? 1 : 0;
    return {
      w,
      h,
      b,
    };
  };
  const on = (g, x, y) =>
    x >= 0 && y >= 0 && x < g.w && y < g.h && g.b[y * g.w + x];
  // 斜めの段差を埋めながら2倍・3倍にする（Scale2x / Scale3x）
  const grow = (g, z) =>
    z === 1
      ? g
      : bits(g.w * z, g.h * z, (X, Y) => {
          const x = Math.floor(X / z),
            y = Math.floor(Y / z),
            i = X % z,
            j = Y % z,
            e = on(g, x, y),
            [u, d, l, r] = [
              on(g, x, y - 1),
              on(g, x, y + 1),
              on(g, x - 1, y),
              on(g, x + 1, y),
            ];
          const side = i === 0 ? l : i === z - 1 ? r : null,
            other = i === 0 ? r : l,
            vert = j === 0 ? u : j === z - 1 ? d : null,
            localback = j === 0 ? d : u;
          return side != null &&
            vert != null &&
            side === vert &&
            side !== localback &&
            vert !== other
            ? side
            : e;
        });
  // 太らせる。向かいの線まで2ドットを切るところは塗らず、濁点や漢字のすき間を残す
  const fat = (g, L) =>
    bits(
      g.w,
      g.h,
      (x, y) =>
        on(g, x, y) ||
        L.some(
          ([a, b]) =>
            on(g, x - a, y - b) &&
            ![1, 2].some((k) =>
              on(g, x + Math.sign(a) * k, y + Math.sign(b) * k),
            ),
        ),
    );
  const KANJI = /[\u4e00-\u9fff々]/;
  function kana(ch, z) {
    // 短い長音。まん中を4ドット×倍率だけ抜いて詰める
    if (ch === "ｰ") {
      const localg = kana("ー", z),
        m = Math.floor(localg.w / 2);
      return bits(localg.w, localg.h, (x, y) =>
        on(localg, x < m ? x : x + 4 * z, y),
      );
    }
    // 濁点は書体のままだと太らせたときに線とつながるので、清音の字を少し寄せて、すき間を空けて打つ
    const [base, mark] = ch.normalize("NFD");
    if (mark === "\u3099" && /[ァ-ヶ]/.test(ch)) {
      const localg2 = kana(base, z),
        s = z === 1 ? 1 : 0,
        dx = base === "ト" ? -4 : 0,
        ten = (x, y) =>
          [
            [15.6, 4.2],
            [18.6, 3.2],
          ].some(([a, b]) => {
            const v = (y + 0.5) / z - b,
              u = (x + 0.5) / z - a - dx - v * 0.45;
            return v >= 0 && v < 3.2 && u >= 0 && u < (s ? 1 : 1.7);
          }),
        R = z + (z > 1 ? 1 : 0);
      return bits(localg2.w, localg2.h, (x, y) => {
        if (ten(x, y)) return true;
        for (let j = -R; j <= R; j++)
          for (let i = -R; i <= R; i++) if (ten(x + i, y + j)) return false;
        return on(localg2, x + 2 * z, y - z);
      });
    }
    const e = bake("字" + ch, 24, 24, () =>
        dots(ch, 4, 4, 1, {
          col: "#ffffff",
        }),
      ),
      d = e.getContext("2d").getImageData(0, 0, 24, 24).data,
      g = grow(
        bits(24, 24, (x, y) => d[(y * 24 + x) * 4 + 3] > 128),
        z,
      ),
      L = [[0, 0]];
    if (z === 1) {
      if (!KANJI.test(ch)) L.push([1, 0]);
    } else {
      L.push([1, 0]);
      if (!KANJI.test(ch)) L.push([0, 1], [1, 1], [-1, 0], [0, -1]);
      if (!KANJI.test(ch) && z > 2)
        L.push([-1, 1], [1, -1], [2, 0], [2, 1], [0, 2], [1, 2]);
    }
    return fat(g, L);
  }
  // 英数字。h は高さ、t は線の太さ（ドット）
  const WIDE = {
    I: 0.3,
    ".": 0.3,
    1: 0.5,
    W: 1.16,
    Y: 0.86,
    V: 0.86,
    N: 0.84,
  };
  const SEG = {
    S: "afgcd",
    0: "abcdef",
    O: "abcdef",
    2: "abged",
    3: "abgcd",
    5: "afgcd",
    6: "afgedc",
    7: "abc",
    8: "abcdefg",
    9: "gfabcd",
    4: "fgbc",
    P: "efabg",
    U: "fedcb",
  };
  function latin(ch, h) {
    const bars = /[SP2-9]/.test(ch),
      t = Math.max(2, Math.round(h * (bars ? 0.2 : h < 12 ? 0.22 : 0.25))),
      w = Math.round(h * (WIDE[ch] ?? 0.76)),
      cut = Math.round(h * 0.16),
      slope = (x, y, x0, y0, x1, y1, localW) => {
        const p = (y - y0) / (y1 - y0);
        return (
          p >= 0 && p <= 1 && Math.abs(x - (x0 + (x1 - x0) * p)) <= localW / 2
        );
      };
    return bits(w, h, (X, Y) => {
      const x = X + 0.5,
        y = Y + 0.5,
        m = h / 2;
      if (ch === "I") return true;
      if (ch === ".") return y > h - w;
      if (ch === "1")
        return x > w - t || (y > h * 0.12 && y < h * 0.34 && x > w - t * 1.8);
      if (ch === "V")
        return (
          slope(x, y, t * 0.6, 0, w / 2, h, t * 1.15) ||
          slope(x, y, w - t * 0.6, 0, w / 2, h, t * 1.15)
        );
      if (ch === "Y")
        return (
          slope(x, y, t * 0.6, 0, w / 2, h * 0.58, t * 1.15) ||
          slope(x, y, w - t * 0.6, 0, w / 2, h * 0.58, t * 1.15) ||
          (y > h * 0.5 && Math.abs(x - w / 2) <= t / 2)
        );
      if (ch === "W")
        return [
          [t * 0.5, 0, w * 0.27, h],
          [w / 2, h * 0.2, w * 0.27, h],
          [w / 2, h * 0.2, w * 0.73, h],
          [w - t * 0.5, 0, w * 0.73, h],
        ].some((v) => slope(x, y, ...v, t * 0.95));
      if (ch === "N")
        return (
          x < t || x > w - t || slope(x, y, t * 0.7, 0, w - t * 0.7, h, t * 1.3)
        );
      if (ch === "K" && h < 12)
        return (
          x < t || (Math.abs(Math.abs(y - m) - (x - t) * 0.9) < 1.3 && x < w)
        );
      if (ch === "K")
        return (
          x < t ||
          slope(x, y, w - t * 0.7, 0, t * 0.9, h * 0.56, t * 1.3) ||
          slope(x, y, t * 1.2, h * 0.36, w - t * 0.65, h, t * 1.3)
        );
      // 残りは角を落とした7本の線の組み合わせ
      const s = SEG[ch];
      if (!s) throw Error("字形がありません: " + ch);
      const has = (k) => s.includes(k),
        dx = Math.min(x, w - x),
        dy = Math.min(y, h - y),
        left = x < w / 2,
        up = y < m,
        corner =
          (has(up ? "a" : "d") || ch === "U") &&
          has((left ? ["f", "e"] : ["b", "c"])[up ? 0 : 1]) &&
          !(ch === "U" && up);
      if (corner && dx + dy < cut) return false;
      if (has("a") && y < t) return true;
      if (has("d") && y > h - t) return true;
      if (has("g") && Math.abs(y - m) <= t / 2 && (ch !== "P" || dx + 0 >= 0))
        return true;
      if (x < t && (up ? has("f") : has("e"))) return true;
      if (x > w - t && (up ? has("b") : has("c"))) return true;
      // 内側の角にも1段の面取りを入れて、丸く見せる
      const ix = dx - t,
        iy = dy - t;
      return corner && ix >= 0 && iy >= 0 && ix + iy < cut * 0.5;
    });
  }
  // 1字の形、左右の余白、送り。z は かなの倍率、h は英数字の高さ
  const GL = {};
  const glyphOf = (ch, z, h) =>
    (GL[ch + z + "/" + h] ??= (() => {
      if (/[A-Z0-9.]/.test(ch)) {
        const localg3 = latin(ch, h);
        return {
          g: localg3,
          x: 0,
          y: 0,
          adv: localg3.w + Math.max(2, Math.round(h * 0.14)),
        };
      }
      const g = kana(ch, z);
      let l = g.w,
        r = 0;
      g.b.forEach(
        (v, i) => v && ((l = Math.min(l, i % g.w)), (r = Math.max(r, i % g.w))),
      );
      // 「！」「…」は字の幅に合わせて詰める。ほかのかなは同じ幅で並べる
      return /[！]/.test(ch)
        ? {
            g,
            x: l - 2 * z,
            y: 4 * z,
            adv: r - l + 4 * z,
          }
        : {
            g,
            x: 4 * z,
            y: 4 * z,
            adv: 16 * z - (z > 1 ? 1 : 0),
          };
    })());
  const PAD = 8;
  // 縁取りの太さ（ドット）。濃い縁 thick の外に、明るい縁 rim を1ドット足す
  const thickOf = (ch, z, h, o2) =>
    h > 30 && /[A-Z0-9.]/.test(ch) ? 3 : z > 1 || o2 ? 2 : 1;
  const near = (g, a, b, r) => {
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++)
        if (
          Math.abs(i) + Math.abs(j) <= r + (r > 1 ? 1 : 0) &&
          on(g, a - i, b - j)
        )
          return true;
    return false;
  };
  // 行ごとの左端と右端。右端は縁取りと影まで、左端は縁取りまで（明るい縁がない小さい字は、濃い縁を隣と共有するので塗りまで）
  const EDGE = {};
  const edgeOf = (ch, z, h, rim, o2) =>
    (EDGE[[ch, z, h, !!rim, o2]] ??= (() => {
      const { g, x, y } = glyphOf(ch, z, h),
        k = thickOf(ch, z, h, o2),
        out = rim ? k + 1 : k,
        l = {},
        r = {};
      for (let b = -PAD; b < g.h + PAD; b++)
        for (let a = -PAD; a < g.w + PAD; a++) {
          const o = near(g, a, b, out);
          if (rim ? o || (k > 1 && near(g, a - 1, b - 2, out)) : on(g, a, b))
            l[b - y] = Math.min(l[b - y] ?? 1e9, a - x);
          if (o || (k > 1 && near(g, a - 1, b - 2, out)))
            r[b - y] = Math.max(r[b - y] ?? -1e9, a - x);
        }
      return {
        l,
        r,
      };
    })());
  // 1行の並び。書体の字幅で送り、縁取りや影が前の字に掛かるときは、掛からなくなるまで右へ送る。
  // 字は2ドット下から出て止まるので、その間も掛からないだけ空ける。sway は、さらに上下に揺れる幅（ドット）
  const LINE = {};
  const lineOf = (s, z, h, gap, rim, o2, sway = 0) =>
    (LINE[[s, z, h, gap, !!rim, o2, sway]] ??= (() => {
      let x = 0;
      const L = [];
      for (const ch of s) {
        if (ch === " ") {
          x += /[A-Z0-9.]/.test(s[0]) ? Math.round(h * 0.42) : 7 * z;
          continue;
        }
        const e = glyphOf(ch, z, h),
          p = L.at(-1);
        if (p) {
          const A = edgeOf(p[0], z, h, rim, o2).r,
            l = edgeOf(ch, z, h, rim, o2).l;
          for (const b in l)
            for (let v = -sway; v <= sway + 2; v++)
              x = Math.max(x, p[1] + (A[+b + v] ?? -1e9) - l[b] + 1);
        }
        L.push([ch, x, e]);
        x += e.adv + gap;
      }
      return [L, x - gap];
    })());
  // 塗り：上のふちに光、下のふちに影、色の境目は市松にする。縁：濃い縁取り、明るい縁、右下の影
  const inkOf = (ch, z, h, e, cols, edge, rim, fill, hot, o2) =>
    bake(
      "墨" + [ch, z, h, cols, edge, rim, fill, hot, o2],
      e.g.w + PAD * 2,
      e.g.h + PAD * 2,
      (x) => {
        const g = e.g,
          put1 = (a, b, col) => {
            x.fillStyle = col;
            x.fillRect(a + PAD, b + PAD, 1, 1);
          };
        if (!fill) {
          const thick = thickOf(ch, z, h, o2),
            hit = (a, b, r) => near(g, a, b, r),
            out = rim ? thick + 1 : thick;
          for (let b = -PAD; b < g.h + PAD; b++)
            for (let a = -PAD; a < g.w + PAD; a++) {
              if (hit(a, b, thick)) put1(a, b, edge);
              else if (rim && hit(a, b, out)) put1(a, b, rim);
              else if (thick > 1 && hit(a - 1, b - 2, out)) put1(a, b, edge);
            }
          return;
        }
        const ys = [];
        g.b.forEach((v, i) => v && ys.push(Math.floor(i / g.w)));
        // 色の段は字ごとでなく行の高さで決め、「ー」や「…」も隣の字と同じ段にそろえる
        const latin1 = /[A-Z0-9.]/.test(ch),
          T = latin1 ? 0 : 5 * z,
          Bt = latin1 ? g.h : 19 * z,
          n = cols.length,
          low = shadeOf(cols[n - 1]);
        for (let b = 0; b < g.h; b++)
          for (let a = 0; a < g.w; a++) {
            if (!on(g, a, b)) continue;
            if (hot) {
              put1(a, b, "#ffffff");
              continue;
            }
            const p = clamp((b - T) / (Bt - T), 0, 0.999) * n,
              k = Math.floor(p),
              mix =
                (1 - (p - k)) * ((Bt - T) / n) <= 1 && k < n - 1 && (a + b) % 2;
            put1(
              a,
              b,
              !on(g, a, b - 1) && h + z > 1
                ? "#ffffff"
                : !on(g, a, b + 1) && (z > 1 || latin1)
                  ? low
                  : cols[k + (mix ? 1 : 0)],
            );
          }
      },
    );
  const shadeOf = (s) =>
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(parseInt(s.slice(i, i + 2), 16) * 0.68)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  function big(s, x, y, z, t, o = {}) {
    const {
        at: localat = 0,
        step = 45,
        cols = NAGI,
        edge = DARK,
        rim = "#ffffff",
        mid,
        right,
        wave = 0,
        gap = 0,
        h = 20,
        thick = 0,
      } = o,
      [L, w] = lineOf(s, z, h, gap, rim, thick, wave ? 4 : 0),
      X = q(mid ? x - (w * N) / 2 : right ? x - w * N : x);
    c.save();
    c.imageSmoothingEnabled = false;
    for (const fill of [0, 1])
      L.forEach(([ch, u, e], k) => {
        const a = t - localat - step * k;
        if (a < 0) return;
        const dy =
            (a < 45 ? 2 : 0) * N +
            (wave ? q(Math.sin(t / 130 + k * 1.1) * wave) : 0),
          i = inkOf(ch, z, h, e, cols, edge, rim, fill, fill && a < 60, thick);
        c.drawImage(
          i,
          X + (u - e.x - PAD) * N,
          q(y) + (-e.y - PAD) * N + dy,
          i.width * N,
          i.height * N,
        );
      });
    c.restore();
  }
  more({
    ...kit,
    N,
    GY,
    q,
    NX,
    MX,
    SZ,
    MEL,
    RED,
    DARK,
    fig,
    disc,
    shade,
    man,
    portrait,
    chips,
    kana,
    near,
    big,
  });
}
