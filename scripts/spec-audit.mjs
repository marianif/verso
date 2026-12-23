#!/usr/bin/env node
// Lean Spec Kit audit: mechanical checks for the docs/specs workflow.
// Zero dependencies, Node 18+. Usage:
//   node scripts/spec-audit.mjs [repo-root] [--strict]
// Exits 1 on errors; --strict also fails on warnings.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log("Usage: node scripts/spec-audit.mjs [repo-root] [--strict]\n\nChecks the Lean Spec Kit docs/specs workflow: index vs files, one active spec,\npending rows, Covers and coverage map, frozen verified/dropped specs (git),\nReading the docs table and local Markdown links. --strict fails on warnings too.");
  process.exit(0);
}
const strict = args.includes("--strict");
const rootArg = args.find((arg) => !arg.startsWith("-"));
const root = resolve(rootArg || ".");
const errors = [];
const warnings = [];

const fail = (file, message) => errors.push({ file, message });
const warn = (file, message) => warnings.push({ file, message });
const rel = (abs) => relative(root, abs).split(sep).join("/");
const read = (abs) => readFileSync(abs, "utf8");
const relPath = (file) => rel(join(root, file));

if (!existsSync(join(root, "PRODUCT.md")) && !existsSync(join(root, "docs"))) {
  console.error(`error: ${root} does not look like a Lean Spec Kit repo (no PRODUCT.md or docs/ at the root)`);
  process.exit(2);
}

// --- Markdown helpers -------------------------------------------------------

function parseTables(content) {
  const lines = content.split(/\r?\n/);
  const tables = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim().startsWith("|")) continue;
    const next = lines[i + 1] || "";
    if (!/^\s*\|?\s*:?-{2,}/.test(next) || !next.includes("|")) continue;
    const headers = splitRow(lines[i]);
    const rows = [];
    let j = i + 2;
    for (; j < lines.length && lines[j].trim().startsWith("|"); j++) {
      rows.push(splitRow(lines[j]));
    }
    tables.push({ headers, rows });
    i = j - 1;
  }
  return tables;
}

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((cell) => cell.trim());
}

function stripFences(content) {
  let fenced = false;
  return content
    .split(/\r?\n/)
    .filter((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        fenced = !fenced;
        return false;
      }
      return !fenced;
    })
    .join("\n");
}

