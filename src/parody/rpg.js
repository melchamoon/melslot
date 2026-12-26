export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    PT,
    lerp,
    seg,
    eo,
    eio,
    hs,
    grad,
    wash,
    crop,
    bake,
    dots,
    nextTag,
    music,
  } = kit;
  // 月曜日があらわれた！ 場面の時刻 t は、場面が始まってからのミリ秒
  // 絵の世界は1ドット＝3画素で、画面は約533×300ドット。人物の位置は 384×216 を基準にした値を q() でドットに直し、
  // 512×288ドットの範囲を画面の中央（左に11、上に6ドット空けた所）に置く。まわりの余白は、広げた背景で埋まる
  const DOT = 3;
  const LEFT = 11;
  const TOP = 6;
  const q = (v) => Math.round((v * 4) / 3);
  const world = (draw) => {
    c.save();
    c.scale(DOT, DOT);
    c.imageSmoothingEnabled = false;
    draw();
    c.restore();
  };

  /* ---------- 人物 ---------- */
  // 値を dot の倍数にそろえる。人物の絵は1ドット＝6画素（dot は2）なので、動きも6画素ずつにする
  const snap = (v, dot) => Math.round(v / dot) * dot;
  // 影：人物の絵の1ドットと同じ太さ（2）の横線を重ねた楕円
  function blob(x, y, rx, ry, a) {
    c.fillStyle = "rgba(24,36,14," + a + ")";
    for (let j = -snap(ry, 2); j <= ry; j += 2) {
      const w = snap(rx * Math.sqrt(1 - (j / (ry + 0.6)) ** 2), 2);
      c.fillRect(snap(x + 1, 2) - 1 - w, snap(y, 2) + j, w * 2, 2);
    }
  }
  // 足は地面に固定し、体は膝から上だけを dip ドット沈める。影は、絵から読み取った靴底の位置（demo.json の points）に置く
  // hop は跳んだ高さで、影は地面に残って小さくなる
  function stand(k, x, y, dip, hop = 0, sway = 0) {
    const { img, dot, w, h, knee, base, feet } = PT[k];
    // 背景（同じ6画素で、左へ1ずらして描く）の升目にそろえる
    const left = snap(x - w / 2 + 1, dot) - 1;
    const top = snap(y - base, dot);
    hop = snap(hop, dot);
    dip = snap(dip, dot);
    const a = feet[0][0];
    const b = feet.at(-1)[1];
    const far = 1 - Math.min(0.5, hop / q(60));
    blob(
      left + (a + b) / 2,
      top + base - q(2),
      ((b - a) / 2 + q(7)) * far,
      q(4),
      0.26,
    );
    for (const [l, r, sole] of feet)
      blob(
        left + (l + r) / 2,
        top + sole,
        ((r - l) / 2 + q(2)) * far,
        q(2),
        0.42,
      );
    crop(
      img,
      [0, knee / h, 1, (h - knee) / h],
      left,
      top - hop + knee,
      w,
      h - knee,
    );
    crop(
      img,
      [0, 0, 1, knee / h],
      left + snap(sway, dot),
      top - hop + dip,
      w,
      knee,
    );
  }
  // 背景と3人。dx は立ち位置からのずれ、sun は祝日の光の強さ
  function field(t, o = {}) {
    const {
      form = "boss",
      bossX = 0,
      shake = 0,
      mel = {},
      nagi = {},
      sun = 0,
    } = o;
    world(() => crop("p-bg", [0, 0, 1, 1], -1, 0, 536, 300));
    wash("#fff3c8", sun * 0.55);
    if (form === "holiday") paper(t); // 紙吹雪は人物と日めくりの後ろを通す
    world(() => {
      const sway = (period, n) =>
        Math.round(((1 + Math.sin(t / period)) / 2) * n);
      if (bossX > -150) {
        // 足と影は動かさず、上体だけを背景と同じ1ドットずつ揺らす
        const jx = shake * [0, -2, 0, 2][Math.floor(t / 48) % 4];
        const dip = form === "holiday" ? sway(190, q(2)) : sway(420, q(1));
        stand(form, q(118 + bossX) + LEFT, q(159) + TOP, dip, 0, jx);
      }
      for (const [k, p, x, y] of [
        ["mel", mel, 280, 140],
        ["nagi", nagi, 338, 158],
      ]) {
        const hop = p.hop || 0;
        const dip = hop ? 0 : Math.round((1 + Math.sin(t / 300 + x)) / 2) * 2;
        stand(k, q(x + (p.dx || 0)) + 7 + LEFT, q(y) + TOP, dip, q(hop));
      }
    });
  }
  // at から d ミリ秒かけて、高さ h まで跳んで下りる
  const jump = (t, localat, d, h) =>
    t <= localat || t >= localat + d
      ? 0
      : Math.sin(((t - localat) / d) * Math.PI) * h;

  /* ---------- 窓と文字。文字は1ドット＝4画素、枠と影は3画素の格子 ---------- */
  const NAVY = "#101a3c";
  const YELLOW = "#ffe27a";
  // 影付きのドット文字。o.t と o.at・o.step で1字ずつ出す
  function text(s, x, y, o = {}) {
    c.save();
    c.translate(DOT, DOT);
    dots(s, x, y, 4, {
      ...o,
      col: NAVY,
    });
    c.restore();
    c.save();
    c.translate(1, 1);
    dots(s, x, y, 4, o);
    c.restore();
    dots(s, x, y, 4, o);
  }
  function pane(x, y, w, h) {
    c.fillStyle = "#fff";
    c.fillRect(x + 6, y, w - 12, h);
    c.fillRect(x, y + 6, w, h - 12);
    c.fillStyle = grad(c, y, y + h, ["#3550b4", "#16235f"]);
    c.fillRect(x + 6, y + 6, w - 12, h - 12);
    c.fillStyle = "#8fa4ea";
    c.fillRect(x + 6, y + 6, w - 12, 3);
    c.fillRect(x + 6, y + 6, 3, h - 12);
  }
  // 右下の窓。左の文の窓と枠を接して並べる。体力の代わりに「やるき」を出す。月曜日の前では残りわずか
  const LOW = [2, 1];
  // 320px幅でも「1」が消えないように1ドット5画素の数字を太らせ、3桁でも字間を取る
  function score(value, y, col) {
    const s = String(value);
    for (let i = 0; i < s.length; i++) {
      const x = 1518 - (s.length - 1 - i) * 45;
      for (const [dx, dy, localink] of [
        [5, 5, NAVY],
        [s[i] === "1" ? 5 : 3, 0, col],
        [0, 2, col],
        [0, 0, col],
      ]) {
        c.save();
        c.translate(x + dx, y + dy);
        dots(s[i], 0, 0, 5, {
          col: localink,
        });
        c.restore();
      }
    }
  }
  function status(spirit = LOW, active = -1) {
    pane(1052, 675, 536, 213);
    ["める", "ナギ"].forEach((name, i) => {
      const y = 690 + i * 96;
      text(name, 1084, y, {
        col: i === active ? "#80ffff" : "#fff",
      });
      text("やるき", 1228, y, {
        col: YELLOW,
      });
      const full = spirit[i] === 999;
      score(spirit[i], y - 8, full ? YELLOW : "#fff");
      // 数字の下の細いゲージ。少なくても1目盛りは残す
      c.fillStyle = "#fff";
      c.fillRect(1228, y + 71, 333, 15);
      c.fillStyle = NAVY;
      c.fillRect(1231, y + 74, 327, 9);
      const width = Math.max(
        6,
        Math.round((327 * spirit[i]) / 999 / DOT) * DOT,
      );
      c.fillStyle = full ? "#ffac20" : "#ffc93c";
      c.fillRect(1231, y + 74, width, 9);
      if (full) {
        c.fillStyle = "#fff5a0";
        c.fillRect(1231, y + 74, width, 3);
      }
    });
  }
  // 上の細い窓。行動の名前を、行動している間だけ出す
  function action(name, t, out) {
    if (t >= out) return;
    c.save();
    c.globalAlpha = seg(t, 0, 120) * (1 - seg(t, out - 120, 120));
    pane(600, 24, 400, 96);
    text(name, 800 - name.length * 32, 40);
    c.restore();
  }
  // 左下の窓の台本。1ページは { at: 出す時刻, lines: 行, keep: 前のページから残す行数, col }。新しい字を42ミリ秒ごとに足す
  const TYPE = 42;
  const HIT = 520; // 「こうげき！」が出そろった瞬間に打撃と「0」
  const TURNS = [720, 1070, 1420];
  const NOTICE = 1720;
  const ROLL = 2650; // 1.08秒の連打とNEXTまでの0.3秒を4.1秒以内に収める
  const ROLL_END = ROLL + 1080;
  const SCRIPT = {
    appear: [
      {
        at: 1000,
        lines: ["月曜日が あらわれた！"],
      },
    ],
    attack: [
      {
        at: 0,
        lines: ["めるちゃもの こうげき！"],
      },
      {
        at: 1050,
        lines: ["めるちゃもの こうげき！", "月曜日は びくともしない！"],
        keep: 1,
      },
    ],
    calendar: [
      {
        at: 0,
        lines: ["ナギは カレンダーを しらべた！"],
      },
      {
        at: NOTICE,
        lines: ["ナギは カレンダーを しらべた！", "ナギ「……まって。」"],
        keep: 1,
      },
      {
        at: ROLL,
        lines: ["ナギ「きょうって……」"],
      },
    ],
    holiday: [
      {
        at: 0,
        lines: ["なんと 月曜日は", "しゅくじつ だった！"],
      },
      {
        at: 2140,
        lines: ["ゆめの 3れんきゅうを", "てにいれた！"],
        col: YELLOW,
      },
    ],
  };
  function message(t, pages) {
    pane(12, 675, 1040, 213);
    const page = pages.filter((p) => t >= p.at).at(-1);
    if (!page) return;
    let localat2 = page.at + TYPE;
    page.lines.forEach((line, i) => {
      const kept = i < (page.keep || 0);
      text(line, 48, 702 + i * 86, {
        t,
        at: kept ? -1e9 : localat2,
        step: kept ? 0 : TYPE,
        col: page.col,
      });
      if (!kept) localat2 += line.length * TYPE;
    });
    // 下矢印はこのまま文が続くときだけ。次のレバーを待つ合図は右上のNEXTに絞る
    if (
      page !== pages.at(-1) &&
      t >= localat2 &&
      Math.floor((t - localat2) / 350) % 2 === 0
    ) {
      c.fillStyle = "#fff";
      for (let i = 0; i < 4; i++)
        c.fillRect(980 + i * 6, 846 + i * 6, 48 - i * 12, 6);
    }
  }
  // 文字送りの音。2字に1回鳴らす
  function blips(a, pages) {
    for (const { at: localat3, lines, keep = 0 } of pages) {
      const before = lines.slice(0, keep).join("").length;
      const total = lines.join("").length;
      for (let n = before + 1; n <= total; n++)
        if (n % 2) a(localat3 + (n - before) * TYPE, "blip");
    }
  }

  /* ---------- 小物 ---------- */
  // 日めくりカレンダー。show は出てくる進み具合、day は見えている日。
  // flip はめくっている途中の進み具合（0なら止まっている）で、その間は前の日 prev の紙が下から上へめくれていく
  const DAY = {
    金: ["#50648e", "#27304a"],
    土: ["#3f7fe0", "#2f6bd0"],
    日: ["#e33b3b", "#e33b3b"],
    月: ["#50648e", "#27304a"],
    祝: ["#e33b3b", "#e33b3b"],
  };
  function calendar(show, day, prev = day, flip = 0) {
    if (show <= 0) return;
    const x = 849; // 書類・ビーチボールと、めるのスティックの間
    const y = 267 - Math.round((93 * show) / DOT) * DOT;
    const rect = (col, dx, dy, w, h) => {
      c.fillStyle = col;
      c.fillRect(x + dx, y + dy, w, h);
    };
    c.save();
    c.globalAlpha = Math.min(1, show * 1.6);
    rect("#31234088", 6, 6, 189, 207);
    rect("#2a2030", -3, -3, 189, 207);
    rect("#fffdf2", 0, 0, 183, 201);
    const glyph = (d) => {
      c.save();
      c.translate(x + 27, y + 60);
      dots(d, 0, 0, 8, {
        col: DAY[d][1],
      });
      c.restore();
    };
    const turning = flip > 0 && flip < 1;
    rect(DAY[turning ? prev : day][0], 0, 0, 183, 48);
    for (const dx of [33, 84, 135]) rect("#fffdf2", dx, 12, 15, 15);
    glyph(day);
    if (turning) {
      const h = Math.round((153 * (1 - flip)) / DOT) * DOT;
      c.save();
      c.beginPath();
      c.rect(x, y + 48, 183, h);
      c.clip();
      rect("#fffdf2", 0, 48, 183, h);
      glyph(prev);
      // めくれ上がった紙の裏
      rect("#e9e2cc", 0, 48 + h - 18, 183, 18);
      c.restore();
      rect("#b9ae90", 0, 48 + h, 183, 3);
    }
    c.restore();
  }
  // ダメージの「0」。当たった瞬間に跳ね上がり、1.1秒で消える。1ドット＝15画素で、縁取りと、太らせた白い字を重ねる
  function zero(t) {
    if (t < 0 || t >= 1100) return;
    const x = (q(118) + LEFT) * DOT - 60;
    // 跳ねた頂点でも表情が見えるよう、スーツの胸の範囲に収める
    const y = (q(88 - jump(t, 0, 360, 6) - jump(t, 360, 180, 2)) + TOP) * DOT;
    const put0 = (dx, dy, col) => {
      c.save();
      c.translate(x + dx, y + dy);
      dots("0", 0, 0, 15, {
        col,
      });
      c.restore();
    };
    for (const i of [-15, 0, 15])
      for (const j of [-15, 0, 15]) if (i || j) put0(i + 3, j + 3, "#20122a");
    for (const i of [0, 6]) for (const j of [0, 6]) put0(i, j, "#fff");
  }
  // 打点から白と金のドットが飛び、スティックを弾き返す
  function sparks(t) {
    if (t < 0 || t >= 280) return;
    const p = seg(t, 0, 280);
    const size = 6 * (3 - Math.floor(p * 3));
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * (i + 0.5)) / 5;
      const r = 12 + eo(p) * (i % 2 ? 100 : 62);
      c.fillStyle = i % 2 ? "#fff" : "#ffdb43";
      c.fillRect(
        795 + snap(r * Math.cos(angle), 6),
        360 + snap(r * Math.sin(angle), 6),
        size,
        size,
      );
    }
  }
  // 四角い紙吹雪。上から順に落ち、下まで来たらまた上から降る
  function paper(t) {
    const cols = ["#ff5d5d", "#ffd84d", "#5dc8ff", "#fff", "#ff9ad5"];
    for (let i = 0; i < 70; i++) {
      const s = (t - hs(i + 40) * 900) / 1000;
      if (s < 0) continue;
      const turn = hs(i + 300) * 6;
      const x = hs(i + 100) * 384 + Math.sin(s * 3 + turn) * 6;
      const y = ((66 * hs(i + 200) + s * lerp(38, 80, hs(i + 400))) % 290) - 70;
      c.fillStyle = cols[Math.floor(hs(i + 500) * 5)];
      c.fillRect(
        snap((x * W) / 384, DOT),
        snap((y * H) / 216, DOT),
        12,
        Math.sin(s * 9 + turn) > 0 ? 12 : 3,
      );
    }
  }
  // 描き終えた画面を、一辺 size（384×216 の画面での大きさ）の粗いドットに崩す
  function coarse(size) {
    if (size <= 1.01) return;
    const w = Math.max(6, Math.round(384 / size));
    const h = Math.max(4, Math.round(216 / size));
    const small = bake("coarse", 384, 216, () => {});
    const x = small.getContext("2d");
    x.clearRect(0, 0, 384, 216);
    x.drawImage(c.canvas, 0, 0, w, h);
    c.save();
    c.imageSmoothingEnabled = false;
    c.drawImage(small, 0, 0, w, h, 0, 0, W, H);
    c.restore();
  }

  // NEXT も背景や人物と同じ1ドット＝6画素で、背景の升目（左へ3画素ずれている）にそろえる
  const next = (t) =>
    nextTag(t, {
      y: 50,
      dot: DOT * 2,
      ox: -DOT,
    });

  // ---- 1G 前の画面がモザイクに崩れ、いちばん粗くなった所で戦闘に替わる。敵は左、二人は右から滑り込む ----
  S.appear = {
    tr: "mosaic",
    white: [
      [0, 0.75],
      [400, 0.7],
    ],
    bgm: [
      "rpg-a",
      {
        at: 760,
        fade: 0.05,
      },
    ],
    done: 1550,
    enter(a) {
      a(0, "encounter");
      blips(a, SCRIPT.appear);
    },
    draw(t) {
      const away = 1 - eo(seg(t, 430, 620));
      field(t, {
        bossX: -230 * away,
        mel: {
          dx: 130 * away,
        },
        nagi: {
          dx: 130 * away,
        },
      });
      // 粗さの最大は横10×縦6個。つなぎの mosaic の升目（横40・80・160個）と縦の境目がそろう
      coarse(1 + (1 - seg(t, 430, 420)) ** 2 * 37.4);
      if (t < 1000) return;
      c.globalAlpha = seg(t, 1000, 160);
      message(t, SCRIPT.appear);
      status();
      c.globalAlpha = 1;
      next(t);
    },
  };

  // ---- 2G めるが跳びかかるが、ダメージは0。月曜日は足を動かさず、上体が小さく揺れるだけ ----
  S.attack = {
    tr: "cut",
    done: 1700,
    enter(a) {
      a(HIT - 150, "swing");
      a(HIT, "clang");
      blips(a, SCRIPT.attack);
    },
    draw(t) {
      const u = t - HIT;
      // 書類にスティックの先が触れる位置で一瞬止まり、軽く跳ね返される
      const dx = -70 * (seg(u, -250, 250) - eo(seg(u, 80, 320)));
      const hop = jump(u, -250, 250, 28) + jump(u, 80, 320, 19);
      field(t, {
        shake: u >= 0 && u < 200 ? 1 : 0,
        mel: {
          dx,
          hop,
        },
      });
      sparks(u);
      zero(u);
      action("たたかう", t, 1000);
      message(t, SCRIPT.attack);
      status(LOW, t < 1000 ? 0 : -1);
      next(t);
    },
  };

  // ---- 3G ナギが日めくりを金・土・日・月と3回めくって気づく。「きょうって……」で曲が止まり、月曜日が震えだす ----
  S.calendar = {
    tr: "cut",
    bgm: [
      null,
      {
        at: ROLL,
        fade: 0.16,
      },
    ],
    done: ROLL_END,
    enter(a) {
      for (const localat4 of [300, ...TURNS]) a(localat4, "page");
      a(ROLL, "drumroll");
      blips(a, SCRIPT.calendar);
    },
    draw(t) {
      const shake = t >= ROLL && t < ROLL_END ? 1 : 0;
      // 行動する人は一歩前へ出る
      field(t, {
        shake,
        nagi: {
          dx: -5 * eo(seg(t, 0, 220)),
          hop: jump(t, 0, 220, 5) + jump(t, NOTICE, 260, 9),
        },
      });
      const turns = TURNS.filter((localat5) => t > localat5);
      const n = turns.length;
      calendar(
        eo(seg(t, 300, 260)),
        "金土日月"[n],
        "金土日月"[Math.max(0, n - 1)],
        n ? seg(t, turns[n - 1], 220) : 0,
      );
      action("しらべる", t, NOTICE);
      message(t, SCRIPT.calendar);
      status(LOW, 1);
      next(t);
    },
  };

  // ---- 4G レバーと同時に祝日の姿へ。二人が跳ねて喜び、やるきが999まで跳ね上がる ----
  S.holiday = {
    tr: "flash",
    bgm: [
      "rpg-b",
      {
        at: 1650,
        fade: 0.05,
      },
    ],
    done: 2980,
    hold: 4900,
    enter(a) {
      // 3ゲーム目を早く抜けて戦闘の曲が残っていても、ファンファーレの前に止める
      a(0, () => music(null, 0.05));
      a(0, "fanfare");
      blips(a, SCRIPT.holiday);
    },
    draw(t) {
      const hops = (from) =>
        [0, 380, 760, 1140].reduce(
          (sum, d) => sum + jump(t, from + d, 360, 13),
          0,
        );
      const sun = Math.sin(seg(t, 0, 700) * Math.PI);
      field(t, {
        form: "holiday",
        sun,
        mel: {
          hop: hops(0),
        },
        nagi: {
          hop: hops(160),
        },
      });
      calendar(1, "祝");
      message(t, SCRIPT.holiday);
      // ファンファーレの最後の一打でめる、少し遅れてナギが金色の999に届く
      status(
        LOW.map((v, i) =>
          Math.floor(lerp(v, 999, eio(seg(t, 220 + i * 160, 580)))),
        ),
      );
    },
  };
}
