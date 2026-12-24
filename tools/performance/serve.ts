import { createServer } from "vite";

/** Serves the game to the measured browser alone. */
export async function serve() {
  const server = await createServer({
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0 },
  });
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === "string") throw Error("No server port");
  return { server, url: `http://127.0.0.1:${address.port}/` };
}
