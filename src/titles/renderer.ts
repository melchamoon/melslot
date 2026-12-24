import { em, farCell } from "./field.ts";
import {
  batch,
  compile,
  target,
  texture,
  vertexArray,
  type Program,
  type Target,
} from "./gl.ts";
import {
  capHeight,
  type GlyphName,
  type GlyphShape,
  type Ink,
} from "./glyphs.ts";
import { invert, multiply, place, rgb, type Matrix } from "./math.ts";
import { sources } from "./shaders.ts";
import type {
  Arrangement,
  Aura,
  Finish,
  Layer,
  Letter,
  Metal,
  Pose,
  Ribbon,
  Setting,
  SpriteKind,
  Stage,
} from "./stage.ts";

/** A letter in its place and the way back into its own space. */
type Packed = {
  letter: Letter;
  glyph: Glyph;
  pose: Pose;
  alpha: number;
  model: Matrix;
  back: Matrix;
};
type Glyph = Ink & {
  near: WebGLTexture;
  far: WebGLTexture;
  /** Half the size of the near field in em. */
  reach: readonly [number, number];
};

const bloomLevels = 6;
/** The first three only add light. The others cover what is behind them. */
const spriteKinds: Record<SpriteKind, number> = {
  dot: 0,
  star: 1,
  streak: 2,
  paper: 3,
  petal: 4,
  flake: 5,
  smoke: 6,
  badge: 7,
  splash: 8,
};
const opaque = (kind: SpriteKind) =>
  ["paper", "petal", "flake", "smoke"].includes(kind);
const ribbonKinds: Record<Ribbon["kind"], number> = {
  light: 0,
  solid: 1,
  haze: 2,
};
const screenKinds = {
  glow: 0,
  flash: 1,
  ring: 2,
  beam: 3,
  curtain: 4,
  speedLines: 5,
};
const still = place({});

// Two triangles for each of the six sides of a cube.
function cube() {
  const corners: number[] = [];
  const square = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-1, 1])
      for (let i = 0; i < square.length; i += 2) {
        const corner = [0, 0, 0];
        corner[axis] = side;
        corner[(axis + 1) % 3] = square[i] * side;
        corner[(axis + 2) % 3] = square[i + 1];
        corners.push(...corner);
      }
  return new Float32Array(corners);
}

async function programsOf(gl: WebGL2RenderingContext) {
  const programs = await compile(gl, Object.values(sources));
  if (!programs) return undefined;
  const [letter, mask, aura, sprite, ribbon, screen, shrink, spread, finish] =
    programs;
  return {
    letter,
    mask,
    aura,
    sprite,
    ribbon,
    screen,
    shrink,
    spread,
    finish,
  };
}
type Programs = NonNullable<Awaited<ReturnType<typeof programsOf>>>;

export type Renderer = {
  stage: Stage;
  add: (name: GlyphName, shape: GlyphShape) => void;
  /** Paints one moment. The picture is scale times the size of the canvas. */
  frame: (
    paint: () => void,
    moment: {
      time: number;
      shake: { x: number; y: number };
      scale: number;
      calm: boolean;
    },
  ) => void;
};

/** Resolves to nothing where the graphics driver cannot draw the titles. */
export async function createRenderer(gl: WebGL2RenderingContext) {
  if (
    !gl.getExtension("EXT_color_buffer_float") &&
    !gl.getExtension("EXT_color_buffer_half_float")
  )
    return undefined;
  const programs = await programsOf(gl);
  return programs && renderer(gl, programs);
}

