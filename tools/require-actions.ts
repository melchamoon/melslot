import { githubActions, fullTestError } from "./test-policy.ts";

if (!githubActions) {
  console.error(fullTestError);
  process.exitCode = 1;
}
