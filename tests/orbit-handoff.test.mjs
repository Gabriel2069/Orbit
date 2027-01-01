import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  handoff,
  parseBrief,
  summary,
  readPull,
} from "../scripts/orbit-handoff.mjs";

const repo = { full_name: "Gabriel2069/Orbit" };
const current = "a".repeat(40),
  prior = "b".repeat(40),
  merged = "c".repeat(40);
const template = readFileSync(".github/pull_request_template.md", "utf8");
const body = template
  .replace(/^Ordem:$/m, "Ordem: ORB-20270101-GIT-01")
  .replace(/^Mapa:$/m, "Mapa: O29")
  .replace(/:$/gm, ": preenchido");
const pr = {
  number: 59,
  state: "open",
  merged: false,
  draft: false,
  body,
  base: { ref: "main", sha: prior, repo },
  head: { ref: "feature", sha: current, repo },
};
const run = {
  id: 7,
  event: "pull_request",
  head_sha: current,
  workflow_id: 3,
  pull_requests: [
    { number: 59, base: { ref: "main", sha: prior }, head: { sha: current } },
  ],
  name: "Verify Nexus OS",
  conclusion: "success",
};
const runs = (...list) => ({ total_count: list.length, workflow_runs: list });
test("shared form is readable and rejects empty, repeated or ambiguous fields", () => {
  assert.equal(parseBrief(template).missing.length, 10);
  assert.deepEqual(parseBrief(body).missing, []);
  assert.deepEqual(parseBrief(body + "\nMapa: O30").missing, ["Mapa"]);
  assert.equal(
    parseBrief(
      "## O28 · Orbit\nContinuidade, ordem ATR-20261231-PROF-01 no recorte.",
    ).fields.Ordem,
    "ATR-20261231-PROF-01",
  );
  assert.equal(
    parseBrief("## O28 · Orbit\n## O29 · Orbit").fields.Mapa,
    undefined,
  );
  assert.equal(
    parseBrief("<!-- Ordem: ATR-123-01 -->\n```\nMapa: O28\n```").fields.Mapa,
    undefined,
  );
});
test("CI only renders controlled values, never PR prose or a branch name", () => {
  const raw = "::warning::[text](https://invalid.example)";
  const text = summary({
    pull_request: {
      ...pr,
      head: { ...pr.head, ref: raw },
      body: body.replace("preenchido", raw),
    },
  });
  assert.ok(!text.includes(raw));
  assert.ok(
    text.includes(current) && text.includes(prior) && text.includes("O29"),
  );
  assert.throws(() =>
    summary({
      pull_request: { ...pr, base: { repo: { full_name: "other" } } },
    }),
  );
});
test("only the latest run of the right revision counts, with stale reviews flagged", () => {
  const r = handoff(
    pr,
    runs({ ...run, id: 8, conclusion: "failure" }, run, {
      ...run,
      id: 9,
      head_sha: prior,
    }),
    [{ user: { id: 1 }, state: "APPROVED", commit_id: prior }],
  );
  assert.equal(r.checks.length, 1);
  assert.equal(r.checks[0].result, "failure");
  assert.ok(r.blockers.includes("Revalidar parecer antigo"));
  assert.ok(r.next.includes("executor"));
});
test("a green check never approves merge or dismisses changes requested", () => {
  const r = handoff(pr, runs(run), []);
  assert.match(r.next, /Muse/);
  assert.ok(
    handoff(pr, runs(run), [
      { user: { id: 2 }, state: "CHANGES_REQUESTED" },
    ]).blockers.includes("Atender à revisão"),
  );
  assert.equal(
    handoff({ ...pr, draft: true }, runs(run), []).state,
    "RASCUNHO",
  );
  assert.equal(
    handoff({ ...pr, state: "closed" }, runs(run), []).state,
    "FECHADA",
  );
});
test("a merged PR reports only the main push at the merge SHA", () => {
  const r = handoff(
    { ...pr, state: "closed", merged: true, merge_commit_sha: merged },
    runs(run, {
      ...run,
      id: 8,
      event: "push",
      head_branch: "main",
      head_sha: merged,
    }),
    [],
  );
  assert.equal(r.target, merged);
  assert.equal(r.checks[0].id, 8);
  assert.equal(r.state, "INTEGRADA");
});
test("fails closed on partial retrieval, invalid PR number, or concurrent updates", () => {
  assert.throws(() => readPull("../1", () => assert.fail()));
  assert.ok(
    readPull("59", (url) => {
      if (url === "pulls/59") return pr;
      throw Error("offline");
    }).blockers.includes("Consulta incompleta"),
  );
  let seen = false;
  assert.throws(
    () =>
      readPull("59", (url) => {
        if (url === "pulls/59") {
          if (seen) return { ...pr, body: "new" };
          seen = true;
          return pr;
        }
        return url.includes("reviews") ? [] : runs(run);
      }),
    /mudou/,
  );
});
test("same SHA in another PR or on another base cannot override this PR's failure", () => {
  const failure = { ...run, conclusion: "failure" };
  const other = {
    ...run,
    id: 8,
    pull_requests: [{ number: 61, base: { ref: "develop" } }],
  };
  const outdated = {
    ...run,
    id: 9,
    pull_requests: [{ number: 59, base: { ref: "main", sha: merged } }],
  };
  const unknown = { ...run, id: 10, pull_requests: [] };
  const r = handoff(pr, runs(failure, other, outdated, unknown), []);
  assert.deepEqual(
    r.checks.map((c) => c.result),
    ["failure"],
  );
  assert.ok(r.blockers.some((b) => b.includes("vínculo")));
});
test("tilde fences, quoted fields, hidden or unfinished examples do not count", () => {
  for (const opening of ["  ~~~txt", "  ```md", "<!--"]) {
    assert.equal(
      parseBrief(opening + "\n" + body.replace(/<!--.*?-->/, "")).missing
        .length,
      10,
    );
  }
  assert.equal(
    parseBrief("~~~md\n" + body + "\n~~~\nMapa: O29").missing.length,
    9,
  );
  assert.equal(parseBrief("  > Ordem ATR-123-01").fields.Ordem, undefined);
});