function existsRef(token, baseDir = root) {
  const clean = token.replace(/^\.\//, "").replace(/\/$/, "");
  const candidates = [
    join(root, clean),
    join(root, "docs", clean),
    join(root, "specs", clean),
    join(baseDir, clean),
  ];
  return candidates.some((candidate) => existsSync(candidate));
}

function backtickedTokens(text) {
  return [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim());
}

function stripParentheticals(text) {
  return text.replace(/\([^()]*\)/g, " ");
}

function docRefs(text) {
  return backtickedTokens(stripParentheticals(text)).filter((token) =>
    /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\/?$/.test(token) &&
    (token.endsWith(".md") || token.endsWith("/"))
  );
}

// --- Specs index and coverage map ------------------------------------------

const specsDir = join(root, "specs");
const specsReadme = join(specsDir, "README.md");
if (!existsSync(specsReadme)) {
  fail("specs/README.md", "missing specs/README.md");
}

const indexRows = new Map();
const pendingNames = new Set();
const coveredIds = new Set();
let coverageTableFound = false;

if (existsSync(specsReadme)) {
  const content = read(specsReadme);
  const tables = parseTables(content);

  const indexTable = tables.find((t) => {
    const lower = t.headers.map((h) => h.toLowerCase());
    return lower.includes("spec") && lower.includes("status");
  });
  if (!indexTable) {
    fail("specs/README.md", "missing index table (Spec | Status | Milestone | Covers)");
  } else {
    const col = (name) =>
      indexTable.headers.findIndex((h) => h.toLowerCase().includes(name));
    const specCol = col("spec");
    const statusCol = col("status");
    indexTable.rows.forEach((row, idx) => {
      const cell = row[specCol] || "";
      const id = (cell.match(/\b(\d{4})\b/) || [])[1];
      const status = (row[statusCol] || "").trim().toLowerCase();
      const link = cell.match(/\[[^\]]*\]\(([^)]+)\)/);
      const valid = ["pending", "draft", "approved", "doing", "verified", "dropped"];
      if (!id) {
        if (status === "pending" && !link) {
          const name = cell.replace(/^`|`$/g, "").trim();
          if (name) pendingNames.add(name);
          return;
        }
        warn("specs/README.md", `index row ${idx + 1} has no 4-digit spec id: "${cell}"`);
        return;
      }
      if (indexRows.has(id)) {
        fail("specs/README.md", `duplicate spec id ${id} in the index`);
        return;
      }
      if (!valid.includes(status)) {
        fail("specs/README.md", `spec ${id} has invalid status "${status}" in the index`);
      }
      indexRows.set(id, {
        id,
        status,
        file: link ? link[1].trim() : null,
        name: cell.replace(/\[([^\]]*)\]\([^)]+\)/, "$1").trim(),
      });
    });
  }

  const coverageTable = tables.find((t) => {
    const lower = t.headers.map((h) => h.toLowerCase());
    return lower.some((h) => h.includes("truth")) && lower.some((h) => h.includes("covered"));
  });
  if (!coverageTable) {
    warn("specs/README.md", "missing coverage map table (Truth | Covered by)");
  } else {
    coverageTableFound = true;
    const truthCol = coverageTable.headers.findIndex((h) =>
      h.toLowerCase().includes("truth")
    );
    const coveredCol = coverageTable.headers.findIndex((h) =>
      h.toLowerCase().includes("covered")
    );
    coverageTable.rows.forEach((row) => {
      const truth = row[truthCol] || "";
      const covered = row[coveredCol] || "";
      for (const token of docRefs(truth)) {
        if (!existsRef(token)) {
          fail("specs/README.md", `coverage map references missing doc "${token}"`);
        }
      }
      const ids = [...covered.matchAll(/\b(\d{4})\b/g)].map((m) => m[1]);
      const named = [...pendingNames].some((name) =>
        new RegExp(`(^|[^A-Za-z0-9_-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9_-]|$)`).test(covered)
      );
      if (!ids.length && !named) {
        warn("specs/README.md", `coverage row "${truth.slice(0, 60)}" has no spec reference`);
      }
      for (const id of ids) coveredIds.add(id);
    });
  }

  for (const id of coveredIds) {
    if (!indexRows.has(id) && !existsSync(join(specsDir, id))) {
      fail("specs/README.md", `coverage map references spec ${id} that is not in the index`);
    }
  }
}

// --- Spec files -------------------------------------------------------------

const specFiles = existsSync(specsDir)
  ? readdirSync(specsDir).filter(
      (name) =>
        name.endsWith(".md") &&
        !/^(README|TEMPLATE)\.md$/i.test(name) &&
        statSync(join(specsDir, name)).isFile()
    )
  : [];
const specById = new Map();
const activeSpecs = [];

