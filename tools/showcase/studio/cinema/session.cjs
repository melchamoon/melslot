// The two metronomes converge on the same downbeat before the studio cut.
const {
  PI,
  TAU,
  sin,
  cos,
  pow,
  exp,
  max,
  abs,
  clamp,
  smooth,
  mix,
  seq,
  alpha,
  transform,
  linear,
  radial,
  rect,
  line,
  circle,
  round,
  halo,
  arc,
  still,
  edge,
  rgb,
} = require("./screen.cjs");
const current = seq(14, 53, (r) => ({
  x: 6 + r() * 948,
  phase: r() * TAU,
  speed: r() * 91 + 52,
  h: r() * 22 + 11,
  v: r() * 2 + 0.92,
}));
function clock(cx, t, other) {
  const color = other ? "#6df8df" : "#73dafa";
  const a = TAU * (t - 0.12) * (other ? 1 : -1);
  const beat = 0.5 - 0.5 * cos(t * TAU * 2);
  const roll = smooth(t, 0.08, 1.33);
  const base = 1 - (other ? 0.37 : -0.37) * (1 - roll);
  const sweep = -(1 - t / 1.34) * (other ? 5 : 8);
  transform(cx, 251, sweep, () => {
    circle(
      0,
      0,
      123,
      radial(-27, -43, 171, "#19434c", "#0e2739", "#0b1b29"),
      "#092032",
      13,
    );
    circle(0, 0, 128, null, rgb(color, 0.54), 2.5);
    circle(0, 0, 105, null, "#56eae877", 1.2);
    for (let i = 0; i < 60; i++) {
      const v = (TAU * i) / 60;
      const r = i % 5 ? 117 : 112;
      line(
        rgb(color, i % 5 ? 0.35 : 0.96),
        i % 5 ? 1.6 : 3.9,
        [r * cos(v), r * sin(v)],
        [123 * cos(v), 123 * sin(v)],
      );
    }
    for (let i = 0; i < 4; i++) {
      const v = (PI * i) / 2;
      arc(0, 0, 149, v + 0.034, v + PI * 0.5 - 0.083, rgb(color, 0.46), 3);
      circle(149 * cos(v), 149 * sin(v), 4, "#ecfff6");
      arc(0, 0, 157, v + 0.039 + a, v + 0.27 + a, color, 2);
    }
    const dial = sin(0.434 + 7.12 * t * base) * 0.48;
    line("#030e1f", 18, [0, 65], [1, -76]);
    transform(0, 56, dial, () => {
      round(-4, -143, 8, 149, 3, "#e6fff5", "#456f6a", 1.3);
      round(
        -17,
        -99,
        34,
        24,
        3,
        linear(-16, 0, 16, 0, "#4b8d96", "#d7fff2", "#428587"),
        "#0d4d55",
        3,
      );
      circle(0, 0, 15, "#182f3b", color, 4);
      circle(0, 0, 6, "#cefff2");
      circle(0, -144, 8, "#effffd");
      halo(0, -144, 33, 33, color, 0.85);
    });
    const r = 166 + beat * 9;
    circle(0, 0, r, null, rgb(color, 0.3 - 0.3 * beat), 1.4);
  });
}
function synchronized(t) {
  rect(radial(480, 240, 615, "#055960", "#0d3748", "#081427"));
  for (let i = 0; i < 78; i++) {
    const x = i * 13 - 24,
      k = i * 0.37 + 0.67;
    const h = 14 + 18 * sin(t * 3 + k) ** 2 + 37 * sin(k * 0.42 - 6 * t) ** 8;
    line("#3aeed540", 4, [x, 249 - h], [x, 249 + h]);
  }
  for (let i = 0; i < 2; i++) {
    const y = i ? 462 : 38,
      dir = i ? 1 : -1;
    line("#2de2c644", 2, [0, y], [960, y]);
    for (let j = 0; j < 12; j++) {
      const x = (j * 89 + dir * t * 122 + 1080) % 1080;
      line("#70fff29c", 2, [x, y], [x + 24, y]);
    }
  }
  const joining = smooth(t, 0.92, 1.4);
  for (let side of [0, 1]) {
    const cx = mix(side ? 704 : 256, 480, joining);
    halo(cx, 258, 239, 239, side ? "#15eacb" : "#33bbdf", 0.19);
    alpha(1 - side * joining, () => clock(cx, t, side));
  }
  const pulse = smooth(t, 1.18, 1.45);
  if (pulse > 0) {
    halo(480, 242, 688, 335, "#42e2e2", pulse * 0.7);
    halo(480, 261, 71 + pulse * 370, 286, "#cbfff3", pulse * 0.94);
  }
  edge(0.26);
}
function session(t) {
  if (t < 1.44) return synchronized(t);
  still("session");
  const age = t - 1.44;
  const pulse = pow(max(0, cos(age * TAU * 2)), 6);
  for (const side of [0, 1]) {
    const x = side ? 939 : 18;
    halo(x, 221, 225, 435, "#26f5df", 0.18 + pulse * 0.13);
  }
  halo(475, 33, 314, 213, "#8cf9e0", 0.22 + 0.07 * pulse);
  for (const p of current) {
    const y = 513 - ((p.phase * 95 + age * p.speed) % 528);
    const k = clamp(abs(p.x - 486) / 480);
    if (k < 0.23 || k > 0.83) {
      line(
        rgb("#7ffff0", 0.27 * (0.6 + 0.4 * sin(p.phase + t))),
        p.v,
        [p.x, y],
        [p.x, y + p.h],
      );
      circle(p.x, y, p.v * 1.22, rgb("#bbfff1", 0.64));
    }
  }
  const a = exp(-6 * age);
  rect(rgb("#bafff7", a * 0.81));
  edge(0.65, 0.62, "#002638");
  const tint = linear(0, 0, 960, 0, "#76e8decc", "#79f8d860", "#76e8decc");
  for (let i = 0; i < 58; i++) {
    const x = i * 17;
    const y =
      16 * (0.38 + 0.62 * cos(x * 0.036 + age * 7) ** 6) * (0.7 + pulse * 0.6);
    line(tint, 5, [x, 534], [x, 534 - y]);
  }
}
module.exports = session;
