import { SourceMap } from "node:module";
import { field, type TraceEvent } from "./trace.ts";

/** Finds the source map of a file that the browser ran, as JSON. */
type Maps = (path: string) => Promise<string | undefined>;

/**
 * The browser runs the code without its types, which moves the lines. Puts the
 * lines of the files in the repository into the frames of the profiler.
 */
export async function restoreLines(events: readonly TraceEvent[], mapOf: Maps) {
  const maps = new Map<string, Promise<SourceMap | undefined>>();
  const load = async (path: string) => {
    const map = await mapOf(path);
    return map ? new SourceMap(JSON.parse(map)) : undefined;
  };
  for (const { name, args } of events) {
    if (name !== "ProfileChunk") continue;
    const nodes = field(args, "data", "cpuProfile", "nodes");
    if (!Array.isArray(nodes)) continue;
    for (const node of nodes) {
      const frame = field(node, "callFrame");
      const url = field(frame, "url");
      const path =
        typeof url === "string" ? /\/src\/[^?]+/.exec(url)?.[0] : undefined;
      if (!path || typeof frame !== "object" || frame === null) continue;
      if (!maps.has(path)) maps.set(path, load(path));
      const found = (await maps.get(path))?.findEntry(
        Number(field(frame, "lineNumber")),
        Number(field(frame, "columnNumber")),
      );
      if (found && "originalLine" in found)
        Reflect.set(frame, "lineNumber", found.originalLine);
    }
  }
}