for (const name of specFiles) {
  const abs = join(specsDir, name);
  const content = read(abs);
  const label = rel(abs);
  const id = (name.match(/^(\d{4})/) || [])[1];
  if (!id) {
    warn(label, "spec filename does not start with a 4-digit number (NNNN-slug.md)");
    continue;
  }
  if (!/^\d{4}-[a-z0-9][a-z0-9-]*\.md$/.test(name)) {
    warn(label, "spec filename should be kebab-case NNNN-slug.md");
  }
  const head = content.split(/\r?\n/).slice(0, 20).join("\n");
  const field = (pattern) => {
    const match = head.match(pattern);
    return match ? match[1].trim() : "";
  };
  const status = field(/^Status:\s*(.+)$/im).toLowerCase();
  const covers = field(/^Covers:\s*(.+)$/im);
  const nextStep = field(/^Next step:\s*(.+)$/im);
  const validStatuses = ["draft", "approved", "doing", "verified", "dropped"];
  if (!status) {
    fail(label, "missing Status header");
  } else if (!validStatuses.includes(status)) {
    fail(label, `invalid Status "${status}"`);
  }
  if (!covers) {
    fail(label, "missing Covers header");
  } else if (!/^none\b/i.test(covers.trim())) {
    const refs = docRefs(covers);
    if (!refs.length) {
      fail(label, "Covers must cite at least one doc (in backticks) or say None");
    }
    for (const token of refs) {
      if (!existsRef(token)) {
        fail(label, `Covers references missing doc "${token}"`);
      }
    }
  }
  if (!nextStep) {
    if (status === "approved" || status === "doing") {
      fail(label, "active spec is missing Next step");
    } else {
      warn(label, "missing Next step header");
    }
  }
  for (const section of [
    "Goal",
    "Scope",
    "Out of scope",
    "Contract delta",
    "Approach",
    "Tasks",
    "Verification",
    "Findings",
  ]) {
    if (!new RegExp(`^##\\s+${section}\\s*$`, "im").test(content)) {
      warn(label, `missing section "## ${section}"`);
    }
  }
  if ((status === "verified" || status === "dropped") && /^\s*- \[ \]/m.test(content)) {
    warn(label, "verified/dropped spec still has unchecked tasks");
  }
  if (status === "approved" || status === "doing") activeSpecs.push(label);

  specById.set(id, { id, name, abs, label, status, content });

  const row = indexRows.get(id);
  if (!row) {
    fail(label, "spec file is not listed in specs/README.md index");
  } else {
    if (row.status === "pending") {
      fail(label, "spec file exists but the index row is still pending");
    } else if (row.status !== status) {
      fail(
        "specs/README.md",
        `index status "${row.status}" for ${id} does not match spec Status "${status}"`
      );
    }
    if (row.file && row.file !== name) {
      fail("specs/README.md", `index link for ${id} points to "${row.file}" but the file is "${name}"`);
    }
  }
}

if (activeSpecs.length > 1) {
  fail("specs/README.md", `more than one active spec (approved/doing): ${activeSpecs.join(", ")}`);
}

for (const row of indexRows.values()) {
  if (row.status === "pending") {
    if (specById.has(row.id)) {
      fail("specs/README.md", `pending row ${row.id} already has a spec file`);
    }
    continue;
  }
  if (!specById.has(row.id)) {
    if (row.status === "dropped") {
      warn("specs/README.md", `dropped row ${row.id} has no spec file`);
    } else {
      fail("specs/README.md", `row ${row.id} (${row.status}) has no spec file`);
    }
  }
  if (coverageTableFound && !coveredIds.has(row.id)) {
    warn("specs/README.md", `spec ${row.id} (${row.status}) is not referenced in the coverage map`);
  }
}

// --- Frozen verified/dropped specs (git) -----------------------------------

