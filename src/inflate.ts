/**
 * Unpacks bytes, or a package that is part of the program as base64. `from` is
 * where the package begins. The worker gets this function as text, so it cannot
 * use anything from outside.
 */
async function unpack(packed: ArrayBuffer | string, from = 0) {
  let bytes: Uint8Array<ArrayBuffer>;
  if (typeof packed === "string") {
    const raw = atob(packed);
    bytes = new Uint8Array(raw.length - from);
    for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(from + i);
  } else bytes = new Uint8Array(packed, from);
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  return new Response(stream).arrayBuffer();
}
type Question = Parameters<typeof unpack>;

const program = () => `const unpack = ${unpack.toString()};
onmessage = async ({ data }) => {
  try {
    const file = await unpack(...data);
    postMessage(file, [file]);
  } catch {
    postMessage(undefined);
  }
};`;

let worker: Worker | undefined;
/** One package at a time, so that every answer belongs to the last question. */
let queue: Promise<unknown> | undefined;

function ask(...question: Question) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    if (!worker) {
      const url = URL.createObjectURL(
        new Blob([program()], { type: "text/javascript" }),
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
    worker.postMessage(question);
  });
}

/**
 * Unpacks sounds away from the page. A package holds several megabytes, and the
 * first song arrives right after the lever that starts the reels. The worker
 * stays, since ending one can stall the page as well.
 */
export function inflate(...question: Question): Promise<ArrayBuffer> {
  if (typeof document === "undefined" || typeof Worker === "undefined")
    return unpack(...question);
  // The first package goes out at once, while the page is still being set up.
  const answer = queue ? queue.then(() => ask(...question)) : ask(...question);
  const job = answer.catch(() => unpack(...question));
  const turn = job
    .catch(() => undefined)
    .then(() => {
      if (queue === turn) queue = undefined;
    });
  queue = turn;
  return job;
}

/** Settles once nothing waits to be unpacked. */
export const unpacked = () => queue ?? Promise.resolve();
