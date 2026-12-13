import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
const files = readdirSync("dist", { recursive: true })
  .filter((f) => f !== "sw.js" && statSync("dist/" + f).isFile())
  .sort();
const worker = readFileSync("tools/worker.js", "utf8");
const hash = createHash("sha256").update(worker);
for (const path of files)
  hash.update(path).update(readFileSync("dist/" + path));
writeFileSync(
  "dist/sw.js",
  'const prefix="melslot-"+self.registration.scope+"-";\n' +
    'const cacheName=prefix+"' +
    hash.digest("hex").slice(0, 16) +
    '";\n' +
    "const files=" +
    JSON.stringify(files) +
    ";\n" +
    worker,
);
