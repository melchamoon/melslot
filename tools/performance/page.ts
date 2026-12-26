// These functions run inside the page. Playwright sends their source, so they
// cannot use anything from outside their own body.
/** What a canvas asks of the graphics chip for one picture. */
export interface Drawing {
  /** Milliseconds on the clock of the page. */
  at: number;
  /** Nanoseconds that each try took: whole, without its pixels, and the reference. */
  tries: { whole: number[]; bare: number[]; reference: number[] };
  /** Multiply-adds of the reference shader. */
  load: number;
  width: number;
  height: number;
  /** Pixels of the first pass, which shrinks with the quality. */
  drawn: number;
  place: string;
}
declare global {
  interface Window {
    /** Times the next picture of every canvas in the page. */
    timeDrawings?: () => Promise<Drawing[]>;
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

/**
 * Keeps the commands of a picture and draws it again and again, right after a
 * known amount of work. A single picture tells little: the chip slows its clock
 * down under a light load, and shares its time with others. Here both meet the
 * same clock. Changing between the passes of a picture takes a fixed time that
 * depends on the driver, so it is measured without the pixels and taken off.
 */
export function replayDrawings() {
  type Run = (...args: never[]) => unknown;
  type Shot = { calls: [Run, unknown[]][]; steady: boolean; drawn: boolean };
  const [side, rounds] = [512, 512];
  const wait = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));
  const shots = new Map<WebGL2RenderingContext, Shot>();
  let done = new Set<WebGL2RenderingContext>();
  let timing: Promise<Drawing>[] = [];
  let looking = false;

  // Four vectors of four numbers in every round.
  const sources = [
    `#version 300 es
    out vec2 at;
    void main() {
      at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
      gl_Position = vec4(at * 2. - 1., 0, 1);
    }`,
    `#version 300 es
    precision highp float;
    in vec2 at;
    uniform vec4 k;
    out vec4 color;
    void main() {
      vec4 a = at.xyxy, b = a + .1, c = a + .2, d = a + .3;
      for (int i = 0; i < ${rounds}; i++) {
        a = a * k + b; b = b * k + c; c = c * k + d; d = d * k + a;
      }
      color = a + b + c + d;
    }`,
  ];
  function prepare() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const gl = canvas.getContext("webgl2", { antialias: false });
    if (!gl) throw Error("reference canvas");
    const program = gl.createProgram();
    for (const [i, source] of sources.entries()) {
      const shader = gl.createShader(
        i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER,
      )!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.uniform4f(gl.getUniformLocation(program, "k"), 0.5, 0.4, 0.3, 0.2);
    // The chip would leave out whatever the next picture hides.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    return gl;
  }
  let reference: WebGL2RenderingContext | undefined;

  /** Asks for the nanoseconds that the chip takes to draw something. */
  function timed(gl: WebGL2RenderingContext, times: number, draw: () => void) {
    const { TIME_ELAPSED_EXT: elapsed } = gl.getExtension(
      "EXT_disjoint_timer_query_webgl2",
    )!;
    const query = gl.createQuery();
    gl.beginQuery(elapsed, query);
    for (let i = 0; i < times; i++) draw();
    gl.endQuery(elapsed);
    // Reading a pixel waits for the chip. Work of another context would run at
    // the same time as this and make it look longer.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return async () => {
      while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE))
        await wait(5);
      const all = Number(gl.getQueryParameter(query, gl.QUERY_RESULT));
      gl.deleteQuery(query);
      return all / times;
    };
  }
  async function replay(
    gl: WebGL2RenderingContext,
    canvas: HTMLCanvasElement,
    calls: Shot["calls"],
  ): Promise<Drawing> {
    const at = performance.now();
    const known = (reference ??= prepare());
    const again = (pixels: boolean) => {
      for (const [run, args] of calls)
        Reflect.apply(
          run,
          gl,
          pixels || run !== viewport ? args : [0, 0, 1, 1],
        );
    };
    // Bring the clock up before anything counts.
    for (let i = 0; i < 60; i++) again(true);
    // Taking turns gives all three the same clock.
    const turns = Array.from({ length: 6 }, () => ({
      whole: timed(gl, 10, () => again(true)),
      bare: timed(gl, 10, () => again(false)),
      reference: timed(known, 2, () => known.drawArrays(known.TRIANGLES, 0, 3)),
    }));
    // Leave the canvas as the game has drawn it.
    again(true);
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    const [, , across, down] =
      calls.find(([run]) => run === viewport)?.[1].map(Number) ?? [];
    const tries: Drawing["tries"] = { whole: [], bare: [], reference: [] };
    for (const { whole, bare, reference: unit } of turns) {
      tries.whole.push(await whole());
      tries.bare.push(await bare());
      tries.reference.push(await unit());
    }
    return {
      at,
      tries,
      load: side * side * rounds * 16,
      width,
      height,
      drawn: (across || width) * (down || height),
      place:
        canvas.closest("[id]")?.id ||
        canvas.parentElement?.className ||
        "canvas",
    };
  }

  // A picture that prepares something is not like the ones after it.
  const preparing =
    /^(tex|copyTex|compressed|create|delete|compile|link|shaderSource|attach|generate|framebuffer|renderbuffer|readPixels)/;
  const asking =
    /^(get|is[A-Z]|flush|finish|fence|deleteSync|clientWait|wait|(begin|end)Q)/;
  const proto = WebGL2RenderingContext.prototype;
  const viewport: Run = Reflect.get(proto, "viewport");
  for (const name of Object.getOwnPropertyNames(proto)) {
    const { value: method } = Object.getOwnPropertyDescriptor(proto, name)!;
    if (
      name === "constructor" ||
      typeof method !== "function" ||
      asking.test(name)
    )
      continue;
    const record = (gl: WebGL2RenderingContext, args: unknown[]) => {
      let shot = shots.get(gl);
      if (!shot) {
        const taken: Shot = { calls: [], steady: true, drawn: false };
        shots.set(gl, (shot = taken));
        // The picture is complete when the task that draws it ends.
        queueMicrotask(() => {
          shots.delete(gl);
          const { canvas } = gl;
          if (!taken.steady || !taken.drawn) return;
          if (!(canvas instanceof HTMLCanvasElement) || !canvas.isConnected)
            return;
          done.add(gl);
          looking = false;
          timing.push(replay(gl, canvas, taken.calls));
          looking = true;
        });
      }
      shot.steady &&= !preparing.test(name);
      shot.drawn ||= name.startsWith("draw");
      shot.calls.push([
        method,
        args.map((arg) =>
          arg instanceof Float32Array || arg instanceof Uint8Array
            ? arg.slice()
            : arg,
        ),
      ]);
    };
    Object.defineProperty(proto, name, {
      value: new Proxy(method, {
        apply(run, gl: WebGL2RenderingContext, args: unknown[]) {
          if (looking && !done.has(gl)) record(gl, args);
          return Reflect.apply(run, gl, args);
        },
      }),
    });
  }
  window.timeDrawings = async () => {
    [done, timing, looking] = [new Set(), [], true];
    await wait(120);
    looking = false;
    return Promise.all(timing);
  };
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

