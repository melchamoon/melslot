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
    ei,
    eio,
    back,
    font,
    glow,
    lit,
    embers,
    burst,
    pic,
    at,
    push,
    jolt,
    crop,
    bake,
    put,
    tate,
    nextTag,
    duck,
    INK,
    P2,
    pan,
    duel,
    deadline,
    dial,
    needle,
    TICKS,
  } = kit;
  S.clock = {
    tr: "zoom",
    len: 1300,
    enter(a) {
      a(0, () => duck(0.55, 0.2));
      for (const m of TICKS) a(m, "tick", m === TICKS[1] ? 1.15 : 1);
    },
    draw(t) {
      const s = push(t, 1.24, 1.4, 2600),
        d = PT.dial;
      pic("clock", s, d.u, d.v);
      const [x, y, k] = at("clock", s, d.u, d.v, d.u, d.v),
        R = d.r * H * k;
      // 秒針は1目盛りずつ、行きすぎて戻る
      let sec = 57;
      for (const m of TICKS) sec += t < m ? 0 : back(seg(t, m, 110));
      const mi = 39,
        hr = 16 + mi / 60; // 長針は1分ごとに進む時計として、39分の目盛りに止めておく

      const hands = (a, b, e) => {
        needle((hr / 12) * P2, 238, 24, 13, 50, a);
        needle((mi / 60) * P2, 398, 17, 7, 58, b);
        needle((sec / 60) * P2, 404, 5, 1, 96, e);
      };
      c.save();
      c.translate(x, y);
      c.scale(R / 450, R / 450);
      c.globalCompositeOperation = "multiply";
      put(dial(), -450, -450);
      c.save();
      c.translate(9, 12);
      c.globalAlpha = 0.26;
      hands("#5b4a55", "#5b4a55", "#5b4a55");
      c.restore();
      c.globalCompositeOperation = "source-over";
      hands("#26212b", "#26212b", "#c4202f");
      for (const [r, col] of [
        [21, "#26212b"],
        [14, "#c4202f"],
        [5, "#7d1420"],
      ]) {
        c.beginPath();
        c.arc(0, 0, r, 0, P2);
        c.fillStyle = col;
        c.fill();
      }
      c.restore();
      duel(0.4, 0.2, 0.18);
      embers(t, 14, ["255,190,120", "255,235,200"]);
    },
  };

  // 廊下の4歩。最後の一歩にも125msの寄りを残してから、メルへ切り替える。
  const FIRST_STEP = 145;
  S.hall = {
    tr: "whip",
    len: 1170,
    enter(a) {
      a(FIRST_STEP, "steps");
    },
    draw(t) {
      const n = (t - FIRST_STEP) / 300,
        k = Math.max(0, Math.floor(n)),
        s = 1.04 + 0.045 * (k + eo(clamp((n - k) * 2.4))) + (0.02 * t) / 1000,
        [x, y] = jolt(t - FIRST_STEP - k * 300, 9 + k * 3, 240);
      pan("hall", s, 0.58, 0.7, x * 0.4, y);
      duel(0.7, 0.16, 0.14);
      embers(t, 20, ["255,220,150", "255,255,255"], 0.7);
    },
  };

  // 顔に影が落ち、口の端が少しずつ上がる
  const MOUTH = [
    ["grin1", 420],
    ["grin2", 760],
    ["grin3", 1120],
  ];
  S.grin = {
    tr: "soft",
    bgm: [
      null,
      {
        at: 880,
        fade: 0.35,
      },
    ],
    done: 1600,
    enter(a) {
      a(200, "shade");
    },
    draw(t) {
      const s = push(t, 1.04, 1.16, 4200),
        fx = 0.62,
        fy = 0.44,
        show = (k) => pic(k, s, fx, fy);
      show("grin0");
      // 影は、上から下へ落ちてくる
      const p = eio(seg(t, 180, 420));
      if (p > 0) {
        const e = bake("veil", W, H, () => {}),
          x = e.getContext("2d");
        x.clearRect(0, 0, W, H);
        x.globalCompositeOperation = "source-over";
        const o = at("grin1", s, fx, fy, 0, 0),
          i = [o[0], o[1], o[2] * W];
        if (p < 1) {
          const m = lerp(-260, H + 20, p),
            localg = x.createLinearGradient(0, m, 0, m + 240);
          localg.addColorStop(0, "#000");
          localg.addColorStop(1, "rgba(0,0,0,0)");
          x.fillStyle = localg;
          x.fillRect(0, 0, W, H);
          x.globalCompositeOperation = "source-in";
          x.drawImage(
            ink0("grin1"),
            i[0],
            i[1],
            i[2],
            (i[2] * ink0("grin1").height) / ink0("grin1").width,
          );
          put(e);
        } else show("grin1");
      }
      for (const [k, m] of MOUTH.slice(1)) {
        const a = eio(seg(t, m - 130, 300));
        if (a > 0) {
          c.globalAlpha = a;
          pic(k, s, fx, fy);
          c.globalAlpha = 1;
        }
      }
      const g = seg(t, 1100, 500) * (0.75 + 0.25 * Math.sin(t * 0.0032));
      lit(() => {
        for (const e of [PT.eyeL, PT.eyeR]) {
          const [x, y] = at("grin3", s, fx, fy, e.u, e.v);
          glow(x, y, 74, "255,60,30", 0.5 * g);
          glow(x, y, 24, "255,210,150", 0.6 * g);
        }
      });
      duel(0.7 * seg(t, 200, 500), 0.2, 0.12);
      embers(t, 24, ["255,120,70", "255,190,120"]);
      nextTag(t, {
        y: 50,
      });
    },
  };
  const ink0 = (k) => bake("flat" + k, W, H, () => pic(k, 1, 0.5, 0.5));

  /* ---- 4G 16時40分 ---- */
  // 教室の引き戸。左へ走って開く
  const leaf = () =>
    bake("leaf", 560, 860, (x) => {
      const g = x.createLinearGradient(0, 0, 560, 0);
      g.addColorStop(0, "#a07d56");
      g.addColorStop(0.5, "#bd996c");
      g.addColorStop(1, "#a8845c");
      x.fillStyle = g;
      x.fillRect(0, 0, 560, 860);
      const w = x.createLinearGradient(110, 100, 430, 520);
      w.addColorStop(0, "#fdf0cf");
      w.addColorStop(1, "#e2d3b4");
      x.fillStyle = w;
      x.fillRect(110, 100, 340, 420);
      x.strokeStyle = "#3b2c22";
      x.lineWidth = 5;
      x.strokeRect(110, 100, 340, 420);
      x.strokeRect(3, 3, 554, 854);
      x.fillStyle = "#807970";
      x.fillRect(484, 520, 34, 130);
      x.strokeRect(484, 520, 34, 130);
      x.fillStyle = "#4a443f";
      x.fillRect(495, 536, 12, 98);
    });
  S.door = {
    tr: "flash",
    bgm: [
      "theme",
      {
        at: 0,
        fade: 0.02,
      },
    ],
    len: 1800,
    enter(a) {
      a(0, "door");
      a(760, "bag");
    },
    draw(t) {
      const [x, y] = jolt(t - 210, 26, 560),
        s = push(t, 1.03, 1.12, 3600),
        fx = 0.5,
        fy = 0.4;
      pan("door", s, fx, fy, x, y);
      // 0.21秒で開ききる。戸の動きは音の「ガラッ、ダン」に合わせる
      if (t < 210) {
        const a = at("door", s, fx, fy, PT.gate[0][0], PT.gate[0][1]),
          b = at("door", s, fx, fy, PT.gate[1][0], PT.gate[1][1]),
          w = b[0] - a[0],
          h = b[1] - a[1];
        // ナギの手は元絵で左の戸枠にまたがっている。開くまでは同じ枠の上側で隠す。
        const [left, top] = at("door", s, fx, fy, 0.224, 0.34);
        crop(
          "door",
          [0.224, 0.125, 0.027, 0.164],
          left,
          top,
          a[0] - left + 1,
          h * 0.19,
          {
            a: 1 - seg(t, 176, 34),
          },
        );
        c.save();
        c.beginPath();
        c.rect(a[0], a[1], w, h);
        c.clip();
        c.drawImage(leaf(), a[0] - w * 1.02 * ei(t / 210), a[1], w, h);
        c.restore();
      }
      embers(t, 34, ["255,225,140", "255,255,255", "255,200,110"], 0.7);
      burst(
        t - 210,
        ...at("door", s, fx, fy, PT.gate[0][0], 0.42).slice(0, 2),
        900,
        ["255,230,150", "255,255,255", "255,170,90"],
        50,
        1000,
        24,
      );
      // 2ゲーム目に書いた時刻を、同じ場所に同じ書き方で出す
      deadline(t - 300, "。");
    },
  };

  // 決め顔。目元の大写しから一気に引き、「計画どおり！」を縦に置く。次のレバーまでこの顔を残す
  const PULL = [620, 260],
    SAY = PULL[0] + PULL[1];
  S.kime = {
    tr: "flash",
    bgm: [
      null,
      {
        at: 0,
        fade: 0.25,
      },
    ],
    done: 1300,
    hold: 3000,
    enter(a) {
      a(0, "shade");
      a(SAY, "omen");
    },
    draw(t) {
      const p = eo(seg(t, ...PULL)),
        s = lerp(3.25, push(Math.max(0, t - SAY), 1.04, 1.13, 5200), p),
        E = PT.kimeEye,
        u = (E[0].u + E[1].u) / 2,
        v = E[0].v;
      // 大写しでは両目を画面のまん中に置き、口元は画面の下に隠しておく。引いた瞬間に笑みが見える
      const fx = u,
        fy = lerp(v - 0.035, v, p),
        [x, y] = jolt(t - SAY, 18, 480);
      pan("kime", s, fx, fy, x, y);
      duel(0.75, 0.2, 0.12);
      const g = 0.7 + 0.3 * Math.sin(t * 0.0034);
      lit(() => {
        for (const e of E) {
          const [a, b, k] = at("kime", s, fx, fy, e.u, e.v);
          glow(a + x, b + y, 46 * k, "255,80,30", 0.3 * g);
          glow(a + x, b + y, 15 * k, "255,215,150", 0.42 * g);
        }
      });
      embers(t, 26, ["255,120,70", "255,200,120"]);
      tate("計画どおり！", t, {
        x: 300,
        y: 77,
        size: 119,
        at: SAY,
        step: 26,
        weight: 900,
        ew: 0.175,
        edge: "#4c081b",
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* ---- 5G 種明かし ---- */
  // 漫画の吹き出し。縦長の丸に細いしっぽを付け、右下の線を太くして手描きの強弱を出す。漢字はゴシック、かなは明朝で組む
  const TALK = [1322, 372, 160, 330],
    TIP = [986, 331],
    TAIL = [246, 300],
    WORDS = ["さっき 電話で", "たのまれたから。"];
  const talk = () =>
    bake("talk", W, H, (x) => {
      const [cx, cy, rx, ry] = TALK,
        q = Array.from(
          {
            length: 360,
          },
          (_, i) => {
            const a = (i / 360) * P2,
              k = 1 + 0.007 * Math.sin(3 * a + 1) + 0.004 * Math.sin(5 * a),
              r = (v) => Math.sign(v) * Math.abs(v) ** 0.82;
            return [cx + rx * k * r(Math.cos(a)), cy + ry * k * r(Math.sin(a))];
          },
        );
      // しっぽの付け根のすぐ上から時計回りに一周し、付け根の下で終える
      const root = ([a, b]) => a < cx && b > TAIL[0] && b < TAIL[1],
        i0 = q.findIndex((v, i) => root(q[(i + 359) % 360]) && !root(v)),
        o = [...q.slice(i0), ...q.slice(0, i0)].filter((v) => !root(v)),
        A = o[0],
        B = o[o.length - 1];
      const line = () => {
        x.beginPath();
        o.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
        x.quadraticCurveTo(lerp(B[0], TIP[0], 0.5), TIP[1] - 2, ...TIP);
        x.quadraticCurveTo(
          lerp(A[0], TIP[0], 0.42),
          lerp(A[1], TIP[1], 0.72),
          ...A,
        );
        x.closePath();
      };
      x.lineJoin = "round";
      x.strokeStyle = x.fillStyle = INK;
      x.save();
      x.shadowColor = "rgba(70,40,20,.32)";
      x.shadowBlur = 26;
      x.shadowOffsetX = 8;
      x.shadowOffsetY = 12;
      x.translate(3, 4);
      line();
      x.fill();
      x.restore();
      x.save();
      x.translate(2.5, 3.5);
      line();
      x.lineWidth = 6;
      x.stroke();
      x.restore();
      line();
      x.lineWidth = 6;
      x.stroke();
      const g = x.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.62, "#ffffff");
      g.addColorStop(1, "#f1ecf3");
      x.fillStyle = g;
      line();
      x.fill();
      const E = 66,
        X = [cx + 44, cx - 44],
        Y = cy - E * 3.5;
      x.fillStyle = INK;
      x.textAlign = "center";
      x.textBaseline = "middle";
      WORDS.forEach((w, j) => {
        let y = Y;
        for (const ch of w) {
          if (ch === " ") {
            y += E * 0.36;
            continue;
          }
          const kana = /[ぁ-ん。]/.test(ch),
            dx = ch === "。" ? 0.6 : ch === "っ" ? 0.09 : 0,
            dy = ch === "。" ? -0.68 : ch === "っ" ? -0.08 : 0;
          x.font = kana
            ? font("serif", E * 0.98, 900)
            : font("sans", E * 0.95, 800);
          x.fillText(ch, X[j] + dx * E, y + dy * E);
          y += E * 1.02;
        }
      });
    });
  S.phone = {
    tr: "flash",
    bgm: [
      "light",
      {
        at: 0,
        fade: 0.02,
      },
    ],
    len: 2100,
    enter(a) {
      a(120, "hit", 0.7);
    },
    draw(t) {
      const s = push(t, 1.3, 1.37, 3200),
        fx = 0.56,
        fy = 0.385;
      pic("door", s, fx, fy);
      embers(t, 20, ["255,225,140", "255,255,255"], 0.6);
      const p = seg(t, 120, 230);
      if (p > 0) {
        const z = lerp(0.86, 1, back(p)),
          f = Math.sin(t * 0.0021) * 3;
        c.save();
        c.globalAlpha = clamp(p * 3);
        c.translate(TIP[0], TIP[1] + f);
        c.scale(z, z);
        c.translate(-TIP[0], -TIP[1]);
        put(talk());
        c.restore();
      }
    },
  };
  const STAMP = 300;
  S.cover = {
    tr: "flash",
    done: 1000,
    hold: 3200,
    enter(a) {
      a(STAMP, "cover");
    },
    draw(t) {
      const p0 = eio(seg(t, 110, 3600)),
        s = lerp(1.066, 1.15, p0),
        fx = lerp(0.5, 0.48, p0),
        fy = lerp(0.502, 0.48, p0),
        L = PT.label,
        [x, y, k] = at("cover", s, fx, fy, L.u, L.v);
      pic("cover", s, fx, fy);
      // 光は表紙の両脇から散らし、「予定表」を隠さない
      for (const localq of [-0.68, 0.68])
        burst(
          t - STAMP,
          x + localq * L.w * W * k,
          y,
          580,
          ["255,235,190", "255,255,255", "255,205,130"],
          13,
          440,
          14,
        );
      const p = seg(t, STAMP - 110, 110);
      if (p > 0) {
        const w = L.w * W * k,
          z = lerp(1.18, 1, eo(p));
        c.save();
        c.globalAlpha = clamp(p * 2.4);
        c.translate(x, y);
        c.rotate(L.r);
        c.scale(z, z);
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = font("serif", w * 0.297, 900);
        c.fillStyle = "#fff";
        c.fillText("予定表", 0, 0);
        c.restore();
      }
      embers(t, 18, ["255,225,150", "255,255,255"], 0.6);
      // 汗がゆっくり流れる
      const q = PT.sweat,
        [a, b] = at("cover", s, fx, fy, q.u, q.v),
        f = (t % 2600) / 2600;
      glow(
        a,
        b + f * 46 * k,
        9 * k,
        "255,255,255",
        0.8 * Math.sin(f * Math.PI),
      );
    },
  };
}
