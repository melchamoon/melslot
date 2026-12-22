import { resolve } from "node:path";
import { githubActions, localSpecs } from "./test-policy.ts";

export function testSelection() {
  if (githubActions) return {};
  const files: unknown = JSON.parse(process.env.MELSLOT_E2E_SPECS || "null");
  if (!Array.isArray(files) || !localSpecs(process.cwd(), files)) {
    throw new Error(
      "ブラウザ試験は npm run e2e -- e2e/<対象>.spec.ts から起動してください。",
    );
  }
  return {
    testMatch: files.map(
      (file: string) =>
        new RegExp(
          "^" + resolve(file).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$",
        ),
    ),
  };
}
