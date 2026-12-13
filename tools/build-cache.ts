import { install } from "./worker.ts";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
const files = readdirSync("dist", { recursive: true, encoding: "utf8" })
  .filter((f) => f !== "sw.js" && statSync("dist/" + f).isFile())
  .sort();
const worker = install.toString();
const hash = createHash("sha256").update(worker);
for (const path of files)
  hash.update(path).update(readFileSync("dist/" + path));
const revision = hash.digest("hex").slice(0, 16);
writeFileSync(
  "dist/sw.js",
  `(${worker})(self,${JSON.stringify(files)},${JSON.stringify(revision)});\n`,
);
