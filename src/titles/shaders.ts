// The LCD spans x from -8 to 8 and y from -4.5 to 4.5 at z = 0, seen from
// z = 16. Colors are premultiplied. A color with no alpha only adds light.
const header = `#version 300 es
precision highp float;
precision highp int;
`;
// A shake moves the finished picture by the same amount at every depth.
const project = `
uniform vec2 uShake;
vec4 project(vec3 p) {
  float depth = 16.0 - p.z;
  return vec4(p.xy * vec2(2.0, 32.0 / 9.0) + uShake * depth, 0.0, depth);
}
`;
const noise = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
    f.y
  );
}
float cloud(vec2 p) {
  float sum = 0.0, weight = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += weight * grain(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    weight *= 0.5;
  }
  return sum;
}
`;

/** A corner of the box around one layer of a letter. */
const letterVertex = `${header}${project}
in vec3 aCorner;
uniform mat4 uModel;
uniform vec3 uCentre, uHalf;
out vec3 vPoint;
void main() {
  vPoint = uCentre + aCorner * uHalf;
  gl_Position = project((uModel * vec4(vPoint, 1.0)).xyz);
}
`;

/** One layer of a letter: its outline extruded, bevelled and polished. */
const letterFragment = `${header}${noise}
uniform sampler2D uNear, uFar; // distance from the outline: fine near the ink
uniform vec2 uReach; // half the size of the near field in em
uniform vec4 uCut; // a line across the letter and whether it cuts
uniform mat4 uModel;
uniform mat3 uNormal;
uniform vec3 uEye, uCentre, uHalf;
uniform vec4 uSlab; // growth of the outline, front, back, bevel
uniform float uChamfer; // 0 is a round bevel and 1 a flat cut
uniform vec2 uInk; // size of the glyph in em
uniform vec3 uSet; // position in the title and size of 1em
uniform vec3 uRamp[5]; // the metal from its darkest to its brightest
uniform vec4 uPolish; // reflections, gradient, highlights, bright edge
uniform vec2 uDome; // how far the face leans outwards at its rim
uniform vec3 uSweep; // a passing light: position, width, strength
uniform float uPixel, uTime, uAlpha, uHeat, uWhite, uLight, uRainbow, uHue, uGlow;
in vec3 vPoint;
out vec4 color;

float outline(vec2 p) {
  return texture(uNear, p / uReach * 0.5 + 0.5).r +
    length(max(abs(p) - uReach + 0.004, 0.0));
}
float broad(vec2 p) {
  return texture(uFar, p / 1.6 + 0.5).g;
}
/** How far a point lies outside the walls and outside the front and back. */
vec2 sides(vec3 p) {
  return vec2(outline(p.xy) - uSlab.x, max(p.z - uSlab.y, uSlab.z - p.z));
}
float slab(vec3 p, vec2 beyond) {
  float a = beyond.x, b = beyond.y;
  vec2 corner = max(beyond + uSlab.w, 0.0);
  float soft = length(corner) + min(max(a, b) + uSlab.w, 0.0) - uSlab.w;
  float cut = max(max(a, b), (a + b + uSlab.w) * 0.70710678);
  float metal = mix(soft, cut, uChamfer);
  return uCut.w > 0.0 ? max(metal, dot(p.xy, uCut.xy) - uCut.z) : metal;
}
float slab(vec3 p) {
  return slab(p, sides(p));
}
vec3 normalAt(vec3 p, float e) {
  vec2 k = vec2(1, -1) * e;
  return normalize(
    k.xyy * slab(p + k.xyy) +
    k.yyx * slab(p + k.yyx) +
    k.yxy * slab(p + k.yxy) +
    k.xxx * slab(p + k.xxx)
  );
}
vec3 metal(float light) {
  float x = clamp(light, 0.0, 1.0) * 4.0;
  int i = int(min(floor(x), 3.0));
  return mix(uRamp[i], uRamp[i + 1], x - float(i));
}
vec3 rainbow(float h) {
  vec3 wave = 0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.67, 0.33)));
  return wave * wave * (3.0 - 2.0 * wave);
}
float softbox(vec2 p, vec2 size, float blur) {
  vec2 q = abs(p) - size;
  return smoothstep(blur, -blur * 0.3, max(q.x, q.y));
}
// A photo studio seen in the metal: bright sky, dark horizon, light floor and
// four softboxes.
float studio(vec2 m) {
  float light = mix(0.34, 0.66, smoothstep(-0.05, 0.8, m.y));
  light = mix(light, 0.10, smoothstep(0.09, 0.0, m.y) * smoothstep(-0.55, -0.05, m.y));
  light += 0.34 * smoothstep(-0.38, -0.72, m.y);
  light += 0.85 * softbox(m - vec2(-0.12, 0.50), vec2(0.46, 0.085), 0.06);
  light += 0.30 * softbox(m - vec2(0.42, 0.24), vec2(0.16, 0.03), 0.03);
  light += 0.70 * softbox(m - vec2(-0.70, 0.02), vec2(0.06, 0.40), 0.05);
  light += 0.45 * softbox(m - vec2(0.72, -0.04), vec2(0.045, 0.34), 0.05);
  return light;
}
// The painted gradient of chrome lettering, with its dark line at the horizon.
float chrome(float height) {
  float horizon = 0.47;
  float light = height > horizon
    ? mix(0.50, 0.97, pow((height - horizon) / (1.0 - horizon), 0.75))
    : mix(1.0, 0.52, pow((horizon - height) / horizon, 0.8));
  return light - 0.50 * exp(-pow((height - horizon - 0.035) / 0.045, 2.0));
}

