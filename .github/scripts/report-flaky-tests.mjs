import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

export async function reportFlakyTests(github, repo, run, directory) {
  const groups = new Map();
  for (const file of globSync("**/flaky-*.json", { cwd: directory })) {
    for (const test of JSON.parse(
      readFileSync(join(directory, file), "utf8"),
    )) {
      const observations = groups.get(test.title) ?? [];
      observations.push(test);
      groups.set(test.title, observations);
    }
  }
  if (!groups.size) return;

  const issues = await github.paginate(github.rest.issues.listForRepo, {
    ...repo,
    state: "all",
    per_page: 100,
  });
  const occurrence = `<!-- melslot-ci: ${run.id}/${run.run_attempt} -->`;
  const runUrl = `${run.html_url}/attempts/${run.run_attempt}`;

  for (const [test, observations] of groups) {
    const digest = createHash("sha256").update(test).digest("hex");
    const marker = `<!-- melslot-flaky: ${digest} -->`;
    const title = Array.from(`[flaky] ${test}`).slice(0, 120).join("");
    const detail = observations.map(({ job, line }) =>
      line ? `- ${job} (${line} 行目)` : `- ${job}`,
    );
    // The first failure's message and where its diagnostics were uploaded.
    const failures = observations
      .filter(({ error }) => error)
      .map(({ job, error, diagnostics }) =>
        [
          "<details>",
          `<summary>${job} の初回の失敗</summary>`,
          "",
          "```text",
          error.replaceAll("```", "'''"),
          "```",
          ...(diagnostics
            ? [
                "",
                `診断: 成果物 \`failure-diagnostics-${run.run_attempt}-${job.replace(" ", "-")}\` の \`${diagnostics}/\``,
              ]
            : []),
          "</details>",
        ].join("\n"),
      );
    const evidence = [
      occurrence,
      `${test} は初回に失敗し、1回の再試行で成功しました。`,
      "",
      `[CI 実行 ${run.id}、試行 ${run.run_attempt}](${runUrl}) · ${run.head_sha}`,
      "",
      ...new Set(detail),
      ...failures.flatMap((failure) => ["", failure]),
    ].join("\n");

    const issue = issues.find(
      (item) => !item.pull_request && item.body?.includes(marker),
    );
    if (!issue) {
      await github.rest.issues.create({
        ...repo,
        title,
        body: `${marker}\n${evidence}`,
      });
      continue;
    }
    if (issue.body.includes(occurrence)) continue;

    const target = { ...repo, issue_number: issue.number };
    const comments = await github.paginate(github.rest.issues.listComments, {
      ...target,
      per_page: 100,
    });
    if (comments.some((comment) => comment.body?.includes(occurrence)))
      continue;

    if (issue.state === "closed") {
      await github.rest.issues.update({ ...target, state: "open" });
    }
    await github.rest.issues.createComment({ ...target, body: evidence });
  }
}
