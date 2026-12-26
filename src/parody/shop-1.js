export default function install(kit) {
  const {
    S,
    balloon,
    nextTag,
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
  } = kit;

  // 商品の山でナギが埋もれる
  S.all = {
    tr: "cut",
    white: [0],
    done: CHORD + 430,
    hold: 3500,
    enter(a) {
      a(0, "jackpot");
    },
    draw(t) {
      restock(t, "t-2", "t-3", 1.05, 1.08);
      paper(t, 36, PAPER);
      header();
      pitch(t, "ぜんぶ付けて", "このお値段！", CHORD - 200);
      price(100, t);
      notice("※ナギは見えにくくなっています。", t);
      nextTag(t, {
        y: 50,
      });
    },
  };

  // ---- 5G ナギも、お付けします ----

  // レバーで曲が止まり、「最後に、もう一品！」
  S.last = {
    tr: "cut",
    len: 1050,
    bgm: [
      null,
      {
        fade: 0.2,
      },
    ],
    enter(a) {
      a(0, "drum");
    },
    draw(t) {
      studio("t-3", 1.08, rattle(t));
      header();
      pitch(t, "最後に、", "もう一品！", 260);
      price(100);
      notice("※お待たせしました。", t);
    },
  };

  // オチ。箱に入ったナギが出て、少し高く速くなった曲が始まる。注意書きが赤い「付属します。」に変わり、本人が一言
  S.nagi = {
    tr: "cut",
    white: [[0, 0.96]],
    bgm: [
      "shop-b",
      {
        at: 0,
        fade: 0.05,
      },
    ],
    done: 1850,
    hold: 3550,
    enter(a) {
      a(0, "finale");
      a(900, "dingup");
    },
    draw(t) {
      restock(t, "t-3", "t-4", 1.08, 1.11);
      paper(t, 60, PAPER_LAST);
      header();
      pitch(t, "ナギも、", "お付けします！", CHORD - 200);
      price(500, t);
      if (t < 900) notice("※お待たせしました。");
      else notice("※ナギも付属します。", t - 900, true);
      balloon("聞いてないん\nだけど。", t, {
        ...NAGI,
        at: 1650,
        x: 1384,
        y: 267,
        tail: [1166, 306],
      });
    },
  };
}