void main() {
  vec3 ray = normalize(vPoint - uEye), inverse = 1.0 / ray;
  vec3 middle = (uCentre - uEye) * inverse, size = abs(inverse) * uHalf;
  float enter = max(max(middle.x - size.x, middle.y - size.y), middle.z - size.z);
  float leave = min(min(middle.x + size.x, middle.y + size.y), middle.z + size.z);
  if (leave < max(enter, 0.0)) discard;

  // March to the surface. The closest miss in pixels gives a soft edge.
  // The ray nears the walls only as fast as it moves sideways, and the front
  // only as fast as it moves inwards. That allows far longer steps than the
  // distance does, up to where the soft edge begins.
  vec2 pace = 1.0 / max(vec2(length(ray.xy), abs(ray.z)), 1e-4);
  float t = max(enter, 0.0), miss = 1e3, closest = t;
  for (int i = 0; i < 64 && t <= leave; i++) {
    vec3 p = uEye + ray * t;
    vec2 beyond = sides(p);
    float gap = slab(p, beyond), pixel = uPixel * t;
    if (gap / pixel < miss) {
      miss = gap / pixel;
      closest = t;
    }
    if (miss < 0.3) break;
    vec2 clear = (beyond - pixel * 1.3) * pace;
    t += max(max(gap, pixel * 0.25), max(clear.x, clear.y));
  }
  float cover = miss < 0.3 ? 1.0 : clamp(1.15 - miss, 0.0, 1.0);
  if (cover <= 0.004) discard;

  vec3 p = uEye + ray * closest;
  float pixel = uPixel * closest;
  // Over coarse pixels a narrow probe makes the thin bevels glitter.
  float probe = max(0.0045, pixel * 1.6 - 0.0055);
  float wall = outline(p.xy) - uSlab.x + uSlab.w;
  // The flat front between the bevels needs no probing.
  bool front = uCut.w == 0.0 && wall < -3.0 * probe && p.z > uSlab.y - probe;
  vec3 n = front ? vec3(0, 0, 1) : normalAt(p, probe);
  float side = 1.0 - smoothstep(0.10, 0.5, abs(n.z));
  if (side > 0.0 && uCut.w == 0.0) {
    vec2 e = vec2(0.012, 0.0);
    vec2 outward = vec2(
      broad(p.xy + e.xy) - broad(p.xy - e.xy),
      broad(p.xy + e.yx) - broad(p.xy - e.yx)
    );
    if (dot(outward, outward) > 1e-9)
      n = normalize(mix(n, vec3(normalize(outward), 0.0), side * 0.9));
  }
  float face = smoothstep(0.75, 0.98, n.z);
  side = 1.0 - smoothstep(0.12, 0.45, abs(n.z));
  vec2 within = p.xy / max(uInk, vec2(0.12));
  vec2 at = uSet.xy + p.xy * uSet.z;

  vec3 N = normalize(uNormal * vec3(n.xy + face * within * uDome, n.z));
  vec3 view = normalize((uModel * vec4(p, 1.0)).xyz - vec3(0, 0, 16));
  if (dot(N, view) > 0.0) N = normalize(N - view * dot(N, view) * 1.01);
  vec3 bounce = reflect(view, N);
  float light = studio(bounce.xy / sqrt(max(2.0 + 2.0 * bounce.z, 0.02)));
  float painted = (light * 0.55 + 0.25) * 0.45 +
    chrome(clamp(within.y + 0.5, 0.0, 1.0)) * 0.62;
  light = mix(light, painted, uPolish.y * face);
  light = mix(0.55, light, uPolish.x);
  float depth = clamp((p.z - uSlab.z) / max(uSlab.y - uSlab.z, 0.01), 0.0, 1.0);
  light *= mix(1.0, 0.30 + 0.62 * depth, side);
  float rim = abs(wall + 0.004);
  light += uPolish.w * face * (1.0 - smoothstep(pixel * 0.6, pixel * 0.6 + 0.012, rim));
  float away = (dot(at, vec2(0.94, 0.34)) - uSweep.x) / uSweep.y;
  float passing = exp(-away * away) * uSweep.z;
  light += passing * 0.30 * (0.45 + 0.55 * max(face, 0.4));

  vec3 c = metal(light);
  if (uRainbow > 0.0) {
    vec3 tint = mix(rainbow(at.x * 0.055 - at.y * 0.045 + uHue), vec3(1.0), 0.10);
    vec3 foil = tint * (0.30 + 1.05 * light);
    foil = mix(foil, vec3(1.0, 0.99, 0.96), smoothstep(0.74, 1.12, light));
    foil *= mix(0.28, 1.0, smoothstep(0.04, 0.34, light));
    c = mix(c, foil, uRainbow * max(face, 0.65));
  }
  float spark =
    pow(max(dot(bounce, normalize(vec3(-0.42, 0.62, 0.66))), 0.0), 90.0) * 1.7 +
    pow(max(dot(bounce, normalize(vec3(0.55, 0.35, 0.75))), 0.0), 140.0);
  c += uPolish.z * spark * mix(metal(1.0), vec3(1.0), 0.6) * (1.0 - 0.6 * side);
  c += uPolish.z * passing * passing * 0.12;
  c += uGlow * metal(0.5 + 0.5 * clamp(within.y + 0.5, 0.0, 1.0)) * 0.9;
  c *= uLight;
  float shade = clamp(light, 0.0, 1.0);
  if (uHeat > 0.0) {
    float heat = uHeat * (0.82 + 0.30 * cloud(at * 1.8 - vec2(0.0, uTime * 1.6)));
    vec3 glow = vec3(
      smoothstep(0.0, 0.40, heat) * 1.55,
      smoothstep(0.10, 0.95, heat) * 1.28,
      smoothstep(0.42, 1.2, heat) * 1.05
    );
    c = mix(c, glow * mix(0.40, 1.10, shade), smoothstep(0.14, 0.74, uHeat));
  }
  c = mix(c, vec3(1.25) * mix(0.78, 1.05, shade), clamp(uWhite, 0.0, 1.0));
  color = vec4(c, 1.0) * cover * uAlpha;
}
`;

/**
 * Marks the pixels where one layer of a letter is solid, so that the plates
 * behind it can leave them out. Any depth the ray passes inside the outline
 * will do, and three of them find nearly all.
 */
const maskFragment = `${header}
uniform sampler2D uNear;
uniform vec2 uReach;
uniform vec3 uEye, uCentre, uHalf;
uniform vec4 uSlab;
in vec3 vPoint;
out vec4 color;
void main() {
  vec3 ray = vPoint - uEye;
  for (int i = 0; i < 3; i++) {
    float z = mix(uSlab.y - 0.001, uSlab.z + 0.001, float(i) * 0.5);
    vec2 p = uEye.xy + ray.xy * (z - uEye.z) / ray.z;
    vec2 inside = min(uHalf.xy, uReach) - abs(p);
    if (min(inside.x, inside.y) > 0.01 &&
      texture(uNear, p / uReach * 0.5 + 0.5).r < uSlab.x - uSlab.w - 0.01) {
      color = vec4(0.0);
      return;
    }
  }
  discard;
}
`;

/** The flat cell of a glyph. */
const auraVertex = `${header}${project}
in vec2 aCorner;
uniform mat4 uModel;
out vec2 vPoint;
void main() {
  vPoint = aCorner * 0.8;
  gl_Position = project((uModel * vec4(vPoint, 0.0, 1.0)).xyz);
}
`;
/** Light or shadow around a glyph. */
const auraFragment = `${header}
uniform sampler2D uFar;
uniform vec3 uColor;
uniform vec2 uSpread; // growth of the outline, softness
uniform float uAlpha;
uniform bool uShadow;
in vec2 vPoint;
out vec4 color;
void main() {
  float outside = length(max(abs(vPoint) - 0.79, 0.0));
  outside += texture(uFar, clamp(vPoint / 1.6 + 0.5, 0.004, 0.996)).r;
  outside = max(outside - uSpread.x, 0.0);
  float fade = smoothstep(0.80, 0.66, max(abs(vPoint.x), abs(vPoint.y))) * uAlpha;
  float light = exp(-outside / uSpread.y) * fade;
  float shadow = smoothstep(uSpread.y, 0.0, outside);
  shadow *= shadow * fade;
  color = uShadow ? vec4(uColor, 1.0) * shadow : vec4(uColor * light, 0.0);
}
`;

/** Sprites are instanced: position, two half sides, color and look. */
const spriteVertex = `${header}${project}
in vec2 aCorner;
in vec3 iPlace;
in vec4 iSides;
in vec4 iColor;
in vec4 iLook;
out vec2 vPoint;
out vec4 vColor;
out vec4 vLook;
void main() {
  vPoint = aCorner;
  vColor = iColor;
  vLook = iLook;
  vec3 p = iPlace + vec3(iSides.xy * aCorner.x + iSides.zw * aCorner.y, 0.0);
  // Drop whatever has flown past the glass.
  gl_Position = p.z > 15.6 ? vec4(9.0) : project(p);
}
`;
/** The kinds follow the order of spriteKinds in the renderer. */
const spriteFragment = `${header}${noise}
in vec2 vPoint;
in vec4 vColor;
in vec4 vLook; // kind, opacity, shade, detail
out vec4 color;

