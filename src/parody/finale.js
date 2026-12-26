export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    seg,
    eo,
    font,
    focus,
    pic,
    sprite,
    title,
    poly,
    nextTag,
  } = kit;
  // 網点が流れないよう、扉絵から見開きまで各コマの原画は位置と倍率を固定する。
  const black = "#151515",
    white = "#fff";
  function showNext(t) {
    nextTag(t, {
      x: 1424,
      y: 836,
      size: 52,
      col: white,
    });
    // 待機画面の色はそのままに、本編に重なる NEXT の縁と矢印だけを無彩色にする。
    c.save();
    c.globalCompositeOperation = "color";
    rect(1200, 770, W - 1200, H - 770, black);
    c.restore();
  }
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function panel(draw, right = 1580, bottom = 880) {
    rect(0, 0, W, H, white);
    c.save();
    c.beginPath();
    c.rect(20, 20, right - 20, bottom - 20);
    c.clip();
    draw();
    c.restore();
    c.lineWidth = 7;
    c.strokeStyle = black;
    c.strokeRect(20, 20, right - 20, bottom - 20);
  }

  // ルビのない、漢字は太いゴシック、かなは明朝の漫画の写植。
  // 行の頭をそろえ、長いダッシュと三点リーダは縦に、読点と小書きの仮名は右上に寄せる。
  function column(str, x, y, pitch, width = pitch, heavy = false, marked = "") {
    c.save();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = c.strokeStyle = black;
    c.lineJoin = "round";
    const start = marked ? str.indexOf(marked) : -1;
    for (const [i, ch] of [...str].entries()) {
      // 後から加わる列の要点だけに傍点。手前の台詞を読み返す手掛かりにもなる。
      if (start >= 0 && i >= start && i < start + marked.length) {
        c.beginPath();
        c.ellipse(
          x + width * 0.66,
          y + pitch / 2,
          pitch * 0.053,
          pitch * 0.087,
          0.54,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
      const small = "ぁぃぅぇぉっゃゅょ".includes(ch);
      const kana = /[ぁ-んァ-ヶ]/.test(ch);
      const point = ch === "、";
      c.save();
      c.translate(
        x + width * (point ? 0.55 : small ? 0.09 : 0),
        y + pitch * (point ? -0.1 : small ? 0.42 : 0.5),
      );
      if (ch === "―") {
        rect(-pitch * 0.036, -pitch * 0.51, pitch * 0.072, pitch * 1.02, black);
      } else {
        c.scale(width / pitch, 1);
        if ("…ー".includes(ch)) c.rotate(Math.PI / 2);
        c.font = font(
          kana ? "serif" : "round",
          pitch * (heavy ? 0.971 : 0.921),
          900,
        );
        // ゴシックの漢字は塗りだけにして、小さい画面でも「着」「密」の横線を残す。
        if (kana) {
          c.lineWidth = pitch * (heavy ? 0.019 : 0.005);
          c.strokeText(ch, 0, 0);
        }
        c.fillText(ch, 0, 0);
      }
      c.restore();
      y += pitch;
    }
    c.restore();
  }
  function label(str, x, y, size, opts = {}) {
    title(str, x, y, size, {
      mid: true,
      fill: black,
      font: "round",
      gap: 0.05,
      edges: [],
      ...opts,
    });
  }

  // 扉絵の鍔にある黒い菱形と白い縁。絵と同じ倍率と角度で剣の付け根へ載せる。
  function guard(x, y, size, angle) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(size, size);
    const diamond = (r) => [
      [0, -r],
      [r, 0],
      [0, r],
      [-r, 0],
    ];
    poly(diamond(1), {
      fill: white,
      edge: black,
      ew: 0.17,
    });
    poly(diamond(0.53), {
      fill: black,
    });
    c.restore();
  }

  // 扉絵の二段組みの題字。「める」の下に剣の輪郭を通す。
  function masthead(t) {
    c.save();
    // 抜刀音の200msに鍔が収まる。
    c.translate(1133 - 56 * (1 - eo(seg(t, 0, 200))), 324);
    c.rotate(-0.055);
    const shape = (points, fill = black) =>
      poly(points, {
        fill,
        edge: black,
        ew: 6,
      });
    shape([
      [-421, -17],
      [-360, -17],
      [-342, -70],
      [-325, -64],
      [-325, -39],
      [302, -39],
      [426, 0],
      [302, 39],
      [-325, 39],
      [-325, 64],
      [-342, 70],
      [-360, 17],
      [-421, 17],
      [-432, 0],
    ]);
    shape(
      [
        [-311, -29],
        [300, -29],
        [399, 0],
        [-311, 0],
      ],
      white,
    );
    for (let x = -409; x < -371; x += 18)
      shape(
        [
          [x, -10],
          [x + 8, -10],
          [x + 1, 10],
          [x - 7, 10],
        ],
        white,
      );
    c.restore();
    label("ソードマスター", 1118, 62, 110, {
      font: "round",
      skew: 0.13,
      gap: 0.16,
      r: -0.045,
      edges: [
        [black, 0.14],
        [white, 0.096],
      ],
      drop: [black, 3, 7],
    });
    label("める", 1110, 204, 283, {
      font: "round",
      skew: 0.14,
      gap: 0.12,
      r: -0.055,
      edges: [
        [black, 0.18],
        [white, 0.13],
        [black, 0.044],
      ],
      drop: [black, 7, 13],
    });
    // 副題と編集部の小さな告知は題字と独立させる。
    rect(708, 568, 808, 6, black);
    rect(708, 704, 808, 6, black);
    rect(708, 568, 282, 140, black);
    label("最終話", 849, 592, 83, {
      fill: white,
      font: "round",
      gap: 0.08,
    });
    label("因縁の決着", 1254, 587, 88, {
      gap: 0.115,
    });
    label("コミックス第1巻は発売未定です。", 1107, 728, 51, {
      gap: 0.055,
    });
  }
  S.cover = {
    tr: "soft",
    bgm: [
      "theme",
      {
        at: 0,
        fade: 0.025,
      },
    ],
    done: 320,
    enter(a) {
      a(0, "nuki", 0.94);
    },
    draw(t) {
      panel(() => {
        sprite("hero", 345, 20, 884, {
          ay: 0,
        });
        poly(
          [
            [618, 900],
            [702, 0],
            [1610, 0],
            [1610, 900],
          ],
          {
            fill: white,
            edge: black,
            ew: 9,
          },
        );
        masthead(t);
      });
      showNext(t);
    },
  };

  // 四天王の名乗りに割り込むまでを3枚で見せる。
  S.four = {
    tr: "soft",
    len: 700,
    enter(a) {
      a(0, "narabi", 0.92);
    },
    draw(t) {
      panel(() => {
        // 登場の四打の最後に合わせて名乗りを下ろす。
        pic("court");
        const p = seg(t, 0, 300);
        label("我ら魔王軍四天王！！", 800, 654 - 42 * (1 - eo(p)), 136, {
          a: p * p,
          font: "round",
          skew: 0.11,
          gap: 0.146,
          edges: [
            [black, 0.27],
            [white, 0.19],
            [black, 0.016],
          ],
          drop: [black, 7, 10],
        });
      });
    },
  };
  S.name = {
    tr: "soft",
    len: 600,
    enter(a) {
      a(0, "kotoba", 0.84);
    },
    draw() {
      panel(() => {
        pic("boast", 1.04, 0.4, 0.47);
        focus(0, {
          x: 528,
          y: 406,
          r: 0.7,
          n: 128,
          a: 0.97,
          col: "17,17,17",
          wide: 0.63,
        });
        c.fillStyle = white;
        c.strokeStyle = black;
        c.lineWidth = 8;
        c.beginPath();
        c.moveTo(1010, 400);
        c.bezierCurveTo(1000, 158, 1060, 48, 1273, 48);
        c.bezierCurveTo(1495, 48, 1540, 186, 1540, 430);
        c.bezierCurveTo(1540, 664, 1498, 838, 1272, 838);
        c.bezierCurveTo(1066, 838, 1027, 684, 1012, 492);
        c.lineTo(883, 488);
        c.closePath();
        c.stroke();
        c.fill();
        column("まずはこの私、", 1376, 134, 95, 102);
        column("獄炎の――", 1176, 194, 105, 113, true);
      });
    },
  };
  S.slash = {
    tr: "flash",
    keep: 0.025,
    done: 348,
    enter(a) {
      a(0, "sweep");
    },
    draw(t) {
      panel(() => {
        // 上に伸ばした指先を枠の中に残す。
        const dy = 13;
        pic("sweep", 1, 0.5, 0.5, 0, dy);
        guard(674, 598 + dy, 10.5, 0.29);
        label("グアアアアア！！", 695, 730, 116, {
          font: "round",
          gap: 0.143,
          skew: 0.16,
          r: -0.008,
          edges: [
            [black, 0.24],
            [white, 0.165],
            [black, 0.043],
          ],
          drop: [black, 10, 10],
        });
      });
      showNext(t);
    },
  };

  // 3G レバーで二人の距離を見せ、メルが言い切るとすぐナギのアップに移る。
  S.arrival = {
    tr: "soft",
    len: 900,
    enter(a) {
      a(0, "step", 0.88);
    },
    draw(t) {
      panel(() => {
        pic("arrival");
        guard(580, 696, 13, 0.39);
        c.fillStyle = white;
        c.strokeStyle = black;
        c.lineWidth = 9;
        c.beginPath();
        c.moveTo(630, 205);
        c.bezierCurveTo(650, 96, 696, 46, 797, 46);
        c.bezierCurveTo(926, 46, 977, 140, 977, 350);
        c.bezierCurveTo(977, 568, 932, 684, 795, 684);
        c.bezierCurveTo(657, 684, 606, 574, 619, 292);
        c.lineTo(527, 253);
        c.closePath();
        c.stroke();
        c.fill();
        // 剣が鳴る瞬間に台詞を入れ、直前の悲鳴と重ねない。
        if (t >= 165) {
          column("ついに", 863, 106, 83, 95);
          column("たどり着いた！", 735, 127, 71, 85, true);
        }
      });
    },
  };

  // 吹き出しの内側だけを描き、外側はコマ枠まで広げる。左の吹き出しは左右反転する。
  function speechBalloon(x, tipY, left = false) {
    c.save();
    c.translate(x, 0);
    if (left) c.scale(-1, 1);
    c.fillStyle = white;
    c.strokeStyle = black;
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(105, -65);
    c.bezierCurveTo(7, 20, 0, 150, 0, tipY - 53);
    c.lineTo(-70, tipY);
    c.lineTo(0, tipY + 18);
    c.bezierCurveTo(-6, 698, 17, 840, 112, 964);
    c.lineTo(W, 964);
    c.lineTo(W, -65);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
  }
  const secondBeat = 320,
    lastBeat = 590,
    settle = 112;

  // 打音に合わせて列単位で一度だけ押し込む。先に入れた列と行頭の位置は動かさない。
  function stamp(t, localat, text, x, y, pitch, width, marked) {
    if (t < localat) return;
    const p = 1 - eo(seg(t, localat, settle));
    column(
      text,
      x + p * 11,
      y,
      pitch,
      width * (1 + 0.093 * p),
      !!marked,
      marked,
    );
  }

  // 3G ナギを挟み、右の剣の話から左の黒幕の話へ。右の3列は消さない。
  function nagiSpeech(t) {
    sprite("king", 754, 18, 932, {
      ay: 0,
    });
    speechBalloon(1015, 345);
    speechBalloon(493, 380, true);
    stamp(t, 0, "伝説の剣がいると", 1461, 70, 79, 94);
    stamp(t, 0, "思っているようだが", 1295, 70, 79, 94);
    stamp(t, secondBeat, "別になくても倒せる", 1112, 70, 82, 103, "倒せる");
    stamp(t, lastBeat, "それと真の黒幕がいる", 343, 70, 76, 94);
    stamp(t, lastBeat, "というのはデマだ！", 144, 70, 83, 106, "デマ");
  }
  function melSpeech(t) {
    sprite("hero", 279, 18, 1132, {
      ay: 0,
    });
    speechBalloon(533, 465);
    stamp(t, 0, "私も一つ言っておく", 1391, 73, 79, 108);
    stamp(t, secondBeat, "この額の紋章には", 1104, 73, 87, 116);
    stamp(t, lastBeat, "特に秘密はない！", 790, 73, 93, 134, "ない");
  }
  const words = (speech, accent) => ({
    // 直前の縦書きが次の台詞と二重にならないよう、白い紙面を挟む。
    tr: "flash",
    done: lastBeat + settle,
    enter(a) {
      a(0, "kotoba", 0.7);
      a(secondBeat, "kotoba", 0.61);
      a(lastBeat, accent, 0.88);
    },
    draw(t) {
      panel(() => speech(t));
      showNext(t);
    },
  });
  S.nagi = words(nagiSpeech, "den");
  S.mel = words(melSpeech, "donn");

  // ページの端に柱を残す。最終打は見せず、剣を振り上げた一枚のまま終了。
  S.end = {
    tr: "flash",
    done: 650,
    // 4Gから曲を流したまま、見開きの打音を重ねる。
    enter(a) {
      a(0, "mie", 0.92);
    },
    draw(t) {
      panel(
        () => {
          const height = 844,
            scale = height / H;
          sprite("duel", 756, 19, height, {
            ay: 0,
          });
          guard(
            756 + (479 - W / 2) * scale,
            19 + 116 * scale,
            12 * scale,
            -0.43,
          );
        },
        1492,
        782,
      );
      column("めるの勇気が世界を救うと信じて……！", 1546, 31, 46.5, 59, true);
      // 見開きの外にある結びの文字だけ、打音を起点に墨の濃さをゆっくり変える。
      const localink = 0.97 + 0.03 * Math.cos(((t - 280) * Math.PI) / 1700);
      label("ご愛読ありがとうございました！", 755, 798, 84, {
        gap: 0.135,
        edges: [[black, 0.024]],
        a: localink,
      });
    },
  };
}
