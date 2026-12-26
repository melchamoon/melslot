export default function install(kit) {
  const {
    W,
    S,
    seg,
    eo,
    pic,
    at,
    push,
    balloon,
    ink,
    rose,
    sky,
    group,
    label,
    spark,
    crumbs,
    crust,
    melBite,
    nagiBite,
    nagiSays,
    melSays,
  } = kit;
  S.feast = {
    tr: "flash",
    done: melSays + 170,
    enter(a) {
      a(melBite, "crisp", 0.96);
      a(nagiBite, "crunch", 0.98);
      a(nagiSays, "pop", 0.7);
      a(melSays, "pop", 0.74);
    },
    draw(t) {
      const first = t - melBite,
        second = t - nagiBite;
      const z =
        push(t, 1, 1.021, 4900) +
        0.009 * (eo(seg(first, 0, 170)) + eo(seg(second, 0, 170)));
      pic("feast", z, 0.5, 0.4);
      const [x, y] = at("feast", z, 0.5, 0.4, 0, 0);
      group(x, y, 0, (z * W) / 1730, () => {
        crust(first, false);
        crust(second, true);
        crumbs(first, 614, 687, -1);
        crumbs(second, 1153, 685, 1);
      });
      label("サクッ", t, melBite, 191, 78, 89, rose, false, nagiBite - 180);
      label("サクッ", t, nagiBite, 1409, 78, 89, sky, false, nagiSays - 180);
      balloon("おいしいね、チキン！", t, {
        at: nagiSays,
        x: 1085,
        y: 95,
        size: 73,
        edge: sky,
        col: ink,
        tail: [1140, 231],
      });
      balloon("うんッ！", t, {
        at: melSays,
        x: 315,
        y: 103,
        size: 80,
        edge: rose,
        col: ink,
        tail: [405, 235],
      });
      for (const [j, [localx, localy, r]] of [
        [95, 431, 44],
        [1512, 550, 57],
        [814, 732, 43],
        [1555, 373, 31],
        [67, 668, 26],
      ].entries()) {
        if (t > 260 + j * 91) spark(localx, localy, r, t, j);
      }
    },
  };
}
