// These functions run inside the page. Playwright sends their source, so they
// cannot use anything from outside their own body.
export interface GpuFrame {
  /** Milliseconds on the clock of the page. */
  at: number;
  ms: number;
  calls: number;
  width: number;
  height: number;
  place: string;
}
declare global {
  interface Window {
    gpuFrames?: GpuFrame[];
  }
}

/** Both passes over a scene have to draw the same game. */
export function repeatable(seed: number) {
  const generator = (start: number) => {
    let a = start;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
  };
  Math.random = generator(seed);
  const pick = generator(seed + 1);
  const random = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = (values) => {
    if (!(values instanceof Uint32Array)) return random(values);
    values.forEach((_, i) => (values[i] = Math.floor(pick() * 2 ** 32)));
    return values;
  };
}

/** Times the graphics chip from the first draw call of a task to its end. */
export function watchGpu() {
  type Pending = { query: WebGLQuery; frame: GpuFrame };
  const frames: GpuFrame[] = (window.gpuFrames = []);
  const watched = new WeakMap<
    WebGL2RenderingContext,
    { elapsed: number; pending: Pending[]; current?: GpuFrame }
  >();
  function enter(gl: WebGL2RenderingContext) {
    let own = watched.get(gl);
    if (!own) {
      const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      own = { elapsed: timer?.TIME_ELAPSED_EXT ?? 0, pending: [] };
      watched.set(gl, own);
    }
    if (!own.elapsed) return;
    if (own.current) {
      own.current.calls++;
      return;
    }
    const { elapsed, pending } = own;
    while (
      pending.length &&
      gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)
    ) {
      const { query, frame } = pending.shift()!;
      frame.ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
      frames.push(frame);
      gl.deleteQuery(query);
    }
    const query = gl.createQuery();
    const { canvas } = gl;
    const inPage = canvas instanceof HTMLCanvasElement && canvas.isConnected;
    const frame: GpuFrame = {
      at: performance.now(),
      ms: 0,
      calls: 1,
      width: gl.drawingBufferWidth,
      height: gl.drawingBufferHeight,
      place: inPage
        ? canvas.closest("[id]")?.id ||
          canvas.parentElement?.className ||
          "canvas"
        : "準備",
    };
    own.current = frame;
    gl.beginQuery(elapsed, query);
    queueMicrotask(() => {
      gl.endQuery(elapsed);
      own.current = undefined;
      pending.push({ query, frame });
    });
  }
  const proto = WebGL2RenderingContext.prototype;
  for (const name of [
    "drawArrays",
    "drawElements",
    "drawArraysInstanced",
    "drawElementsInstanced",
    "clear",
  ] as const)
    Object.defineProperty(proto, name, {
      value: new Proxy(Reflect.get(proto, name), {
        apply(draw, gl: WebGL2RenderingContext, args) {
          enter(gl);
          return Reflect.apply(draw, gl, args);
        },
      }),
    });
}

/**
 * The processor benchmark that Lighthouse and the calibration of Chrome
 * DevTools use, so that its score compares with theirs.
 */
export function benchmark(duration: number) {
  const half = duration / 2;
  const score = (turns: number, start: number) =>
    Math.round((turns / 10 / (Date.now() - start)) * 1000);
  let turns = 0;
  let start = Date.now();
  while (Date.now() - start < half) {
    let text = "";
    for (let i = 0; i < 10000; i++) text += "a";
    if (text.length === 1) throw Error("keeps the loop from being removed");
    turns++;
  }
  const strings = score(turns, start);
  const one: number[] = [];
  const two: number[] = [];
  for (let i = 0; i < 100000; i++) one[i] = two[i] = i;
  turns = 0;
  start = Date.now();
  while (turns % 10 !== 0 || Date.now() - start < half) {
    const from = turns % 2 ? two : one;
    const to = turns % 2 ? one : two;
    for (let i = 0; i < from.length; i++) to[i] = from[i];
    turns++;
  }
  return (strings + score(turns, start)) / 2;
}

