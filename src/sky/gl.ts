// A small sprite renderer for the SKY BONUS stage. Quads are batched into a
// half-float scene, then one pass adds bloom and shock waves.
import { idle } from "../gl-idle.ts";
import {
  blurShader,
  brightShader,
  finishShader,
  screenVertex,
} from "./shaders.ts";
import { quadFragment, quadVertex } from "./shaders.ts";

export const stageWidth = 1280;
export const stageHeight = 720;

export type Rgb = readonly [number, number, number];
export const white: Rgb = [1, 1, 1];

export type Texture = {
  handle: WebGLTexture;
  width: number;
  height: number;
};
export type Sprite = {
  texture: Texture;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  width: number;
  height: number;
};
export type Quad = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Anchor inside the quad, 0..1. The default is its centre. */
  ax?: number;
  ay?: number;
  angle?: number;
  /** Horizontal shear, in widths of the quad's own height. */
  skew?: number;
  alpha?: number;
  /** 0 paints over the scene, 1 only adds light. */
  add?: number;
  /** 1 replaces the picture with a silhouette in the tint colour. */
  fill?: number;
  tint?: Rgb;
};
export type Shock = {
  x: number;
  y: number;
  radius: number;
  width: number;
  strength: number;
};
export type Finish = {
  flash?: Rgb;
  shocks?: readonly Shock[];
  bloom?: number;
};
export type Painter = NonNullable<ReturnType<typeof createPainter>>;

const maxQuads = 4096;
const stride = 10;
const maxShocks = 4;
const bloomLevels = 3;

type Target = {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  width: number;
  height: number;
};

function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw Error("sky shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  let checked = false;
  function check() {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
      throw Error(`sky program: ${gl.getProgramInfoLog(program)}`);
    return true;
  }
  const places = new Map<string, WebGLUniformLocation | null>();
  return {
    use() {
      // Asking right after the link would wait for the compiler. The first
      // picture comes much later, when the art and the fonts have arrived.
      checked ||= check();
      gl.useProgram(program);
    },
    /** Keeps the answer for the first picture. A failure shows up there. */
    ask() {
      checked ||= gl.getProgramParameter(program, gl.LINK_STATUS) === true;
    },
    at(name: string) {
      if (!places.has(name))
        places.set(name, gl.getUniformLocation(program, name));
      return places.get(name) ?? null;
    },
  };
}

function indexQuads() {
  const list = new Uint16Array(maxQuads * 6);
  for (let i = 0; i < maxQuads; i++)
    list.set(
      [0, 1, 2, 2, 1, 3].map((n) => n + i * 4),
      i * 6,
    );
  return list;
}

/** What a canvas keeps for the next stage that is shown on it. */
function equip(gl: WebGL2RenderingContext) {
  // Half-float light keeps its headroom until the bloom. Without the
  // extension the same passes run on 8-bit targets with a lower threshold.
  const deep = !!(
    gl.getExtension("EXT_color_buffer_float") ??
    gl.getExtension("EXT_color_buffer_half_float")
  );
  gl.getExtension("OES_texture_float_linear");
  const wide = gl.getExtension("EXT_texture_filter_anisotropic");
  const quads = compile(gl, quadVertex, quadFragment);
  const bright = compile(gl, screenVertex, brightShader);
  const blurPass = compile(gl, screenVertex, blurShader);
  const finishing = compile(gl, screenVertex, finishShader);
  const settled = idle(gl).then(() => {
    for (const program of [quads, bright, blurPass, finishing]) program.ask();
  });

  const vao = gl.createVertexArray();
  const empty = gl.createVertexArray();
  const vertices = new Float32Array(maxQuads * 4 * stride);
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
  let offset = 0;
  for (const [index, size] of [2, 2, 4, 2].entries()) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride * 4, offset);
    offset += size * 4;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indexQuads(), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {
    ...{ deep, wide, quads, bright, blurPass, finishing, settled },
    ...{ vao, empty, vertices, buffer },
  };
}
const equipment = new WeakMap<HTMLCanvasElement, ReturnType<typeof equip>>();

/** A canvas that has its size before its context needs no second buffer. */
export function sizeCanvas(canvas: HTMLCanvasElement, width: number) {
  const w = Math.max(320, Math.round(width / 16) * 16);
  const h = (w / 16) * 9;
  // Every new size waits for the graphics process, even an equal one.
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  return { w, h };
}

