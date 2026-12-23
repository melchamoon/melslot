const head = `#version 300 es
precision highp float;
`;

export const quadVertex = `${head}
layout(location = 0) in vec2 place;
layout(location = 1) in vec2 corner;
layout(location = 2) in vec4 colour;
layout(location = 3) in vec2 mode;
uniform vec2 stage;
out vec2 at;
out vec4 tint;
out vec2 how;
void main() {
  at = corner;
  tint = colour;
  how = mode;
  gl_Position = vec4(place / stage * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

// Pictures arrive premultiplied. Light leaves the coverage at zero, so both
// kinds of quad share one blend function and one batch.
export const quadFragment = `${head}
in vec2 at;
in vec4 tint;
in vec2 how;
uniform sampler2D picture;
out vec4 result;
void main() {
  vec4 ink = texture(picture, at);
  vec3 lit = mix(ink.rgb * tint.rgb, tint.rgb * ink.a, how.y);
  result = vec4(lit, ink.a * (1.0 - how.x)) * tint.a;
}`;

export const screenVertex = `${head}
out vec2 at;
void main() {
  at = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
}`;

export const brightShader = `${head}
in vec2 at;
uniform sampler2D picture;
uniform vec2 texel;
uniform float knee;
out vec4 result;
vec3 pick(vec2 shift) {
  vec3 light = min(texture(picture, at + shift * texel).rgb, vec3(12.0));
  float peak = max(light.r, max(light.g, light.b));
  return knee > 0.0 ? light * max(0.0, peak - knee) / max(peak, 0.001) : light;
}
void main() {
  result = vec4((pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) +
    pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.25, 1.0);
}`;

export const blurShader = `${head}
in vec2 at;
uniform sampler2D picture;
uniform vec2 step;
out vec4 result;
void main() {
  vec3 light = texture(picture, at).rgb * 0.2270270;
  light += (texture(picture, at + step * 1.3846154).rgb +
    texture(picture, at - step * 1.3846154).rgb) * 0.3162162;
  light += (texture(picture, at + step * 3.2307692).rgb +
    texture(picture, at - step * 3.2307692).rgb) * 0.0702703;
  result = vec4(light, 1.0);
}`;

export const finishShader = `${head}
in vec2 at;
uniform sampler2D picture;
uniform sampler2D light0;
uniform sampler2D light1;
uniform sampler2D light2;
uniform float bloom;
uniform vec3 flash;
uniform vec4 shocks[4];
uniform float heights[4];
uniform float ground;
out vec4 result;
const vec2 frame = vec2(16.0 / 9.0, 1.0);

// Whites roll off above 0.8 instead of clipping to a flat patch.
vec3 soften(vec3 c) {
  vec3 over = max(c - 0.8, 0.0);
  return min(c, 0.8) + 0.2 * (1.0 - exp(-over / 0.2));
}
void main() {
  vec2 spot = at;
  float ridge = 0.0;
  for (int i = 0; i < 4; i++) {
    if (heights[i] <= 0.0) continue;
    vec2 away = (at - shocks[i].xy) * frame;
    float far = length(away);
    float band = (far - shocks[i].z) / max(shocks[i].w, 0.001);
    float bump = exp(-band * band);
    spot -= away / max(far, 0.001) / frame * bump * heights[i];
    ridge += bump * heights[i];
  }
  vec4 ink = texture(picture, spot);
  vec3 c = ink.rgb;
  vec3 light = texture(light0, spot).rgb * 0.55 + texture(light1, spot).rgb * 0.6 +
    texture(light2, spot).rgb * 0.7;
  c += light * bloom + ridge * 5.0;
  c = soften(c + flash);
  // Over a film the light covers as much as it shines.
  float cover = max(ink.a, max(c.r, max(c.g, c.b)));
  result = vec4(c, max(ground, min(cover, 1.0)));
}`;