function renderer(gl: WebGL2RenderingContext, programs: Programs): Renderer {
  const glyphs = new Map<GlyphName, Glyph>();
  const upload = (data: Float32Array) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  };
  const square = upload(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  const flat = vertexArray(gl, [{ buffer: square, sizes: [2] }]);
  const box = vertexArray(gl, [{ buffer: upload(cube()), sizes: [3] }]);
  const sprites = batch(gl, 15);
  const swarm = vertexArray(gl, [
    { buffer: square, sizes: [2] },
    { buffer: sprites.buffer, sizes: [3, 4, 4, 4], instanced: true },
  ]);
  const ribbons = batch(gl, 10);
  const strands = vertexArray(gl, [
    { buffer: ribbons.buffer, sizes: [3, 1, 4, 2] },
  ]);

  let picture: Target | undefined;
  // Each level halves the one before it. The second set builds the bloom back
  // up from the smallest.
  let smaller: Target[] = [];
  let larger: Target[] = [];
  let time = 0;
  let calm = false;
  let shake = { x: 0, y: 0 };
  let rushing = { y: 0, amount: 0 };

  function resize(width: number, height: number) {
    if (picture?.width === width && picture.height === height) return picture;
    for (const old of [picture, ...smaller, ...larger]) {
      if (!old) continue;
      gl.deleteTexture(old.texture);
      gl.deleteFramebuffer(old.buffer);
      gl.deleteRenderbuffer(old.mask);
    }
    const halves = Array.from({ length: bloomLevels }, (_, i) => [
      Math.max(2, width >> (i + 1)),
      Math.max(2, height >> (i + 1)),
    ]);
    smaller = halves.map(([w, h]) => target(gl, w, h));
    larger = halves.slice(0, -1).map(([w, h]) => target(gl, w, h));
    return (picture = target(gl, width, height, true));
  }
  function use(name: keyof Programs) {
    const { program, at } = programs[name];
    gl.useProgram(program);
    gl.uniform2f(at.uShake, shake.x / 8, shake.y / 4.5);
    gl.uniform1f(at.uTime, time);
    return at;
  }
  // Sprites and ribbons collect until something else has to be painted over
  // them. One of the two is always empty.
  function flush() {
    if (!sprites.empty()) {
      use("sprite");
      gl.bindVertexArray(swarm);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sprites.send());
    }
    if (!ribbons.empty()) {
      use("ribbon");
      gl.bindVertexArray(strands);
      gl.drawArrays(gl.TRIANGLES, 0, ribbons.send());
    }
  }

  // Skips the letters that cannot be seen.
  function* arrange(words: readonly Letter[], look: Arrangement) {
    for (const [i, letter] of words.entries()) {
      const pose: Pose | undefined = look.motion ? look.motion(letter, i) : {};
      const glyph = glyphs.get(`${letter.face} ${letter.character}`);
      const alpha = (pose?.alpha ?? 1) * (look.alpha ?? 1);
      if (!pose || !glyph || alpha <= 0.003) continue;
      const model = multiply(
        look.group ?? still,
        place({
          ...pose,
          x: letter.x + (pose.x ?? 0),
          y: letter.y + (pose.y ?? 0),
          scale: letter.em * (pose.scale ?? 1),
          skew: look.skew,
        }),
      );
      yield { letter, glyph, pose, alpha, model };
    }
  }
  function aura(words: readonly Letter[], look: Aura, shadow: boolean) {
    flush();
    const at = use("aura");
    gl.bindVertexArray(flat);
    gl.uniform3fv(at.uColor, rgb(look.color));
    gl.uniform2fv(at.uSpread, look.spread);
    gl.uniform1i(at.uShadow, Number(shadow));
    for (const { glyph, alpha, model } of arrange(words, look)) {
      gl.uniformMatrix4fv(at.uModel, false, model);
      gl.uniform1f(at.uAlpha, alpha);
      gl.bindTexture(gl.TEXTURE_2D, glyph.far);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  function screen(
    kind: keyof typeof screenKinds,
    shape: readonly [number, number, number, number],
    color: Parameters<Stage["glow"]>[3],
    alpha: number,
  ) {
    if (alpha <= 0.002) return;
    flush();
    const at = use("screen");
    gl.bindVertexArray(flat);
    gl.uniform1i(at.uKind, screenKinds[kind]);
    gl.uniform4fv(at.uShape, shape);
    gl.uniform3fv(at.uColor, typeof color === "string" ? rgb(color) : color);
    gl.uniform1f(at.uAlpha, alpha);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function line(text: string, setting: Setting): Letter[] {
    const { face = "dela", x = 0, y, gap = 0.04 } = setting;
    const inks = Array.from(text, (character) => {
      const name: GlyphName = `${face} ${character}`;
      const ink = glyphs.get(name);
      if (!ink) throw new Error("Missing title glyph " + name);
      return { character, width: ink.width, middle: ink.middle };
    });
    const length =
      inks.reduce((sum, ink) => sum + ink.width, 0) + gap * (inks.length - 1);
    const size =
      "em" in setting
        ? setting.em
        : Math.min(setting.width / length, setting.largest ?? Infinity);
    let left = x - (length * size) / 2;
    return inks.map(({ character, width, middle }) => {
      const centre = left + (width * size) / 2;
      left += (width + gap) * size;
      return {
        face,
        character,
        em: size,
        x: centre,
        y: y + (middle - capHeight / 2) * size,
      };
    });
  }

  /** Turns the box to one layer of one letter. */
  function pack(
    at: Program["at"],
    { glyph, model, back }: Packed,
    [growth, front, behind]: Layer["slab"],
  ) {
    const margin = growth + 0.02;
    gl.uniform3f(at.uCentre, 0, 0, (front + behind) / 2);
    gl.uniform3f(
      at.uHalf,
      Math.min(glyph.width / 2 + margin, glyph.reach[0]),
      Math.min(glyph.height / 2 + margin, glyph.reach[1]),
      (front - behind) / 2 + 0.004,
    );
    gl.uniformMatrix4fv(at.uModel, false, model);
    gl.uniform3fv(at.uEye, eye(back));
    gl.uniform2fv(at.uReach, glyph.reach);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, glyph.near);
  }
  /**
   * Leaves one bit for every layer in the pixels that it will cover for good.
   * Most of a plate lies behind the face, and its light is costly to compute.
   */
  function cover(arranged: readonly Packed[], metal: Metal) {
    const solid = arranged.filter(
      ({ alpha, pose }) => alpha === 1 && !pose.cut,
    );
    if (metal.length < 2 || !solid.length) return;
    const at = use("mask");
    gl.enable(gl.STENCIL_TEST);
    gl.stencilMask(255);
    gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.stencilFunc(gl.ALWAYS, 255, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.colorMask(false, false, false, false);
    for (const [depth, { slab }] of metal.slice(0, -1).entries()) {
      gl.stencilMask(1 << depth);
      gl.uniform4fv(at.uSlab, slab);
      for (const letter of solid) {
        pack(at, letter, slab);
        gl.drawArrays(gl.TRIANGLES, 0, 36);
      }
    }
    gl.colorMask(true, true, true, true);
    // Without any writes the test can come before the costly shader.
    gl.stencilMask(0);
  }

  // Each plate is painted across the whole line before the one in front, so
  // that no letter's rim ever covers its neighbor's face.
  function letters(words: readonly Letter[], metal: Metal, look: Finish = {}) {
    flush();
    const arranged = [...arrange(words, look)].map((item) => ({
      ...item,
      back: invert(item.model),
    }));
    if (!arranged.length) return;
    gl.bindVertexArray(box);
    // The far sides of the box also cover the LCD when a letter flies past.
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    cover(arranged, metal);
    const at = use("letter");
    const { heat = 0, white = 0, light = 1, hue = 0, sweep } = look;
    gl.uniform1f(at.uLight, light);
    gl.uniform1f(at.uHue, hue);
    if (sweep) gl.uniform3f(at.uSweep, sweep.x, sweep.width, sweep.strength);
    else gl.uniform3f(at.uSweep, 0, 1, 0);
    if (picture) gl.uniform1f(at.uPixel, 1 / picture.width);
    gl.uniform1i(at.uFar, 1);
    for (const [depth, layer] of [...metal.entries()].toReversed()) {
      gl.stencilFunc(gl.EQUAL, 0, (1 << depth) - 1);
      gl.uniform4fv(at.uSlab, layer.slab);
      gl.uniform1f(at.uChamfer, layer.chamfer);
      gl.uniform3fv(at.uRamp, layer.ramp);
      gl.uniform4fv(at.uPolish, layer.polish);
      gl.uniform2fv(at.uDome, layer.dome);
      gl.uniform1f(at.uRainbow, layer.rainbow);
      gl.uniform1f(at.uGlow, layer.glow);
      for (const packed of arranged) {
        const { letter, glyph, pose, alpha, back } = packed;
        pack(at, packed, layer.slab);
        const [across, up, away] = pose.cut ?? [0, 0, 0];
        gl.uniform4f(at.uCut, across, up, away, pose.cut ? 1 : 0);
        gl.uniformMatrix3fv(at.uNormal, false, normals(back));
        gl.uniform2f(at.uInk, glyph.width, glyph.height);
        gl.uniform3f(at.uSet, letter.x, letter.y, letter.em);
        gl.uniform1f(at.uAlpha, alpha);
        gl.uniform1f(at.uHeat, pose.heat ?? heat);
        gl.uniform1f(at.uWhite, pose.white ?? white);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, glyph.far);
        gl.drawArrays(gl.TRIANGLES, 0, 36);
      }
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
  }

  // Two triangles between each two points of the path.
  function ribbon(path: Parameters<Stage["ribbon"]>[0], look: Ribbon) {
    const { kind, width, color, alpha, core = 0.8 } = look;
    if (alpha <= 0.003) return;
    if (!sprites.empty()) flush();
    const edges = path.map(([x, y, z], i) => {
      const from = path[Math.max(0, i - 1)];
      const to = path[Math.min(path.length - 1, i + 1)];
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      const half = width(i / (path.length - 1)) / (Math.hypot(dx, dy) || 1);
      return [1, -1].map((side) => [
        x - dy * half * side,
        y + dx * half * side,
        z,
        side,
      ]);
    });
    const paint = [...color, alpha, ribbonKinds[kind], core];
    for (let i = 1; i < edges.length; i++) {
      const [[a, b], [c, d]] = [edges[i - 1], edges[i]];
      for (const corner of [a, b, c, b, d, c]) ribbons.add(...corner, ...paint);
    }
  }

  const stage: Stage = {
    line,
    letters,
    halo: (words, look) => aura(words, look, false),
    shadow: (words, look) => aura(words, look, true),
    sprite({ kind, x, y, z, size, color, alpha, ...look }) {
      if (calm || alpha <= 0.004 || size <= 0) return;
      if (!ribbons.empty()) flush();
      const { roll = 0, wide = 1, high = 1, shade = 1, detail = 0 } = look;
      const [right, up] = [Math.cos(roll) * size, Math.sin(roll) * size];
      const sides = [right * wide, up * wide, -up * high, right * high];
      const paint = [...color, alpha, spriteKinds[kind], Number(opaque(kind))];
      sprites.add(x, y, z, ...sides, ...paint, shade, detail);
    },
    ribbon(path, look) {
      if (!calm) ribbon(path, look);
    },
    glow: (x, y, radius, color, alpha) =>
      screen("glow", [x, y, radius, 0], color, alpha),
    flash(color, alpha) {
      if (!calm) screen("flash", [0, 0, 0, 0], color, alpha);
    },
    ring({ x = 0, y, radius, width }, color, alpha) {
      if (!calm) screen("ring", [x, y, radius, width], color, alpha);
    },
    speedLines({ x = 0, y, radius, seed }, color, alpha) {
      if (!calm) screen("speedLines", [x, y, radius, seed], color, alpha);
    },
    beam: ({ x, y, angle, spread }, color, alpha) =>
      screen("beam", [x, y, angle, spread], color, alpha),
    curtain: (open, { x, y }) => screen("curtain", [open, x, y, 0], "#fff", 1),
    rush(y, amount) {
      if (!calm) rushing = { y, amount };
    },
  };

  function pass(to: Target | null, from: WebGLTexture, at: Program["at"]) {
    const { width, height } = to ?? gl.canvas;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.buffer ?? null);
    // Every pixel is painted again, so nothing old has to be fetched first.
    if (to) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    gl.viewport(0, 0, width, height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.uniform1i(at.uPicture, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // Halve the picture down to a few pixels and add every size back up.
  function bloom(source: Target) {
    let at = use("shrink");
    let from = source;
    for (const to of smaller) {
      gl.uniform2f(at.uTexel, 1 / from.width, 1 / from.height);
      gl.uniform1f(at.uThreshold, from === source ? 0.8 : 0);
      pass(to, from.texture, at);
      from = to;
    }
    at = use("spread");
    for (const [i, to] of [...larger.entries()].toReversed()) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, from.texture);
      gl.uniform1i(at.uSmaller, 1);
      gl.uniform2f(at.uTexel, 0.5 / from.width, 0.5 / from.height);
      pass(to, smaller[i].texture, at);
      from = to;
    }
    return from;
  }

  return {
    stage,
    add(name, { near, size, far, ...ink }) {
      const [columns, rows] = size;
      glyphs.set(name, {
        ...ink,
        near: fieldTexture(gl, near, columns, rows),
        far: fieldTexture(gl, far, farCell, farCell),
        reach: [columns / em / 2, rows / em / 2],
      });
    },
    frame(paint, moment) {
      ({ time, shake, calm } = moment);
      rushing = { y: 0, amount: 0 };
      const { width, height } = gl.canvas;
      const { scale } = moment;
      const source = resize(
        Math.round(width * scale),
        Math.round(height * scale),
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, source.buffer);
      gl.viewport(0, 0, source.width, source.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE0);
      paint();
      flush();
      gl.disable(gl.BLEND);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.STENCIL_ATTACHMENT]);
      gl.bindVertexArray(flat);
      const light = bloom(source);
      const at = use("finish");
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, light.texture);
      gl.uniform1i(at.uBloom, 1);
      gl.uniform3f(at.uRush, 0.5, rushing.y / 9 + 0.5, rushing.amount);
      pass(null, source.texture, at);
    },
  };
}

// Half floats are the only ones every driver can blend between.
function fieldTexture(
  gl: WebGL2RenderingContext,
  field: Float32Array,
  width: number,
  height: number,
) {
  const made = texture(gl);
  const [stored, given] =
    field.length === width * height ? [gl.R16F, gl.RED] : [gl.RG16F, gl.RG];
  const [kind, type] = [gl.TEXTURE_2D, gl.FLOAT];
  gl.texImage2D(kind, 0, stored, width, height, 0, given, type, field);
  return made;
}
const eye = (m: Matrix) => [
  m[8] * 16 + m[12],
  m[9] * 16 + m[13],
  m[10] * 16 + m[14],
];
// Normals turn with the transposed inverse.
const normals = (m: Matrix) => [
  m[0],
  m[4],
  m[8],
  m[1],
  m[5],
  m[9],
  m[2],
  m[6],
  m[10],
];
