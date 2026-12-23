import { cell, reach } from "./field.ts";
import {
  compile,
  target,
  texture,
  vertexArray,
  type Program,
  type Target,
} from "./gl.ts";
import type { GlyphShape, Ink } from "./glyphs.ts";
import { invert, multiply, place, rgb, type Matrix } from "./math.ts";
import { sources } from "./shaders.ts";
import type {
  Arrangement,
  Aura,
  Finish,
  Letter,
  Pose,
  Setting,
  SpriteKind,
  Stage,
} from "./stage.ts";

const capHeight = 0.76;
const bloomLevels = 6;
const spriteFloats = 15;
const spriteKinds: Record<SpriteKind, number> = {
  dot: 0,
  star: 1,
  streak: 2,
  paper: 3,
};
const screenKinds = { glow: 0, flash: 1, ring: 2, beam: 3, curtain: 4 };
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
  const [letter, aura, sprite, screen, shrink, spread, finish] = programs;
  return { letter, aura, sprite, screen, shrink, spread, finish };
}
type Programs = NonNullable<Awaited<ReturnType<typeof programsOf>>>;

export type Renderer = {
  stage: Stage;
  add: (character: string, shape: GlyphShape) => void;
  has: (words: readonly string[]) => boolean;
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
  const glyphs = new Map<string, Ink & { field: WebGLTexture }>();
  const upload = (data: Float32Array) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  };
  const square = upload(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  const flat = vertexArray(gl, [{ buffer: square, sizes: [2] }]);
  const box = vertexArray(gl, [{ buffer: upload(cube()), sizes: [3] }]);
  const spriteBuffer = gl.createBuffer();
  const swarm = vertexArray(gl, [
    { buffer: square, sizes: [2] },
    { buffer: spriteBuffer, sizes: [3, 4, 4, 4], instanced: true },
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
  let sprites = new Float32Array(spriteFloats * 512);
  let spriteCount = 0;

  function resize(width: number, height: number) {
    if (picture?.width === width && picture.height === height) return picture;
    for (const old of [picture, ...smaller, ...larger]) {
      if (!old) continue;
      gl.deleteTexture(old.texture);
      gl.deleteFramebuffer(old.buffer);
    }
    const halves = Array.from({ length: bloomLevels }, (_, i) => [
      Math.max(2, width >> (i + 1)),
      Math.max(2, height >> (i + 1)),
    ]);
    smaller = halves.map(([w, h]) => target(gl, w, h));
    larger = halves.slice(0, -1).map(([w, h]) => target(gl, w, h));
    return (picture = target(gl, width, height));
  }
  function use(name: keyof Programs) {
    const { program, at } = programs[name];
    gl.useProgram(program);
    gl.uniform2f(at.uShake, shake.x / 8, shake.y / 4.5);
    gl.uniform1f(at.uTime, time);
    return at;
  }
  // Sprites collect until something else has to be painted over them.
  function flush() {
    if (!spriteCount) return;
    use("sprite");
    gl.bindVertexArray(swarm);
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuffer);
    const used = sprites.subarray(0, spriteCount * spriteFloats);
    gl.bufferData(gl.ARRAY_BUFFER, used, gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, spriteCount);
    spriteCount = 0;
  }

  // Skips the letters that cannot be seen.
  function* arrange(words: readonly Letter[], look: Arrangement) {
    for (const [i, letter] of words.entries()) {
      const pose: Pose | undefined = look.motion ? look.motion(letter, i) : {};
      const glyph = glyphs.get(letter.character);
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
      gl.bindTexture(gl.TEXTURE_2D, glyph.field);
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
    const { x = 0, y, gap = 0.04 } = setting;
    const inks = Array.from(text, (character) => {
      const ink = glyphs.get(character);
      if (!ink) throw new Error("Missing title glyph " + character);
      return { character, ...ink };
    });
    const length =
      inks.reduce((sum, ink) => sum + ink.width, 0) + gap * (inks.length - 1);
    const em = "em" in setting ? setting.em : setting.width / length;
    let left = x - (length * em) / 2;
    return inks.map(({ character, width, middle }) => {
      const centre = left + (width * em) / 2;
      left += (width + gap) * em;
      return { character, em, x: centre, y: y + (middle - capHeight / 2) * em };
    });
  }

  // Each plate is painted across the whole line before the one in front, so
  // that no letter's rim ever covers its neighbor's face.
  function letters(
    words: readonly Letter[],
    metal: Parameters<Stage["letters"]>[1],
    look: Finish = {},
  ) {
    flush();
    const arranged = [...arrange(words, look)].map((item) => ({
      ...item,
      back: invert(item.model),
    }));
    if (!arranged.length) return;
    const at = use("letter");
    const { heat = 0, white = 0, light = 1, hue = 0, sweep } = look;
    gl.bindVertexArray(box);
    // The far sides of the box also cover the LCD when a letter flies past.
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.uniform1f(at.uLight, light);
    gl.uniform1f(at.uHue, hue);
    if (sweep) gl.uniform3f(at.uSweep, sweep.x, sweep.width, sweep.strength);
    else gl.uniform3f(at.uSweep, 0, 1, 0);
    if (picture) gl.uniform1f(at.uPixel, 1 / picture.width);
    for (const layer of metal.toReversed()) {
      const [growth, front, behind] = layer.slab;
      const margin = growth + 0.02;
      gl.uniform4fv(at.uSlab, layer.slab);
      gl.uniform1f(at.uChamfer, layer.chamfer);
      gl.uniform3fv(at.uRamp, layer.ramp);
      gl.uniform4fv(at.uPolish, layer.polish);
      gl.uniform2fv(at.uDome, layer.dome);
      gl.uniform1f(at.uRainbow, layer.rainbow);
      gl.uniform3f(at.uCentre, 0, 0, (front + behind) / 2);
      for (const { letter, glyph, pose, alpha, model, back } of arranged) {
        gl.uniform3f(
          at.uHalf,
          Math.min(glyph.width / 2 + margin, reach),
          Math.min(glyph.height / 2 + margin, reach),
          (front - behind) / 2 + 0.004,
        );
        gl.uniformMatrix4fv(at.uModel, false, model);
        gl.uniformMatrix3fv(at.uNormal, false, normals(back));
        gl.uniform3fv(at.uEye, eye(back));
        gl.uniform2f(at.uInk, glyph.width, glyph.height);
        gl.uniform3f(at.uSet, letter.x, letter.y, letter.em);
        gl.uniform1f(at.uAlpha, alpha);
        gl.uniform1f(at.uHeat, pose.heat ?? heat);
        gl.uniform1f(at.uWhite, pose.white ?? white);
        gl.bindTexture(gl.TEXTURE_2D, glyph.field);
        gl.drawArrays(gl.TRIANGLES, 0, 36);
      }
    }
    gl.disable(gl.CULL_FACE);
  }

  const stage: Stage = {
    line,
    letters,
    halo: (words, look) => aura(words, look, false),
    shadow: (words, look) => aura(words, look, true),
    sprite({ kind, x, y, z, size, color, alpha, ...look }) {
      if (calm || alpha <= 0.004 || size <= 0) return;
      const { roll = 0, wide = 1, high = 1, shade = 1, sheen = 0 } = look;
      const start = spriteCount++ * spriteFloats;
      if (start + spriteFloats > sprites.length) {
        const more = new Float32Array(sprites.length * 2);
        more.set(sprites);
        sprites = more;
      }
      const [right, up] = [Math.cos(roll) * size, Math.sin(roll) * size];
      sprites.set([x, y, z, right * wide, up * wide], start);
      sprites.set([-up * high, right * high, ...color, alpha], start + 5);
      const solid = kind === "paper" ? 1 : 0;
      sprites.set([spriteKinds[kind], solid, shade, sheen], start + 11);
    },
    glow: (x, y, radius, color, alpha) =>
      screen("glow", [x, y, radius, 0], color, alpha),
    flash(color, alpha) {
      if (!calm) screen("flash", [0, 0, 0, 0], color, alpha);
    },
    ring({ x = 0, y, radius, width }, color, alpha) {
      if (!calm) screen("ring", [x, y, radius, width], color, alpha);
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
    add(character, { field, ...ink }) {
      const made = texture(gl);
      const [format, type] = [gl.RG, gl.FLOAT];
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RG16F,
        cell,
        cell,
        0,
        format,
        type,
        field,
      );
      glyphs.set(character, { ...ink, field: made });
    },
    has: (words) =>
      words.every((word) => Array.from(word).every((c) => glyphs.has(c))),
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