float petal(vec2 p) {
  float y = p.y + 0.12;
  float width = 0.9 * 0.78 * sqrt(max(0.0, 1.0 - y * y)) * (0.99 - 0.19 * y);
  float notch = smoothstep(0.74, 1.0, p.y) * smoothstep(0.20, 0.0, abs(p.x));
  return smoothstep(0.05, -0.03, abs(p.x) - width) *
    smoothstep(1.0, 0.95, abs(p.y)) * (1.0 - notch);
}
// Three to five corners, off centre.
float flake(vec2 p) {
  float turn = 6.28318 / (3.0 + floor(vLook.w * 2.99));
  p.x += 0.1 * vLook.w;
  float angle = atan(p.x, p.y);
  return cos(floor(0.5 + angle / turn) * turn - angle) * length(p) / 0.72;
}
float badge(vec2 p) {
  const vec2 k = vec2(0.809016994, -0.587785252);
  float radius = 0.9;
  p = vec2(abs(p.x), p.y + 0.05);
  p -= 2.0 * max(dot(k, p), 0.0) * k;
  p -= 2.0 * max(dot(vec2(-k.x, k.y), p), 0.0) * vec2(-k.x, k.y);
  p = vec2(abs(p.x), p.y - radius);
  vec2 edge = 0.46 * vec2(-k.y, k.x) - vec2(0, 1);
  float along = clamp(dot(p, edge) / dot(edge, edge), 0.0, radius);
  return length(p - edge * along) * sign(p.y * edge.x - p.x * edge.y);
}
void main() {
  int kind = int(vLook.x + 0.5);
  float r = length(vPoint), a;
  vec2 u = abs(vPoint);
  vec3 c = vColor.rgb;
  if (kind == 0) {
    a = exp(-r * r * 4.2) * smoothstep(1.0, 0.7, r);
  } else if (kind == 1) {
    float core = exp(-r * r * 9.0);
    float rays = exp(-u.x * 14.0 - u.y * 2.6) + exp(-u.y * 14.0 - u.x * 2.6);
    a = (core + rays * 0.8) * smoothstep(1.0, 0.6, r);
    c = mix(c, vec3(1.0), clamp(core + rays * 0.3, 0.0, 1.0));
  } else if (kind == 2) {
    a = exp(-u.y * u.y * 7.0) * smoothstep(1.0, 0.1, u.x);
    c = mix(c, vec3(1.0), a * a * 0.7);
  } else if (kind == 3) {
    float sheen = max(0.0, 1.0 - abs(vPoint.x + vPoint.y - vLook.w) * 1.6);
    a = smoothstep(1.0, 0.93, max(u.x, u.y));
    c = (c + pow(sheen, 3.0) * 0.5) * vLook.z;
  } else if (kind == 4) {
    a = petal(vPoint);
    c *= mix(vec3(1.0), vec3(1.0, 0.74, 0.84), smoothstep(0.2, -1.0, vPoint.y));
    c *= vLook.z;
  } else if (kind == 5) {
    float edge = flake(vPoint);
    a = smoothstep(1.0, 0.94, edge);
    c *= vLook.z * (0.7 + 0.5 * vPoint.y + 0.3 * vPoint.x);
    c += smoothstep(0.10, 0.0, abs(edge - 0.90)) * 0.35;
  } else if (kind == 6) {
    float puff = cloud(vPoint * 2.2 + vLook.zw * 7.0);
    a = smoothstep(1.0, 0.15, r + (puff - 0.5) * 0.75) * 0.9;
    c *= 0.75 + 0.5 * puff;
  } else if (kind == 7) {
    float edge = badge(vPoint);
    a = smoothstep(0.03, -0.03, edge);
    float shine = smoothstep(-0.02, -0.30, edge) * 0.35 + 0.2 * step(vPoint.x * 0.5, vPoint.y);
    c = mix(c, vec3(1.0), shine) * mix(0.6, 1.0, smoothstep(-0.04, -0.09, edge));
  } else {
    float angle = atan(vPoint.y, vPoint.x), d = vLook.w;
    float rim = 0.62 + 0.22 * grain(vec2(angle * 2.6 + d * 9.0, d * 31.0)) +
      0.16 * grain(vec2(angle * 7.0 + d * 5.0, 3.0));
    a = smoothstep(rim, rim - 0.05, r);
  }
  a = clamp(a, 0.0, 1.0) * vColor.a;
  color = vec4(c * a, a * vLook.y);
}
`;

/** Ribbons are strips of triangles: corner, side, color and look. */
const ribbonVertex = `${header}${project}
in vec3 aPoint;
in float aSide;
in vec4 aColor;
in vec2 aLook;
out float vSide;
out vec4 vColor;
out vec2 vLook;
void main() {
  vSide = aSide;
  vColor = aColor;
  vLook = aLook;
  gl_Position = project(aPoint);
}
`;
/** Kinds: 0 light, 1 solid, 2 haze. */
const ribbonFragment = `${header}
in float vSide;
in vec4 vColor;
in vec2 vLook; // kind, white core
out vec4 color;
void main() {
  int kind = int(vLook.x + 0.5);
  float across = vSide * vSide;
  vec3 light = vColor.rgb * exp(-across * (kind == 0 ? 5.0 : 3.2));
  if (kind == 0) light = light * 0.75 + exp(-across * 70.0) * vLook.y;
  color = kind == 1
    ? vec4(vColor.rgb, 1.0) * smoothstep(1.0, 0.92, abs(vSide)) * vColor.a
    : vec4(light * vColor.a, 0.0);
}
`;

const screenVertex = `${header}
in vec2 aCorner;
out vec2 vPoint;
void main() {
  vPoint = aCorner * 0.5 + 0.5;
  gl_Position = vec4(aCorner, 0.0, 1.0);
}
`;
/** Light across the LCD. The kinds follow screenKinds in the renderer. */
const screenFragment = `${header}${noise}
uniform int uKind;
uniform vec4 uShape;
uniform vec3 uColor;
uniform vec2 uShake;
uniform float uTime, uAlpha;
in vec2 vPoint;
out vec4 color;

