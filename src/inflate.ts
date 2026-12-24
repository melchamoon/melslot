const here = (packed: ArrayBuffer) =>
  new Response(
    new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate")),
  ).arrayBuffer();

/** Runs on its own in the worker, so it cannot use anything from outside. */
const program = `onmessage = async ({ data }) => {
  try {
    const stream = new Blob([data])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"));
    const file = await new Response(stream).arrayBuffer();
    postMessage(file, [file]);
  } catch {
    postMessage(undefined);
  }
};`;

let worker: Worker | undefined;
/** One package at a time, so that every answer belongs to the last question. */
let queue: Promise<unknown> = Promise.resolve();

function ask(packed: ArrayBuffer) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    if (!worker) {
      const url = URL.createObjectURL(
        new Blob([program], { type: "text/javascript" }),
      );
      worker = new Worker(url);
    }
    worker.onmessage = ({ data }: MessageEvent<ArrayBuffer | undefined>) =>
      data ? resolve(data) : reject(Error("package"));
    worker.onerror = (event) => {
      event.preventDefault();
      worker = undefined;
      reject(Error("worker"));
    };
    worker.postMessage(packed);
  });
}

/**
 * Unpacks music away from the page. A package holds several megabytes, and the
 * first one arrives right after the lever that starts the reels. The worker
 * stays, since ending one can stall the page as well.
 */
export function inflate(packed: ArrayBuffer): Promise<ArrayBuffer> {
  if (typeof document === "undefined" || typeof Worker === "undefined")
    return here(packed);
  const job = queue.then(() => ask(packed)).catch(() => here(packed));
  queue = job.catch(() => undefined);
  return job;
}
