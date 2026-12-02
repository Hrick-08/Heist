#!/usr/bin/env node
/*
 * Case-pool validator — the gate for content authoring.
 *
 *   node scripts/validate-case-pool.mjs
 *
 * Runs every known-good reference solution against the pool that actually ships
 * (`lib/case-pools.ts`), using the real browser comparator imported from
 * `lib/grader/harness.ts`, and fails on:
 *
 *   - a reference that fails one of its own cases
 *   - an unparseable / non-JSON-serialisable `args` list
 *   - a pool with fewer than 2 `extra` cases, or with no `visible` case
 *   - a pool whose cases all expect the same answer
 *   - an unknown language, or a missing entry point / signature
 *   - a `lib/case-pools.ts` that has drifted from the authoring definitions
 *
 * SQL cases are run through sql.js against the case's own `setup` script, which
 * is the same thing the browser does.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

import sqlJsModule from "sql.js";

import { GRADING } from "../lib/case-pools.ts";
import { harnessCompare } from "../lib/grader/harness.ts";
import { DEFS as R1 } from "./pool-defs-round1.mjs";
import { DEFS as R2 } from "./pool-defs-round2.mjs";
import { DEFS as R3 } from "./pool-defs-round3.mjs";

const initSqlJs = sqlJsModule.initSqlJs ?? sqlJsModule;
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const DEFS = [...R1, ...R2, ...R3];
const LANGUAGES = new Set(["javascript", "javascript", "python", "sql"]);

const fail = [];
const notes = [];

function compareModeOf(testCase) {
  return testCase.compare ?? (testCase.ordered ? "exact" : "lines");
}

function serialisable(value) {
  try {
    const json = JSON.stringify(value);
    return json !== undefined && JSON.stringify(JSON.parse(json)) === json;
  } catch {
    return false;
  }
}

function reference(def) {
  const factory = new Function(`${def.ref}\nreturn ${def.entry};`);
  return factory();
}

let sql = null;
async function runSql(setup, query) {
  sql ??= await initSqlJs({ locateFile: (file) => join(ROOT, "node_modules", "sql.js", "dist", file) });
  const db = new sql.Database();
  try {
    db.run(setup);
    const statement = db.prepare(query);
    const rows = [];
    while (statement.step()) rows.push(Object.values(statement.getAsObject()));
    statement.free();
    return rows.map((row) => row.map((cell) => (cell === null ? "null" : String(cell))).join("|")).join("\n");
  } finally {
    db.close();
  }
}

// 1. The generated pool must match the definitions it came from.
try {
  execFileSync(process.execPath, [join(HERE, "author-case-pools.mjs"), "--check"], { stdio: "pipe" });
} catch {
  fail.push("lib/case-pools.ts is stale — run: node scripts/author-case-pools.mjs");
}

const defByCode = new Map(DEFS.map((d) => [d.code, d]));
if (defByCode.size !== DEFS.length) fail.push("duplicate target code in the authoring definitions");

let caseTotal = 0;
let pythonOnly = 0;

for (const [code, target] of Object.entries(GRADING)) {
  const def = defByCode.get(code);
  if (!def) {
    fail.push(`${code}: in lib/case-pools.ts but has no authoring definition / reference`);
    continue;
  }
  if (!target.languages || target.languages.length === 0) fail.push(`${code}: no languages`);
  for (const language of target.languages ?? []) {
    if (!LANGUAGES.has(language)) fail.push(`${code}: unknown language "${language}"`);
  }
  if (!target.signature) fail.push(`${code}: no signature`);
  if (!target.contract) fail.push(`${code}: no contract line`);
  if (!target.starterCode) fail.push(`${code}: no starter code`);
  if (target.entryPoint !== "sql" && !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(target.entryPoint ?? "")) {
    fail.push(`${code}: entry point "${target.entryPoint}" is not a valid function name`);
  }

  const pool = target.casePool ?? [];
  if (pool.length === 0) fail.push(`${code}: empty case pool`);
  const visible = pool.filter((c) => c.detail === "visible");
  const extras = pool.filter((c) => c.detail === "extra");
  if (visible.length < 1) fail.push(`${code}: no visible case`);
  if (extras.length < 2) fail.push(`${code}: ${extras.length} extra case(s), needs at least 2`);
  if (new Set(pool.map((c) => c.label)).size !== pool.length) fail.push(`${code}: duplicate case label`);
  if (new Set(pool.map((c) => c.expected)).size < 2) fail.push(`${code}: every case expects the same answer`);
  caseTotal += pool.length;

  const isSql = target.entryPoint === "sql";
  const jsRef = isSql ? null : reference(def);
  // A pool that only offers Python cannot be executed here; its expected values
  // came from the JavaScript equivalent, which is checked below all the same.
  if (!isSql && !def.ref) {
    fail.push(`${code}: no reference solution to validate against`);
    continue;
  }
  if (!isSql && typeof jsRef !== "function") {
    fail.push(`${code}: reference "${def.entry}" is not a function`);
    continue;
  }
  if (!target.languages.includes("javascript")) pythonOnly += 1;

  for (const testCase of pool) {
    const mode = compareModeOf(testCase);
    if (!isSql && !serialisable(testCase.args)) {
      fail.push(`${code} / ${testCase.label}: args are not JSON-serialisable`);
      continue;
    }
    let actual;
    try {
      actual = isSql
        ? await runSql(testCase.setup ?? "", def.refSql)
        : harnessCompare(jsRef(...structuredClone(testCase.args)), testCase.expected, mode).actual;
    } catch (error) {
      fail.push(`${code} / ${testCase.label}: reference threw — ${error.message}`);
      continue;
    }
    const verdict = harnessCompare(isSql ? actual : jsRef(...structuredClone(testCase.args)), testCase.expected, mode);
    if (!verdict.pass) {
      fail.push(
        `${code} / ${testCase.label}: reference does not pass — expected ${JSON.stringify(testCase.expected)}, got ${JSON.stringify(verdict.actual)}`,
      );
    }
  }
}

// The published pool and the grading data must line up on the T-codes.
const seedSource = await import(`file:///${join(ROOT, "lib", "seed.ts").replace(/\\/g, "/")}`).catch(() => null);
if (seedSource?.publishedPool) {
  const pool = seedSource.publishedPool();
  const titles = pool.map((t) => t.title);
  for (const code of Object.keys(GRADING)) {
    if (!titles.some((title) => title.startsWith(code))) {
      fail.push(`${code}: grading data exists but no published target carries that code`);
    }
  }
  for (const task of pool) {
    if (task.type !== "technical" || task.isEndgame) continue;
    if (task.gradingMode === "auto" && (task.casePool?.length ?? 0) === 0) {
      fail.push(`${task.title}: gradingMode auto with no cases`);
    }
    if (!task.gradingMode) notes.push(`${task.title}: no gradingMode set (desk signs it off)`);
  }
} else {
  notes.push("skipped the published-pool cross-check (lib/seed.ts not importable from Node)");
}

console.log(`targets with cases: ${Object.keys(GRADING).length}   cases: ${caseTotal}`);
if (pythonOnly > 0) {
  notes.push(`${pythonOnly} target(s) grade Python only — expected values mirrored from the JavaScript equivalent`);
}
for (const note of notes) console.log(`  note: ${note}`);

if (fail.length > 0) {
  console.error(`\n${fail.length} problem(s):`);
  for (const problem of fail) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log("case pool OK — every reference passes its own pool");