vec3 glow(float r) {
  return uColor * exp(-pow(r / uShape.z, 1.6));
}
vec3 ring(float r) {
  float e = (r - uShape.z) / uShape.w;
  return uColor * (exp(-e * e) + exp(-max(-e, 0.0) * 0.9) * 0.18 * step(e, 0.0));
}
vec3 beam(vec2 p, vec2 from) {
  vec2 way = vec2(sin(uShape.z), -cos(uShape.z));
  float along = dot(from, way), across = abs(dot(from, vec2(way.y, -way.x)));
  float width = 0.25 + max(along, 0.0) * uShape.w;
  float light = exp(-pow(across / width, 2.0) * 2.2 - along * 0.085);
  light *= smoothstep(0.0, 0.8, along);
  return uColor * light * (0.8 + 0.35 * cloud(p * 0.9 + vec2(uTime * 0.5, 0.0)));
}

// Two sets of lines, the second finer. uShape holds the point they leave free,
// how far, and the seed.
float speedLines(vec2 from) {
  float turn = atan(from.y, from.x) / 6.28318 + 0.5, lines = 0.0;
  float r = length(from / vec2(1.5, 1.0));
  for (int i = 0; i < 2; i++) {
    float x = turn * (i == 0 ? 90.0 : 171.0), id = floor(x);
    float chance = hash(vec2(id, uShape.w + float(i) * 7.0));
    float start = uShape.z * (0.75 + 0.9 * chance);
    float width = (0.10 + 0.36 * hash(vec2(id + 9.0, uShape.w + 3.0))) *
      smoothstep(start, start + 4.5, r);
    lines = max(lines, smoothstep(width, width * 0.45, abs(fract(x) - 0.5)) *
      step(0.34, chance) * smoothstep(start, start + 0.8, r));
  }
  return lines;
}

