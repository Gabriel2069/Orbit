import { execFileSync } from "node:child_process";
import { readFileSync, appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const repo = "Gabriel2069/Orbit";
const labels = [
  "Ordem",
  "Mapa",
  "Executor",
  "Objetivo",
  "Escopo",
  "Dependências",
  "Aceite",
  "Evidência",
  "Limites",
  "Próximo passo",
];
const sha = /^[a-f0-9]{40}$/;
const clean = (text) =>
  String(text ?? "")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .trim()
    .slice(0, 600);

export function parseBrief(body) {
  const fields = {};
  const missing = [];
  // Do not accept examples from the template or quoted, fenced instructions.
  const lines = [];
  let fence = "";
  for (const line of (body ?? "")
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .split(/\r?\n/)) {
    const marker = line.match(/^\s*(`{3,}|~{3,})/u)?.[1];
    if (fence) {
      if (
        marker &&
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        line.trim() === marker
      )
        fence = "";
      continue;
    }
    if (marker) fence = marker;
    else if (!/^\s*>|^ {4}|^\t/.test(line)) lines.push(line);
  }
  for (const label of labels) {
    const values = lines
      .filter((line) => line.startsWith(label + ":"))
      .map((line) => clean(line.slice(label.length + 1)));
    if (!values.length && label === "Ordem") {
      for (const line of lines.filter((line) => !line.startsWith(">"))) {
        for (const match of line.matchAll(
          /\b[Oo]rdem +`?([A-Z][A-Z0-9]{1,15}(?:-[A-Z0-9]{1,24}){2,6})`?(?=[., ]|$)/g,
        ))
          if (!values.includes(match[1])) values.push(match[1]);
      }
    }
    if (!values.length && label === "Mapa") {
      for (const line of lines) {
        const id = line.match(/^## ([A-Z]\d{2}) · /)?.[1];
        if (id && !values.includes(id)) values.push(id);
      }
    }
    const value = values[0];
    if (
      values.length !== 1 ||
      !value ||
      /^(?:-|TODO|TBD|\.\.\.)$/i.test(value) ||
      (label === "Ordem" &&
        !/^[A-Z][A-Z0-9]{1,15}(?:-[A-Z0-9]{1,24}){2,6}$/.test(value)) ||
      (label === "Mapa" && !/^[A-Z]\d{2}$/.test(value))
    )
      missing.push(label);
    else fields[label] = value;
  }
  return { fields, missing };
}

function identity(pr) {
  if (
    pr?.base?.repo?.full_name !== repo ||
    !Number.isSafeInteger(pr.number) ||
    pr.number < 1 ||
    !sha.test(pr.head?.sha) ||
    !sha.test(pr.base?.sha)
  )
    throw Error("PR ou revisão inválida.");
  return {
    number: pr.number,
    url: `https://github.com/${repo}/pull/${pr.number}`,
    base: pr.base.sha,
    head: pr.head.sha,
  };
}

export function handoff(pr, runs, reviews) {
  const info = identity(pr);
  const { fields, missing } = parseBrief(pr.body);
  const merged = pr.merged === true;
  const target = merged ? pr.merge_commit_sha : info.head;
  if (!sha.test(target)) throw Error("Commit de integração não confirmado.");
  const latest = new Map();
  let unlinked = false;
  for (const run of runs?.workflow_runs ?? []) {
    if (
      run.head_sha !== target ||
      run.event !== (merged ? "push" : "pull_request")
    )
      continue;
    if (merged && run.head_branch !== "main") continue;
    if (!merged) {
      const linked = run.pull_requests?.find(
        (link) => link.number === info.number,
      );
      if (!linked) {
        if (!run.pull_requests?.length) unlinked = true;
        continue;
      }
      if (
        (linked.base?.ref && linked.base.ref !== pr.base.ref) ||
        (linked.base?.sha && linked.base.sha !== info.base) ||
        (linked.head?.sha && linked.head.sha !== info.head)
      ) {
        unlinked = true;
        continue;
      }
    }
    const old = latest.get(run.workflow_id);
    if (!old || run.id > old.id) latest.set(run.workflow_id, run);
  }
  const checks = [...latest.values()].map((run) => ({
    name: clean(run.name),
    result: clean(run.conclusion || run.status),
    id: run.id,
  }));
  const verdicts = new Map();
  for (const review of reviews ?? []) {
    const who = review.user?.id;
    if (
      who &&
      ["CHANGES_REQUESTED", "APPROVED", "DISMISSED"].includes(review.state)
    )
      verdicts.set(who, review);
  }
  const requested = [...verdicts.values()].some(
    (r) => r.state === "CHANGES_REQUESTED",
  );
  const oldReview = [...verdicts.values()].some(
    (r) => r.state === "APPROVED" && r.commit_id !== info.head,
  );
  const incomplete =
    !runs ||
    runs.total_count > runs.workflow_runs.length ||
    !reviews ||
    reviews.length >= 100;
  const blockers = [];
  if (pr.base.ref !== "main" || pr.head.repo?.full_name !== repo)
    blockers.push("Conferir origem e destino");
  if (missing.length)
    blockers.push(
      merged || pr.state === "closed"
        ? "Registro histórico parcial"
        : "Completar ficha",
    );
  if (pr.mergeable === false || pr.mergeable_state === "dirty")
    blockers.push("Resolver conflitos");
  if (pr.mergeable_state === "behind") blockers.push("Atualizar base");
  if (requested) blockers.push("Atender à revisão");
  if (oldReview) blockers.push("Revalidar parecer antigo");
  if (unlinked)
    blockers.push("Verificação sem vínculo confirmado com a PR e a base");
  if (incomplete) blockers.push("Consulta incompleta");
  if (!checks.some((c) => c.name === "Verify Nexus OS"))
    blockers.push("Verificação geral ausente");
  if (checks.some((c) => c.result !== "success"))
    blockers.push("Conferir verificações pendentes ou com falha");
  const state = merged
    ? "INTEGRADA"
    : pr.state === "closed"
      ? "FECHADA"
      : pr.draft
        ? "RASCUNHO"
        : "REVISAO";
  const next = merged
    ? "Conferir a main e o registro da Mesa"
    : state === "FECHADA"
      ? "Encerrar sem integrar"
      : pr.draft
        ? "Concluir rascunho"
        : blockers.length
          ? "Revisar pendências com o executor"
          : "Solicitar Crivo do Muse e decisão do titular";
  return {
    ...info,
    branch: clean(pr.head.ref),
    state,
    target,
    fields,
    missing,
    checks,
    blockers,
    next,
  };
}

export function summary(event) {
  const pr = event.pull_request;
  const { url, head, base, number } = identity(pr);
  const { fields, missing } = parseBrief(pr.body);
  // User-authored prose stays out of GitHub Markdown and workflow commands.
  return [
    "## Orbit · Passagem de trabalho",
    `[PR #${number}](${url}) · ${fields.Ordem ?? "Ordem pendente"} · ${fields.Mapa ?? "Mapa pendente"}`,
    `Base \`${base}\` · Revisão \`${head}\``,
    missing.length
      ? "Completar ou corrigir · " + missing.join(", ")
      : "Campos preenchidos. Conferir a ordem na Mesa e as provas desta revisão.",
    `Para retomar no terminal com o código da main, rode \`npm run passagem -- ${number}\`.`,
    "Consulte os checks da PR. O resumo não aprova a integração.",
    "",
  ].join("\n\n");
}

// The repository is public. No inherited bearer token, shell or URL from the PR.
function request(endpoint) {
  const data = execFileSync(
    "curl",
    [
      "-q",
      "--silent",
      "--show-error",
      "--fail",
      "--max-time",
      "18",
      "https://api.github.com/repos/" + repo + "/" + endpoint,
    ],
    {
      encoding: "utf8",
      maxBuffer: 6 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  return JSON.parse(data);
}

export function readPull(number, get = request) {
  if (!/^[1-9]\d{0,8}$/.test(String(number)))
    throw Error("Use npm run passagem -- NUMERO [--json].");
  const path = "pulls/" + number;
  const pr = get(path);
  const id = identity(pr);
  if (id.number !== Number(number)) throw Error("Número divergente.");
  const target = pr.merged ? pr.merge_commit_sha : id.head;
  if (!sha.test(target)) throw Error("SHA indisponível.");
  const optional = (endpoint) => {
    try {
      return get(endpoint);
    } catch {
      return null;
    }
  };
  const runs = optional("actions/runs?head_sha=" + target + "&per_page=100");
  const reviews = optional(path + "/reviews?per_page=100");
  const final = get(path);
  if (
    final.number !== id.number ||
    final.head.sha !== id.head ||
    final.head.ref !== pr.head.ref ||
    final.base.ref !== pr.base.ref ||
    final.base.sha !== id.base ||
    final.state !== pr.state ||
    final.merged !== pr.merged ||
    (final.merge_commit_sha !== pr.merge_commit_sha && pr.merged) ||
    final.body !== pr.body ||
    final.draft !== pr.draft
  )
    throw Error("A PR mudou durante a consulta. Consulte de novo.");
  return handoff(final, runs, reviews);
}

function main([arg, format]) {
  if (arg === "--ci") {
    if (
      process.env.GITHUB_EVENT_NAME !== "pull_request" ||
      process.env.GITHUB_REPOSITORY !== repo
    )
      return;
    const event = JSON.parse(
      readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"),
    );
    if (!event.pull_request?.head?.sha) return;
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary(event));
    return;
  }
  const result = readPull(arg);
  const git = (...args) =>
    execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  try {
    const local = git("rev-parse", "HEAD");
    const dirty = Boolean(
      git("status", "--porcelain", "--untracked-files=normal"),
    );
    result.local = { head: local, dirty };
    if (local !== result.target)
      result.blockers.push("HEAD local difere da revisão consultada");
    if (dirty) result.blockers.push("Há alterações locais a preservar");
  } catch {
    result.blockers.push("Estado local do Git indisponível");
  }

  if (format === "--json") return console.log(JSON.stringify(result, null, 2));
  console.log(
    result.url,
    result.state,
    "\nBranch",
    result.branch,
    "\nBase",
    result.base,
    "\nRevisão",
    result.head,
  );
  if (result.state === "INTEGRADA") console.log("Merge", result.target);
  console.log("\nFicha declarada na PR · conteúdo a conferir");
  for (const label of labels)
    console.log(label, "·", result.fields[label] ?? "pendente");
  console.log("\nGitHub Actions ·", result.target.slice(0, 7));
  for (const c of result.checks) console.log(c.name, "·", c.result);
  for (const warning of result.blockers) console.log("·", warning);
  console.log("\nRetomada ·", result.next);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(
      e.code === "ENOENT"
        ? "Instale curl para consultar o GitHub."
        : e.status
          ? "Falha na consulta pública ao GitHub. Confira a conexão e a cota."
          : e.message,
    );
    process.exitCode = 1;
  }
}
