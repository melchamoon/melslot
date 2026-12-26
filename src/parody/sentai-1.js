export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    lerp,
    seg,
    eio,
    pic,
    nextTag,
    music,
    duck,
    RED,
    BLUE,
    PINK,
    WHITE,
    GOLD,
    LAND,
    GLINT,
    PIGEON_X,
    PIGEON_H,
    FLY_IN,
    TURN,
    FLY_END,
    settle,
    keys,
    thud,
    world,
    drop,
    standing,
    kuma,
    usagi,
    puff,
    dust,
    shower,
    shout,
    logo,
    nagi,
    lamps,
    count,
    fly,
  } = kit;
  S.usagi = {
    tr: "cut",
    done: FLY_END + 140,
    enter(a) {
      a(0, "flap");
      a(LAND, "landUsagi");
      a(FLY_IN, "flyIn");
      a(TURN - 200, () => music(null, 0.2));
      a(TURN, "flyOut");
    },
    draw(t) {
      world(1.02, 0, thud(t), () => {
        pic("s-base");
        kuma(t);
        drop("c-usagi", 0.305 * W, 0.4 * H, t, -Math.PI * 2);
        fly(t);
        dust(t, 200, 0.305 * W, WHITE);
      });
      // ハトが通る右上だけ、印を上に退避させる
      count(
        t,
        3,
        eio(seg(t, FLY_IN - 150, 170)) - eio(seg(t, FLY_END - 40, 180)),
      );
      shout("ホワイト、うさぎ！", WHITE, t, GLINT, 1540);
      shout("あと一羽……！", GOLD, t, 1540);
      nextTag(t);
    },
  };

  /* ---------- 4G：ハトの着地で五人。五色の爆発で曲と題字 ---------- */
  S.hato = {
    tr: "cut",
    bgm: [
      null,
      {
        fade: 0.15,
      },
    ],
    len: 640,
    enter(a) {
      a(0, "flap");
      a(LAND, "landHato");
    },
    draw(t) {
      world(1.02, 0, thud(t), () => {
        pic("s-base");
        kuma(t);
        usagi(t);
        drop("c-hato", PIGEON_X, PIGEON_H, t, 0);
        dust(t, 300, PIGEON_X, GOLD);
      });
      count(t, 4);
    },
  };
  // 早押しでもここへ進むので、題字、ナギの一言、曲はすべてこの場面に置く
  S.boom = {
    tr: "flash",
    bgm: [
      "sentai-b",
      {
        at: 0,
        fade: 0.02,
      },
    ],
    done: 2050,
    hold: 5060,
    enter(a) {
      a(0, "boom");
      a(1690, () => duck(0.44, 0.09));
      a(1780, "mokugyo");
      a(2220, () => duck(1, 0.32));
    },
    draw(t) {
      const [x, y] = keys(settle(seg(t, 0, 420)), [
        [0, 0, 0],
        [0.25, 11.2, -6.3],
        [0.5, -9.6, 4.5],
        [0.75, 4.8, 1.8],
        [1, 0, 0],
      ]);
      // 寄りきったあとも、止まって見えないようにごくゆっくり寄り続ける
      const s =
        lerp(1.02, 1.05, settle(seg(t, 0, 2600))) +
        0.012 * (1 - Math.exp(-Math.max(0, t - 1600) / 9000));
      world(s, x, y, () => {
        // 爆発の絵は 180 ミリ秒で濃くなる。濃くなりきったら、下の採石場は描かない
        if (t < 180) pic("s-base");
        c.globalAlpha = lerp(0.2, 1, settle(seg(t, 0, 180)));
        pic("s-boom");
        c.globalAlpha = 1;
        kuma(t);
        usagi(t);
        standing("c-hato", PIGEON_X, PIGEON_H, t, 2.6);
        // 五人の後ろから、それぞれの色の煙が上がる
        [PINK, WHITE, RED, BLUE, GOLD].forEach((col, i) =>
          puff(
            t,
            400 + i * 60,
            [0.125, 0.305, 0.5, 0.69, 0.925][i] * W,
            0.6 * H,
            [col],
            9,
            240,
            160,
            320,
          ),
        );
      });
      shower(t);
      lamps(5);
      logo(t, 260);
      nagi("……フタリ？", 5, 32, 119, 57.6, t, 1780, 28);
    },
  };
}
