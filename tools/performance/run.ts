import {
  appendFileSync,
  globSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";
import { createServer } from "vite";
import { analyze, layersByPress, type LayerPress } from "./analyze.ts";
import {
  type Machine,
  measureMachine,
  openBrowser,
  recordLayers,
  recordTiming,
  type Recording,
} from "./capture.ts";
import { markdown, type Report } from "./report.ts";
import { scenes, type Scene } from "./scenes.ts";
import { restoreLines } from "./source-lines.ts";

// Plays scenes at the pace of the phone and reports where frames are lost.
// See docs/performance.md.
const { values } = parseArgs({
  options: {
    scenes: { type: "string", default: "" },
    shard: { type: "string", default: "1/1" },
    out: { type: "string", default: "test-results/performance" },
    layers: { type: "boolean", default: true },
    recordings: { type: "boolean", default: false },
    reanalyze: { type: "string" },
    merge: { type: "string" },
    list: { type: "boolean", default: false },
  },
  allowNegative: true,
});

/** All that the analysis needs, so that it can be run again elsewhere. */
interface Kept {
  id: string;
  machine: Machine;
  timing: Recording;
  painted?: LayerPress[];
}
function reanalyzed(path: string): Report {
  const { id, machine, timing, painted }: Kept = JSON.parse(
    gunzipSync(readFileSync(path)).toString(),
  );
  const scene = scenes.find((one) => one.id === id);
  if (!scene) throw Error(`ない場面です: ${id}`);
  const result = analyze(scene, machine, timing, painted);
  return { machine, scenes: [result], failures: [] };
}

function publish(reports: readonly Report[]) {
  const text = markdown(reports);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, text);
  return text;
}

function chosen(): Scene[] {
  const names = values.scenes.split(/[\s,]+/).filter(Boolean);
  const unknown = names.filter((id) => !scenes.some((one) => one.id === id));
  if (unknown.length) throw Error(`ない場面です: ${unknown.join(", ")}`);
  const [index, total] = values.shard.split("/").map(Number);
  return scenes
    .filter(({ id }) => !names.length || names.includes(id))
    .filter((_, i) => i % total === index - 1);
}

async function measure(out: string): Promise<Report> {
  mkdirSync(out, { recursive: true });
  const server = await createServer({
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0 },
  });
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === "string") throw Error("No server port");
  const url = `http://127.0.0.1:${address.port}/`;
  const browser = await openBrowser();
  try {
    const machine = await measureMachine(browser);
    console.log(JSON.stringify(machine));
    const report: Report = { machine, scenes: [], failures: [] };
    for (const scene of chosen()) {
      const started = Date.now();
      try {
        const { rate } = machine.cpu;
        const timing = await recordTiming(browser, scene, { url, rate });
        await restoreLines(timing.events, async (path) => {
          const map = (await server.transformRequest(path))?.map;
          return map && "version" in map ? JSON.stringify(map) : undefined;
        });
        const layers = values.layers
          ? await recordLayers(browser, scene, { url, pictures: out })
          : undefined;
        const painted = layers && layersByPress(layers);
        const kept: Kept = { id: scene.id, machine, timing, painted };
        report.scenes.push(analyze(scene, machine, timing, painted));
        if (values.recordings)
          writeFileSync(
            join(out, `${scene.id}.recording.json.gz`),
            gzipSync(JSON.stringify(kept)),
          );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        report.failures.push({ id: scene.id, message });
        console.error(`${scene.id}: ${message}`);
      }
      const seconds = Math.round((Date.now() - started) / 1000);
      console.log(`${scene.id}: ${seconds}s`);
    }
    return report;
  } finally {
    await browser.close();
    await server.close();
  }
}

const inside = (dir: string, pattern: string) =>
  globSync(pattern, { cwd: dir }).map((path) => join(dir, path));
if (values.list) {
  for (const { id, label } of scenes) console.log(`${id}\t${label}`);
} else if (values.reanalyze) {
  const paths = inside(values.reanalyze, "**/*.recording.json.gz");
  console.log(markdown(paths.map(reanalyzed)));
} else if (values.merge) {
  const paths = inside(values.merge, "**/result-*.json");
  if (!paths.length) throw Error("計測結果がありません");
  const reports = paths.map((path): Report =>
    JSON.parse(readFileSync(path, "utf8")),
  );
  const text = publish(reports);
  writeFileSync(join(values.merge, "report.md"), text);
  console.log(text);
} else {
  const out = resolve(values.out);
  const report = await measure(out);
  const name = values.shard.replace("/", "-of-");
  writeFileSync(join(out, `result-${name}.json`), JSON.stringify(report));
  console.log(markdown([report]));
  if (report.failures.length) process.exitCode = 1;
}