function git(argsList, cwd) {
  return execFileSync("git", argsList, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

let gitRoot = null;
try {
  gitRoot = git(["rev-parse", "--show-toplevel"], root).trim();
} catch {
  warn(".", "not a git repository: skipping the frozen-spec history check");
}

if (gitRoot) {
  const frozen = ["verified", "dropped"];
  for (const spec of specById.values()) {
    if (!frozen.includes(spec.status)) continue;
    const gitRel = relative(gitRoot, spec.abs).split(sep).join("/");
    try {
      const dirty = git(["status", "--porcelain", "--", gitRel], gitRoot).trim();
      if (dirty) {
        fail(spec.label, "verified/dropped spec has uncommitted edits (frozen history)");
      }
    } catch {
      // ignore status errors
    }
    let commits = [];
    try {
      commits = git(["log", "--format=%H", "--", gitRel], gitRoot).split("\n").filter(Boolean);
    } catch {
      continue;
    }
    if (commits.length < 2) continue;
    const statusAt = (hash) => {
      try {
        const blob = git(["show", `${hash}:${gitRel}`], gitRoot);
        const match = blob.match(/^Status:\s*(.+)$/im);
        return match ? match[1].trim().toLowerCase() : "";
      } catch {
        return "";
      }
    };
    let firstNonFrozen = -1;
    for (let i = 0; i < commits.length; i++) {
      if (!frozen.includes(statusAt(commits[i]))) {
        firstNonFrozen = i;
        break;
      }
    }
    const transitionIndex = firstNonFrozen === -1 ? commits.length - 1 : firstNonFrozen - 1;
    for (let i = 0; i < transitionIndex; i++) {
      fail(
        spec.label,
        `verified/dropped spec was edited after freezing in commit ${commits[i].slice(0, 7)}`
      );
    }
  }
}

// --- Reading the docs table ------------------------------------------------

let readingTableFound = false;
for (const agentName of ["AGENTS.md", "CLAUDE.md", "GEMINI.md"]) {
  const agentPath = join(root, agentName);
  if (!existsSync(agentPath)) continue;
  const tables = parseTables(read(agentPath));
  for (const table of tables) {
    const lower = table.headers.map((h) => h.toLowerCase());
    const fileCol = lower.findIndex((h) => h === "file" || h === "files");
    const topicCol = lower.findIndex((h) => h === "topic");
    if (fileCol === -1 || topicCol === -1) continue;
    readingTableFound = true;
    for (const row of table.rows) {
      const cell = row[fileCol] || "";
      const tokens = [
        ...backtickedTokens(cell),
        ...cell
          .split(/[\s,;()]+/)
          .filter((t) => /^(?:docs|specs)\/[A-Za-z0-9_./-]+$/.test(t) || /^(PRODUCT|README|AGENTS|CLAUDE|GEMINI)\.md$/.test(t)),
      ];
      for (const token of tokens) {
        const clean = token.replace(/[.,;:]+$/, "");
        if (!clean.endsWith(".md") && !clean.endsWith("/")) continue;
        if (!existsRef(clean)) {
          fail(agentName, `Reading the docs table references missing file "${clean}"`);
        }
      }
    }
  }
}
if (!readingTableFound) {
  warn(".", "no 'Reading the docs' table (Topic | File) found in AGENTS.md, CLAUDE.md or GEMINI.md");
}

// --- Local markdown links ---------------------------------------------------

function markdownFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...markdownFiles(abs));
    else if (entry.isFile() && entry.name.endsWith(".md")) out.push(abs);
  }
  return out;
}

const linkTargets = [
  ...(existsSync(join(root, "PRODUCT.md")) ? [join(root, "PRODUCT.md")] : []),
  ...markdownFiles(join(root, "docs")),
  ...(existsSync(specsReadme) ? [specsReadme] : []),
  ...specFiles.map((name) => join(specsDir, name)),
];

for (const abs of linkTargets) {
  const content = stripFences(read(abs));
  const label = rel(abs);
  for (const match of content.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
    let target = match[1].trim();
    if (/^(https?:|mailto:|tel:|#)/.test(target)) continue;
    if (target.startsWith("<") || target.includes("<")) continue;
    target = target.split("#")[0];
    if (!target) continue;
    try {
      target = decodeURIComponent(target);
    } catch {
      // keep raw target
    }
    const resolved = target.startsWith("/")
      ? join(root, target.slice(1))
      : resolve(dirname(abs), target);
    if (!existsSync(resolved)) {
      fail(label, `broken local link: ${match[1]}`);
    }
  }
}

// --- Report -----------------------------------------------------------------

const printGroup = (title, items) => {
  if (!items.length) return;
  console.log(`\n${title} (${items.length})`);
  for (const item of items) {
    console.log(`  ${item.file}: ${item.message}`);
  }
};

console.log(`spec-audit: ${relPath("specs/README.md") || "specs/README.md"} — ${specFiles.length} spec file(s), ${indexRows.size} index row(s)`);
printGroup("Errors", errors);
printGroup("Warnings", warnings);
if (!errors.length && !warnings.length) {
  console.log("\nNo issues found.");
} else {
  console.log(`\n${errors.length} error(s), ${warnings.length} warning(s)`);
}
if (errors.length || (strict && warnings.length)) process.exit(1);