const vec3 fold = vec3(0.024, 0.086, 0.353), velvet = vec3(0.122, 0.314, 0.8);
const vec3 nap = vec3(0.29, 0.502, 0.894), gilt = vec3(1.0, 0.71, 0.18);
// Two halves gather towards the sides as uShape.x opens them from 0 to 1. The
// spotlight on them stands at uShape.yz.
vec4 curtain(vec2 p) {
  float open = uShape.x;
  vec4 cloth = vec4(0.0);
  for (int i = 0; i < 2; i++) {
    float x = (p.x * (i == 0 ? -1.0 : 1.0) - open * 9.2) / mix(1.0, 0.36, open);
    // The hem trails behind while the halves travel.
    x += sin((p.y + 4.5) * 0.45) * open * (1.0 - open) * 6.4 * (4.5 - p.y) / 15.0;
    if (x < -0.05) continue;
    float wave = sin(x * 2.6 + sin(p.y * 0.35 + uTime * 2.2) * 0.25) +
      0.45 * sin(x * 5.9 + 1.3 + p.y * 0.12) + 0.22 * sin(x * 11.3 + 0.4);
    float shine =
      pow(clamp(0.5 + 0.5 * sin(x * 2.6 + 0.95), 0.0, 1.0), 6.0) * 0.55 +
      pow(clamp(0.5 + 0.5 * sin(x * 5.9 + 2.3), 0.0, 1.0), 8.0) * 0.22;
    vec3 c = mix(fold, velvet, clamp(0.52 + 0.30 * wave, 0.0, 1.0)) + nap * shine;
    vec2 lit = (p - uShape.yz) * vec2(0.55, 1.0) / 3.4;
    c *= 0.86 + 0.75 * exp(-dot(lit, lit));
    float fringe = 0.45 + 0.85 * (0.55 + 0.45 * sin(x * 40.0)) *
      clamp(0.55 + 0.5 * wave, 0.2, 1.0);
    c = mix(c, gilt * fringe, smoothstep(-3.62, -3.72, p.y + 0.05 * sin(x * 2.6)));
    c = mix(c, gilt * 1.25, smoothstep(0.10, 0.03, abs(x - 0.12)));
    float a = smoothstep(-0.02, 0.02, x);
    cloth = vec4(c, 1.0) * a + cloth * (1.0 - a);
  }
  return cloth;
}