/** A clear painter leaves the page behind it in sight. */
export function createPainter(canvas: HTMLCanvasElement, clear = false) {
  const context = canvas.getContext("webgl2", {
    alpha: clear,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "high-performance",
  });
  if (!context) return undefined;
  const gl = context;
  const known = equipment.get(canvas);
  const kit = known ?? equip(gl);
  equipment.set(canvas, kit);
  const { deep, wide, quads, bright, blurPass, finishing } = kit;
  const { vao, empty, vertices, buffer } = kit;
  if (known) {
    // The canvas still holds the last picture of the stage before.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, clear ? 0 : 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  let closed = false;
  let count = 0;
  let bound: Texture | undefined;
  let scene: Target | undefined;
  let glow: [Target, Target][] = [];
  const textures = new Set<WebGLTexture>();

  function target(width: number, height: number): Target {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(
      gl.TEXTURE_2D,
      1,
      deep ? gl.RGBA16F : gl.RGBA8,
      width,
      height,
    );
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0,
    );
    return { texture, frame, width, height };
  }
  function drop({ texture, frame }: Target) {
    gl.deleteFramebuffer(frame);
    gl.deleteTexture(texture);
  }
  function resize(width: number) {
    const { w, h } = sizeCanvas(canvas, width);
    if (scene?.width === w) return;
    if (scene) drop(scene);
    glow.flat().forEach(drop);
    scene = target(w, h);
    glow = Array.from({ length: bloomLevels }, (_, i) => {
      const size = 4 << i;
      const across = Math.max(1, Math.round(w / size));
      const down = Math.max(1, Math.round(h / size));
      return [target(across, down), target(across, down)];
    });
  }

  function load(source: TexImageSource, width: number, height: number) {
    const handle = gl.createTexture();
    const texture = { handle, width, height };
    // A picture that arrives late must not stay behind in the next stage.
    if (closed) {
      gl.deleteTexture(handle);
      return texture;
    }
    textures.add(handle);
    update(texture, source);
    if (wide)
      gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return texture;
  }
  function update(texture: Texture, source: TexImageSource) {
    if (closed) return;
    flush();
    gl.bindTexture(gl.TEXTURE_2D, texture.handle);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bound = undefined;
  }
  const whole = (texture: Texture): Sprite => ({
    texture,
    u0: 0,
    v0: 0,
    u1: 1,
    v1: 1,
    width: texture.width,
    height: texture.height,
  });
  // A cell of an atlas, in pixels of the original picture.
  const cell = (
    texture: Texture,
    x: number,
    y: number,
    width: number,
    height: number,
  ): Sprite => ({
    texture,
    u0: x / texture.width,
    v0: y / texture.height,
    u1: (x + width) / texture.width,
    v1: (y + height) / texture.height,
    width,
    height,
  });

  function begin() {
    if (!scene) resize(stageWidth);
    if (!scene) return;
    count = 0;
    bound = undefined;
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.frame);
    gl.viewport(0, 0, scene.width, scene.height);
    gl.clearColor(0, 0, 0, clear ? 0 : 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  function flush() {
    if (!count || !bound) return;
    quads.use();
    gl.uniform2f(quads.at("stage"), stageWidth, stageHeight);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, bound.handle);
    gl.uniform1i(quads.at("picture"), 0);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      0,
      vertices.subarray(0, count * 4 * stride),
    );
    gl.drawElements(gl.TRIANGLES, count * 6, gl.UNSIGNED_SHORT, 0);
    count = 0;
  }

  // The camera only slides. Pictures grow by their own size, never pull back.
  const camera = { x: 0, y: 0 };
  function draw(sprite: Sprite, quad: Quad) {
    const alpha = quad.alpha ?? 1;
    if (alpha <= 0 || !quad.width || !quad.height) return;
    if (bound !== sprite.texture || count === maxQuads) {
      flush();
      bound = sprite.texture;
    }
    const { width, height, ax = 0.5, ay = 0.5, angle = 0, skew = 0 } = quad;
    const { add = 0, fill = 0, tint = white } = quad;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let at = count++ * 4 * stride;
    for (let corner = 0; corner < 4; corner++) {
      const right = corner & 1;
      const low = corner >> 1;
      const down = (low - ay) * height;
      const across = (right - ax) * width - down * skew;
      vertices[at] = quad.x + across * cos - down * sin - camera.x;
      vertices[at + 1] = quad.y + across * sin + down * cos - camera.y;
      vertices[at + 2] = right ? sprite.u1 : sprite.u0;
      vertices[at + 3] = low ? sprite.v1 : sprite.v0;
      vertices[at + 4] = tint[0];
      vertices[at + 5] = tint[1];
      vertices[at + 6] = tint[2];
      vertices[at + 7] = alpha;
      vertices[at + 8] = add;
      vertices[at + 9] = fill;
      at += stride;
    }
  }

  function screenPass(output: Target | undefined) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, output?.frame ?? null);
    // The pass paints every pixel. A phone need not fetch the old ones first.
    if (output)
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    gl.viewport(
      0,
      0,
      output?.width ?? canvas.width,
      output?.height ?? canvas.height,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function feed(unit: number, texture: WebGLTexture) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }
  function spreadLight(source: Target) {
    let from = source;
    for (const [level, [near, far]] of glow.entries()) {
      bright.use();
      feed(0, from.texture);
      gl.uniform1i(bright.at("picture"), 0);
      gl.uniform2f(bright.at("texel"), 1 / from.width, 1 / from.height);
      gl.uniform1f(bright.at("knee"), level ? 0 : deep ? 1 : 0.9);
      screenPass(near);
      blurPass.use();
      gl.uniform1i(blurPass.at("picture"), 0);
      feed(0, near.texture);
      gl.uniform2f(blurPass.at("step"), 1 / near.width, 0);
      screenPass(far);
      feed(0, far.texture);
      gl.uniform2f(blurPass.at("step"), 0, 1 / near.height);
      screenPass(near);
      from = near;
    }
  }
  function end(look: Finish = {}) {
    flush();
    if (!scene) return;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(empty);
    const bloom = look.bloom ?? 1;
    if (bloom > 0) spreadLight(scene);
    finishing.use();
    feed(0, scene.texture);
    gl.uniform1i(finishing.at("picture"), 0);
    for (const [i, [near]] of glow.entries()) {
      feed(i + 1, near.texture);
      gl.uniform1i(finishing.at(`light${i}`), i + 1);
    }
    gl.uniform1f(finishing.at("bloom"), bloom);
    gl.uniform1f(finishing.at("ground"), clear ? 0 : 1);
    const flash = look.flash ?? [0, 0, 0];
    gl.uniform3f(finishing.at("flash"), flash[0], flash[1], flash[2]);
    const waves = new Float32Array(maxShocks * 4);
    const heights = new Float32Array(maxShocks);
    look.shocks?.slice(-maxShocks).forEach((wave, i) => {
      waves.set(
        [
          wave.x / stageWidth,
          1 - wave.y / stageHeight,
          wave.radius / stageHeight,
          wave.width / stageHeight,
        ],
        i * 4,
      );
      heights[i] = wave.strength / stageHeight;
    });
    gl.uniform4fv(finishing.at("shocks"), waves);
    gl.uniform1fv(finishing.at("heights"), heights);
    screenPass(undefined);
    gl.bindVertexArray(null);
  }
  /** Runs every program once. */
  function rehearse() {
    const speck = document.createElement("canvas");
    speck.width = speck.height = 1;
    begin();
    draw(whole(load(speck, 1, 1)), { x: 0, y: 0, width: 9, height: 9 });
    end();
  }
  /** The context stays. Ending one stalls the page until all is drawn. */
  function dispose() {
    closed = true;
    for (const handle of textures) gl.deleteTexture(handle);
    textures.clear();
    if (scene) drop(scene);
    glow.flat().forEach(drop);
    glow = [];
    scene = undefined;
  }
  return {
    camera,
    resize,
    load,
    update,
    whole,
    cell,
    begin,
    draw,
    end,
    rehearse,
    /** The programs can be used without a wait. */
    settled: kit.settled,
    idle: () => idle(gl),
    dispose,
    /** Nothing can be drawn any more, also because the stage was closed. */
    get lost() {
      return closed || gl.isContextLost();
    },
  };
}
