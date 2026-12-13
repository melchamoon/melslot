// Two instrument waves meet over a fan of gilded washi. Characters stay
// still like a theatre print. Each moving piece has its own 2D geometry.
const {
  W,
  H,
  PI,
  sin,
  cos,
  max,
  pow,
  exp,
  seq,
  smooth,
  context,
  alpha,
  transform,
  linear,
  radial,
  line,
  poly,
  ellipse,
  halo,
  arc,
  glint,
  rect,
  still,
  c,
} = require("./screen.cjs");

const beat = 60 / 155;
const offset = 4 * beat - 1.5; // The still holds for 1500ms before playback.
const leaves = seq(47270, 39, (r, index) => ({
  side: index % 2 ? 1 : -1,
  x: 15 + r() * 177,
  y: r() * 740,
  size: 4 + r() * 8,
  phase: r() * PI * 2,
  speed: 88 + r() * 66,
  spin: 2 + r() * 5,
  flare: r() < 0.31,
}));

function flecks(t) {
  for (const leaf of leaves) {
    const a = leaf.phase + leaf.spin * t;
    const x = leaf.x + sin(a * 0.47) * 25;
    const y = ((leaf.y + leaf.speed * t) % 740) - 100;
    transform(leaf.side > 0 ? W - x : x, y, a * 0.56, () => {
      const w = leaf.size * 0.52,
        h = leaf.size * 0.7 * max(0.09, Math.abs(sin(a)));
      poly(
        [
          [-w, -h],
          [w * 0.84, -h * 0.6],
          [w, h],
          [-w * 0.9, h],
        ],
        linear(-w, -h, w, h, "#af601b", "#ffcc42", "#fff5c7"),
      );
      if (leaf.flare)
        glint(0, 0, 14, "#fff2b6", pow(max(0, cos(a)), 9), a * 0.12);
    });
  }
}

// The pleats rotate round a single pin. Alternate paper faces catch
// the stage light as they unfold. Gold arcs trace the rim of the fan.
function fan(t, right) {
  const lift = smooth(t, right ? 0.34 : 0, right ? 1.35 : 1.01);
  const swing = 0.04 * sin(t * 1.46);
  const width = 1.42 * lift;
  if (width < 0.01) return;
  const radius = 232;
  const point = (r, a) => [r * cos(a), r * sin(a)];
  transform(right ? W + 13 : -13, 558, 0, () => {
    c.scale(right ? -0.82 : 0.7, 0.8);
    const start = -1.53 + swing;
    const step = width / 18;
    for (let i = 0; i < 18; ++i) {
      const a = start + step * i,
        b = a + step;
      const colors = right
        ? ["#053a4e", "#126169", "#27766c"]
        : ["#621323", "#ae2921", "#c24125"];
      poly(
        [[0, 0], point(radius, a), point(radius, b)],
        colors[(i % 2) + 1],
        "#52191b85",
        0.9,
      );
      poly(
        [
          point(118, a),
          point(118, b),
          point(radius - 39, b),
          point(radius - 39, a),
        ],
        linear(
          ...point(radius - 50, a),
          ...point(radius - 50, b),
          ...(i % 2 ? ["#cf8a34", "#ffdc83"] : ["#fff1be", "#e4a332"]),
        ),
      );
      line("#f5d080", 3, [0, 0], point(86, a));
      line("#fbd1828a", 1.7, point(86, a), point(radius, a));
    }
    for (const r of [97, 109, 201, 206, 229])
      arc(0, 0, r, start, start + width, "#ffe6ab", r === 229 ? 5 : 1.5);
    for (let i = 1; i < 8; i++) {
      const a = start + (width * i) / 8;
      const [x, y] = point(153, a);
      for (let k = 0; k < 3; k++)
        arc(x, y, 8 + k * 5, a - 1.12, a + 1.12, "#934618a0", 1.65);
    }
  });
}

function resonance(t, x, y, perspective, color) {
  if (t < 0 || t > 1.2) return;
  const progress = 1 - exp(-2.3 * t);
  const strength = (1 - smooth(t, 0.05, 1.2)) * smooth(t, 0, 0.075);
  alpha(strength, () =>
    transform(x, y, x < 480 ? 0.18 : -0.68, () => {
      context(() => {
        c.globalCompositeOperation = "screen";
        halo(0, 0, 156, 105, color, 0.35);
        for (let i = 0; i < 3; ++i) {
          const r = 57 + progress * (196 - i * 25);
          ellipse(
            0,
            0,
            r,
            r * perspective,
            null,
            color + (i === 0 ? "e2" : "83"),
            i === 0 ? 4 : 1.8,
          );
        }
      });
    }),
  );
}

function lamps(t) {
  context(() => {
    c.globalCompositeOperation = "screen";
    for (const side of [-1, 1]) {
      const x = side < 0 ? 100 : W - 100;
      const y = -36;
      const end = x - side * (165 + 101 * cos(t * 1.26 + side * 0.16));
      const ray = linear(x, y, end, 432, "#fff2c780", "#fed6832b", "#ffb15500");
      poly(
        [
          [x - 24, y],
          [x + 24, y],
          [end + 144, H],
          [end - 144, H],
        ],
        ray,
      );
      halo(x, 0, 186, 115, "#ffdb7a", 0.66);
      halo(x, 0, 90, 60, "#fff5cd", 0.77);
    }
  });
}

module.exports = function paint(t) {
  still("wagakki-entry");
  const opacity = smooth(t, 0, 0.34) * (1 - smooth(t, 3.12, 3.84));
  alpha(opacity, () => {
    lamps(t);
    const moonBeat = sin((PI * (t - offset)) / (beat * 2));
    context(() => {
      c.globalCompositeOperation = "screen";
      halo(479, 98, 149, 149, "#ffe2ab", 0.16 + 0.075 * moonBeat);
      glint(300, 45, 17, "#ffdd8f", 0.68 + 0.2 * moonBeat);
    });
    for (const n of [0, 2, 4, 7])
      resonance(t - offset - n * beat, 213, 461, 0.53, "#ffbd5a");
    for (const n of [1, 3, 4, 6.5, 7]) {
      const time = t - offset - n * beat;
      resonance(time, 657, 435, 0.54, "#fffad4");
      if (time >= 0 && time < beat * 1.45) {
        const u = time / (beat * 1.45);
        const strength = sin(PI * u);
        const x = 639 + 245 * u;
        const y = 430 - 247 * u;
        halo(x, y, 43, 43, "#ffd478", strength * 0.66);
        glint(x, y, 19, "#fff3bf", strength, -0.79);
      }
    }
    rect(radial(480, 214, 578, "#40081200", "#40081200", "#41091794"));
    fan(t, false);
    fan(t, true);
    flecks(t);
  });
};
