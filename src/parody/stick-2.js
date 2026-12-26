export default function install(kit) {
  const { S, PT, push, say, mist, motes, art, sway } = kit;
  S.smile = {
    tr: "soft",
    done: 1530,
    enter(a) {
      a(200, "hit", 0.6);
    },
    draw(t) {
      art("smile", push(t, 1.03, 1.1, 3000), ...PT.smile.f, ...sway(t));
      mist(t, {
        y0: 650,
        a: 0.32,
      });
      motes(t, {
        n: 40,
        cols: ["240,206,130", "255,255,255", "190,208,232"],
      });
      say("ああ、やっぱり 今回は 大丈夫だったよ。", t, {
        at: 60,
        size: 79,
        gap: 0.03,
      });
    },
  };
}