void main() {
  vec2 p = (vPoint * 2.0 - 1.0 - uShake) * vec2(8.0, 4.5);
  vec2 from = p - uShape.xy;
  vec4 c = uKind == 0 ? vec4(glow(length(from)), 0.0)
    : uKind == 1 ? vec4(uColor, 1.0)
    : uKind == 2 ? vec4(ring(length(from)), 0.0)
    : uKind == 3 ? vec4(beam(p, from), 0.0)
    : uKind == 4 ? curtain(p)
    : vec4(uColor, 1.0) * speedLines(from);
  color = c * uAlpha;
}
`;

/** Halves the picture. The first pass keeps only what is bright enough to bloom. */
const shrinkFragment = `${header}
uniform sampler2D uPicture;
uniform vec2 uTexel;
uniform float uThreshold;
in vec2 vPoint;
out vec4 color;
void main() {
  vec3 c = texture(uPicture, vPoint).rgb * 4.0 +
    texture(uPicture, vPoint + uTexel * vec2(-1, -1)).rgb +
    texture(uPicture, vPoint + uTexel * vec2(1, -1)).rgb +
    texture(uPicture, vPoint + uTexel * vec2(-1, 1)).rgb +
    texture(uPicture, vPoint + uTexel * vec2(1, 1)).rgb;
  c /= 8.0;
  if (uThreshold > 0.0) {
    c *= smoothstep(uThreshold, uThreshold + 0.5, max(c.r, max(c.g, c.b)));
    c = min(c, vec3(1.5));
  }
  color = vec4(c, 1.0);
}
`;
/** Spreads a smaller picture over the next larger one. */
const spreadFragment = `${header}
uniform sampler2D uPicture, uSmaller;
uniform vec2 uTexel;
in vec2 vPoint;
out vec4 color;
vec3 blurred(vec2 away) {
  return texture(uSmaller, vPoint + uTexel * away).rgb;
}
void main() {
  vec3 c = blurred(vec2(-2, 0)) + blurred(vec2(2, 0)) +
    blurred(vec2(0, 2)) + blurred(vec2(0, -2)) +
    2.0 * (blurred(vec2(-1, 1)) + blurred(vec2(1, 1)) +
      blurred(vec2(-1, -1)) + blurred(vec2(1, -1)));
  color = vec4(texture(uPicture, vPoint).rgb + c * 0.06, 1.0);
}
`;
/** Adds the bloom, holds the highlights and hands the picture to the page. */
const finishFragment = `${header}
uniform sampler2D uPicture, uBloom;
uniform vec3 uRush; // centre and strength of the blur towards the glass
in vec2 vPoint;
out vec4 color;
void main() {
  vec4 picture = texture(uPicture, vPoint);
  if (uRush.z > 0.0) {
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float weights = 0.0;
    picture = vec4(0.0);
    for (int i = 0; i < 14; i++) {
      float k = (float(i) + jitter) / 14.0, weight = 1.0 - k * 0.5;
      picture += texture(uPicture, mix(vPoint, uRush.xy, k * uRush.z)) * weight;
      weights += weight;
    }
    picture /= weights;
  }
  vec3 c = picture.rgb + texture(uBloom, vPoint).rgb * 0.19;
  float peak = max(c.r, max(c.g, c.b));
  c = mix(c, vec3(peak), smoothstep(1.1, 3.4, peak) * 0.55);
  c = min(c, vec3(0.82)) + 0.18 * (1.0 - exp(-max(c - 0.82, 0.0) * 3.2));
  // WebKit skips a pixel without any alpha, light included.
  float faint = step(0.002, max(c.r, max(c.g, c.b))) / 255.0;
  color = vec4(c, clamp(picture.a, faint, 1.0));
}
`;

/** The vertex and the fragment shader of every program. */
export const sources = {
  letter: [letterVertex, letterFragment],
  mask: [letterVertex, maskFragment],
  aura: [auraVertex, auraFragment],
  sprite: [spriteVertex, spriteFragment],
  ribbon: [ribbonVertex, ribbonFragment],
  screen: [screenVertex, screenFragment],
  shrink: [screenVertex, shrinkFragment],
  spread: [screenVertex, spreadFragment],
  finish: [screenVertex, finishFragment],
} as const;
