import { W, H, lerp, eo, eio, hs, mk } from "./palette.js";
export function transition({ state }) {
  let tiny = null;
  const mosaic = (src, b) => {
    tiny ??= mk(W / 8, H / 8);
    const w = Math.max(2, Math.round(W / b)),
      h = Math.max(2, Math.round(H / b)),
      x = tiny.getContext("2d");
    x.clearRect(0, 0, tiny.width, tiny.height);
    x.drawImage(src, 0, 0, w, h);
    state.c.save();
    state.c.imageSmoothingEnabled = false;
    state.c.drawImage(tiny, 0, 0, w, h, 0, 0, W, H);
    state.c.restore();
  };
  const TR = {
    flash(t, prev, draw) {
      draw();
      if (prev && t < 70) {
        state.c.globalAlpha = 1 - t / 70;
        state.c.drawImage(prev, 0, 0);
        state.c.globalAlpha = 1;
      }
    },
    fade(t, prev, draw, localD = 420) {
      draw();
      if (prev && t < localD) {
        state.c.globalAlpha = 1 - eio(t / localD);
        state.c.drawImage(prev, 0, 0);
        state.c.globalAlpha = 1;
      }
    },
    soft(t, prev, draw) {
      TR.fade(t, prev, draw, 220);
    },
    // 同じ絵のまま、その瞬間から替わる。レバーで物が折れる、割れるなど
    cut(t, prev, draw) {
      draw();
    },
    zoom(t, prev, draw) {
      draw();
      if (prev && t < 260) {
        const p = t / 260;
        for (let i = 0; i < 5; i++) {
          const z = 1 + eo(p) * (0.5 + i * 0.16);
          state.c.globalAlpha = (1 - p) * (i ? 0.26 : 0.8);
          state.c.drawImage(
            prev,
            W / 2 - (W * z) / 2,
            H / 2 - (H * z) / 2,
            W * z,
            H * z,
          );
        }
        state.c.globalAlpha = 1;
      }
    },
    slide(t, prev, draw, dx, dy) {
      const localD2 = 280;
      if (!prev || t >= localD2) {
        draw();
        return;
      }
      const p = eio(t / localD2),
        x = -W * p * dx,
        y = -H * p * dy,
        v = Math.sin(p * Math.PI);
      state.c.save();
      state.c.translate(x + W * dx, y + H * dy);
      draw();
      state.c.restore();
      state.c.drawImage(prev, x, y);
      for (let i = 1; i < 6; i++) {
        state.c.globalAlpha = 0.2 * v;
        state.c.drawImage(prev, x + i * 34 * dx * v, y + i * 26 * dy * v);
        state.c.drawImage(prev, x - i * 34 * dx * v, y - i * 26 * dy * v);
      }
      state.c.globalAlpha = 1;
    },
    whip(t, p, d) {
      TR.slide(t, p, d, 1, 0);
    },
    whipR(t, p, d) {
      TR.slide(t, p, d, -1, 0);
    },
    whipU(t, p, d) {
      TR.slide(t, p, d, 0, 1);
    },
    whipD(t, p, d) {
      TR.slide(t, p, d, 0, -1);
    },
    // 右から左へ紙をめくる
    page(t, prev, draw) {
      const localD3 = 560;
      draw();
      if (!prev || t >= localD3) return;
      const p = eio(t / localD3),
        f = lerp(W + 60, -420, p),
        k = 70,
        b = Math.min(300, (W - f) * 0.42),
        line = (x) => [
          [x + k, 0],
          [x - k, H],
        ];
      state.c.save();
      state.c.beginPath();
      state.c.moveTo(-10, -10);
      line(f).forEach(([x, y]) => state.c.lineTo(x, y));
      state.c.lineTo(-10, H + 10);
      state.c.closePath();
      state.c.clip();
      state.c.drawImage(prev, 0, 0);
      state.c.restore();
      const g = state.c.createLinearGradient(f - b, 0, f + 20, 0);
      g.addColorStop(0, "#fffdf6");
      g.addColorStop(0.55, "#efe8da");
      g.addColorStop(0.85, "#fffefa");
      g.addColorStop(1, "#cfc6b4");
      state.c.save();
      state.c.shadowColor = "rgba(60,40,30,.35)";
      state.c.shadowBlur = 34;
      state.c.fillStyle = g;
      state.c.beginPath();
      state.c.moveTo(f + k, 0);
      state.c.lineTo(f - k, H);
      state.c.quadraticCurveTo(
        f - k - b * 0.5,
        H - 30,
        f - k - b * 0.82,
        H - 70,
      );
      state.c.lineTo(f + k - b, -10);
      state.c.closePath();
      state.c.fill();
      state.c.restore();
    },
    // 画面が粗いドットに崩れて、次の絵に組み上がる
    mosaic(t, prev, draw) {
      const localD4 = 480;
      if (!prev || t >= localD4) {
        draw();
        return;
      }
      const p = t / localD4,
        b = [10, 20, 40, 64][
          Math.min(3, Math.floor((p < 0.5 ? p : 1 - p) * 8))
        ];
      if (p < 0.5) mosaic(prev, b);
      else {
        draw();
        mosaic(state.c.canvas, b);
      }
    },
    // 横縞ごとにずれながら入れ替わる
    slice(t, prev, draw) {
      const localD5 = 360;
      draw();
      if (!prev || t >= localD5) return;
      const p = t / localD5,
        n = 30,
        f = Math.floor(t / 45);
      for (let i = 0; i < n; i++) {
        if (hs(i * 3.3) < p * 1.05) continue;
        const h = H / n,
          x = (hs(i + f * 17) - 0.5) * 260 * p;
        state.c.drawImage(prev, 0, i * h, W, h, x, i * h, W, h);
      }
    },
    // 色の帯が斜めに通り過ぎる。色は場面の bands で変えられる
    bands(t, prev, draw, cols) {
      const localD6 = 440;
      if (!prev || t >= localD6) {
        draw();
        return;
      }
      const p = eio(t / localD6),
        n = cols.length,
        w = 230,
        k = 260,
        x = lerp(-k - n * w, W + k, p),
        cut = (q, f) => {
          state.c.save();
          state.c.beginPath();
          state.c.moveTo(q + k, 0);
          state.c.lineTo(W * 3, 0);
          state.c.lineTo(W * 3, H);
          state.c.lineTo(q - k, H);
          state.c.closePath();
          state.c.clip();
          f();
          state.c.restore();
        };
      draw();
      cols.forEach((s, i) =>
        cut(x + i * w, () => {
          state.c.fillStyle = s;
          state.c.fillRect(0, 0, W, H);
        }),
      );
      cut(x + n * w, () => state.c.drawImage(prev, 0, 0));
    },
  };
  return {
    TR,
  };
}