/** Names the graphics chip and tells whether its time can be measured. */
export function describeGpu() {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return { renderer: "WebGL2 なし", timed: false };
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name: unknown = gl.getParameter(
    info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER,
  );
  const timed = !!gl.getExtension("EXT_disjoint_timer_query_webgl2");
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return { renderer: String(name), timed };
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
  rest,
  buttons,
  limit,
}: {
  levers: number;
  look: number;
  /** Milliseconds to watch the last picture instead of going on from it. */
  rest?: number;
  buttons?: readonly string[];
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
    const over =
      pulled === levers && (lever || (rest !== undefined && action !== "stop"));
    await wait(
      action === "stop"
        ? last === "stop"
          ? 450
          : look
        : action === "skip"
          ? 8000
          : over
            ? (rest ?? 2400)
            : 2400,
    );
    // A scene can take over or end by itself during the pause.
    if (panel.disabled || panel.dataset.action !== action) continue;
    if (over) {
      for (const selector of buttons ?? []) {
        const button = document.querySelector(selector);
        if (
          !(button instanceof HTMLButtonElement) ||
          button.disabled ||
          !button.checkVisibility()
        )
          throw Error("操作できません: " + selector);
        performance.mark("input:" + selector);
        button.click();
        await wait(2400);
      }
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
