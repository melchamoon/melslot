import { idle } from "../gl-idle.ts";

export type Program = {
  program: WebGLProgram;
  at: Record<string, WebGLUniformLocation | null>;
};
export type Target = {
  texture: WebGLTexture;
  buffer: WebGLFramebuffer;
  mask: WebGLRenderbuffer | null;
  width: number;
  height: number;
};

/**
 * Some browsers draw in software without saying so. Getting the titles ready
 * would then keep the processor busy for many seconds.
 */
export function drawsInSoftware(gl: WebGL2RenderingContext) {
  let name = String(gl.getParameter(gl.RENDERER));
  // Chrome and Safari only tell the real name through the extension.
  const extension =
    name === "WebKit WebGL" && gl.getExtension("WEBGL_debug_renderer_info");
  if (extension)
    name = String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL));
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

const pause = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Compiles pairs of shaders without blocking the page on the driver. The
 * programs keep the order of the pairs.
 */
export async function compile(
  gl: WebGL2RenderingContext,
  pairs: readonly (readonly [vertex: string, fragment: string])[],
) {
  // Chrome only watches the programs that are linked after this call. For the
  // others, asking whether they are ready waits until they are.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const programs = pairs.map(([vertex, fragment]) => {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) continue;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    // Attributes take their places in the order the shader names them.
    [...vertex.matchAll(/^in \w+ (\w+);/gm)].forEach(([, attribute], i) =>
      gl.bindAttribLocation(program, i, attribute),
    );
    gl.linkProgram(program);
    return program;
  });
  // Asking for the result early would wait for the compiler on this thread.
  const compiling = (program: WebGLProgram) =>
    parallel &&
    !gl.isContextLost() &&
    gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) === false;
  const ready: Program[] = [];
  // The first picture of the page may still be on its way.
  await idle(gl);
  for (const program of programs) {
    do await pause(parallel ? 16 : 0);
    while (compiling(program));
    if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
      if (!gl.isContextLost())
        console.warn("Title shader:", gl.getProgramInfoLog(program));
      return undefined;
    }
    const at: Program["at"] = {};
    const count = Number(gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS));
    for (let k = 0; k < count; k++) {
      const name = gl.getActiveUniform(program, k)?.name;
      if (name)
        at[name.replace("[0]", "")] = gl.getUniformLocation(program, name);
    }
    ready.push({ program, at });
  }
  return ready;
}

export function texture(gl: WebGL2RenderingContext) {
  const made = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, made);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  return made;
}

/** A picture to draw into. Half floats keep light that is brighter than white. */
export function target(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  stencil = false,
): Target {
  const picture = texture(gl);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA16F,
    width,
    height,
    0,
    gl.RGBA,
    gl.HALF_FLOAT,
    null,
  );
  const buffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    picture,
    0,
  );
  const mask = stencil ? gl.createRenderbuffer() : null;
  if (mask) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, mask);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.STENCIL_INDEX8, width, height);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.STENCIL_ATTACHMENT,
      gl.RENDERBUFFER,
      mask,
    );
  }
  return { texture: picture, buffer, mask, width, height };
}

type Attribute = {
  buffer: WebGLBuffer;
  /** Floats for each attribute in the buffer, in order. */
  sizes: readonly number[];
  /** Step once per instance instead of once per corner. */
  instanced?: boolean;
};
export function vertexArray(
  gl: WebGL2RenderingContext,
  buffers: readonly Attribute[],
) {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  let location = 0;
  for (const { buffer, sizes, instanced } of buffers) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = sizes.reduce((sum, size) => sum + size, 0) * 4;
    let offset = 0;
    for (const size of sizes) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(location, instanced ? 1 : 0);
      offset += size * 4;
      location++;
    }
  }
  gl.bindVertexArray(null);
  return array;
}

/** Rows of numbers for one draw call. They collect until they are sent. */
export function batch(gl: WebGL2RenderingContext, floats: number) {
  const buffer = gl.createBuffer();
  let rows = new Float32Array(floats * 512);
  let used = 0;
  return {
    buffer,
    empty: () => used === 0,
    add(...row: readonly number[]) {
      if (used + floats > rows.length) {
        const more = new Float32Array(rows.length * 2);
        more.set(rows);
        rows = more;
      }
      rows.set(row, used);
      used += floats;
    },
    /** Hands the rows over, starts again and returns how many there were. */
    send() {
      const count = used / floats;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, rows.subarray(0, used), gl.DYNAMIC_DRAW);
      used = 0;
      return count;
    },
  };
}