/** Draws known amounts of work once per refresh, as the game does. */
export async function measureGpu() {
  const side = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const gl = canvas.getContext("webgl2", { antialias: false });
  if (!gl) return { renderer: "WebGL2 なし", curve: [] };
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(
    gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  if (!timer) return { renderer, curve: [] };
  const program = gl.createProgram();
  for (const [type, source] of [
    [
      gl.VERTEX_SHADER,
      `#version 300 es
      out vec2 at;
      void main() {
        at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
        gl_Position = vec4(at * 2. - 1., 0, 1);
      }`,
    ],
    [
      gl.FRAGMENT_SHADER,
      // Four vectors of four numbers in every round.
      `#version 300 es
      precision highp float;
      in vec2 at;
      uniform vec4 k;
      uniform int rounds;
      out vec4 color;
      void main() {
        vec4 a = at.xyxy, b = a + .1, c = a + .2, d = a + .3;
        for (int i = 0; i < rounds; i++) {
          a = a * k + b; b = b * k + c; c = c * k + d; d = d * k + a;
        }
        color = a + b + c + d;
      }`,
    ],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program) ?? "reference shader");
  gl.useProgram(program);
  gl.uniform4f(gl.getUniformLocation(program, "k"), 0.5, 0.4, 0.3, 0.2);
  const curve = [];
  for (const rounds of [2, 8, 32, 64, 128, 256, 512]) {
    gl.uniform1i(gl.getUniformLocation(program, "rounds"), rounds);
    const queries: WebGLQuery[] = [];
    for (let i = 0; i < 70; i++) {
      await new Promise(requestAnimationFrame);
      const query = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      queries.push(query);
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    const times = queries
      .slice(20)
      .map((query) => Number(gl.getQueryParameter(query, gl.QUERY_RESULT)))
      .toSorted((a, b) => a - b);
    const at = (share: number) => times[Math.floor(times.length * share)] / 1e6;
    curve.push({
      work: side * side * rounds * 16,
      ms: at(0.5),
      low: at(0.1),
      high: at(0.9),
    });
  }
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return { renderer, curve };
}

/** Milliseconds between refreshes, in the middle and at the slow end. */
export async function measureRefresh() {
  const steps: number[] = [];
  let last = 0;
  for (let i = 0; i < 120; i++) {
    const now = await new Promise<number>(requestAnimationFrame);
    if (last) steps.push(now - last);
    last = now;
  }
  steps.sort((a, b) => a - b);
  return [steps[steps.length >> 1], steps[Math.floor(steps.length * 0.95)]];
}

/** Marks the start of loading, so that it counts as the first stretch. */
export function markLoading() {
  performance.mark("input:load");
}

/** Plays at the pace of a person who watches every scene. */
export async function play({
  levers,
  look,
  limit,
}: {
  levers: number;
  look: number;
  limit: number;
}) {
  const panel = document.getElementById("lowerPanel");
  if (!(panel instanceof HTMLButtonElement))
    throw Error("下部パネルがありません");
  const wait = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));
  const end = performance.now() + limit;
  let pulled = 0;
  let last = "";
  let finished = false;
  while (!finished && performance.now() < end) {
    const action = panel.dataset.action ?? "wait";
    if (action === "wait" || panel.disabled) {
      await wait(50);
      continue;
    }
    const lever = ["start", "replay", "judge"].includes(action);
    await wait(
      action === "stop"
        ? last === "stop"
          ? 450
          : look
        : action === "skip"
          ? 8000
          : 2400,
    );
    // A scene can take over or end by itself during the pause.
    if (panel.disabled || panel.dataset.action !== action) continue;
    if (lever && pulled === levers) {
      finished = true;
      continue;
    }
    performance.mark("input:" + action);
    panel.click();
    last = action;
    if (lever) pulled++;
    await wait(60);
  }
  performance.mark("input:end");
  await wait(500);
  return { pulled, finished };
}
