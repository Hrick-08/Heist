#!/usr/bin/env node
/*
 * Author the case pools.
 *
 *   node scripts/author-case-pools.mjs          regenerate lib/case-pools.ts
 *   node scripts/author-case-pools.mjs --check  fail if lib/case-pools.ts is stale
 *
 * Every `expected` string is produced by running the target's known-good
 * reference solution through the same normalisation the browser grader uses
 * (mirrored below, and re-checked against the TypeScript original by
 * scripts/validate-case-pool.mjs). SQL cases are computed by running the
 * reference query in sql.js against that case's own dataset.
 *
 * Fails on: a reference that does not pass its own pool, non-JSON-serialisable
 * args, fewer than 2 extra cases, or no visible case.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import sqlJsModule from "sql.js";

const initSqlJs = sqlJsModule.initSqlJs ?? sqlJsModule;

import { DEFS as R1 } from "./pool-defs-round1.mjs";
import { DEFS as R2 } from "./pool-defs-round2.mjs";
import { DEFS as R3 } from "./pool-defs-round3.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const OUT = join(ROOT, "lib", "case-pools.ts");
const DEFS = [...R1, ...R2, ...R3];
const CHECK = process.argv.includes("--check");

/* The real comparator, imported from the app so the pool can never drift from
 * the browser grader. `harnessCompare` returns the normalised text of a value,
 * which is exactly what a case stores as `expected`. */
import { harnessCompare } from "../lib/grader/harness.ts";

const normalize = (value) => harnessCompare(value, "", "exact").actual;

/* ---- references ------------------------------------------------------- */

function reference(def) {
  const factory = new Function(`${def.ref}\nreturn ${def.entry};`);
  const fn = factory();
  if (typeof fn !== "function") {
    throw new Error(`${def.code}: reference "${def.entry}" is not a function`);
  }
  return fn;
}

function assertSerialisable(args, code) {
  for (const arg of args) {
    const json = JSON.stringify(arg);
    if (json === undefined) throw new Error(`${code}: argument is not JSON-serialisable`);
    if (JSON.stringify(JSON.parse(json)) !== json) {
      throw new Error(`${code}: argument does not round-trip through JSON`);
    }
  }
}

function tableName(def) {
  const match = /CREATE TABLE\s+(\w+)/i.exec(def.sqlCreate ?? "");
  if (!match) throw new Error(`${def.code}: cannot find a table name in sqlCreate`);
  return match[1];
}

function setupScript(def, rows) {
  const table = tableName(def);
  const lines = [`${def.sqlCreate.trim()}`];
  for (const row of rows ?? []) {
    const cells = row.map((cell) => {
      if (cell === null) return "NULL";
      if (typeof cell === "number") return String(cell);
      return `'${String(cell).replace(/'/g, "''")}'`;
    });
    lines.push(`INSERT INTO ${table} VALUES (${cells.join(", ")});`);
  }
  return lines.join("\n");
}

let sql = null;
async function sqlExpected(def, rows) {
  sql ??= await initSqlJs({ locateFile: (file) => join(ROOT, "node_modules", "sql.js", "dist", file) });
  const db = new sql.Database();
  try {
    db.run(setupScript(def, rows));
    const statement = db.prepare(def.refSql);
    const out = [];
    while (statement.step()) out.push(Object.values(statement.getAsObject()));
    statement.free();
    return out.map((row) => row.map((cell) => normalize(cell)).join("|")).join("\n");
  } finally {
    db.close();
  }
}

/* ---- build ------------------------------------------------------------ */

const problems = [];
const entries = [];

for (const def of DEFS) {
  const isSql = Boolean(def.refSql);
  const mode = def.compare ?? "lines";
  const fn = isSql ? null : reference(def);
  const pool = [];

  const datasets = [
    ...(def.visible ?? []).map((d) => ({ ...d, detail: "visible" })),
    ...(def.extra ?? []).map((d) => ({ ...d, detail: "extra" })),
  ];

  for (const input of datasets) {
    const testCase = {
      label: input.label,
      args: isSql ? [] : (input.args ?? []),
      expected: "",
      detail: input.detail,
      ...(input.note ? { note: input.note } : {}),
      ...(mode === "lines" ? {} : { compare: mode }),
      ...(input.ordered ?? def.ordered ? { ordered: true } : {}),
    };

    if (isSql) {
      testCase.setup = setupScript(def, input.rows);
      testCase.expected = await sqlExpected(def, input.rows);
    } else {
      assertSerialisable(testCase.args, def.code);
      const value = fn(...structuredClone(testCase.args));
      testCase.expected = normalize(value);
      // The reference must pass its own pool. This is the whole point.
      const again = harnessCompare(fn(...structuredClone(testCase.args)), testCase.expected, mode);
      if (!again.pass) {
        problems.push(`${def.code} / ${input.label}: reference does not pass its own case`);
      }
    }
    pool.push(testCase);
  }

  const visible = pool.filter((c) => c.detail === "visible").length;
  const extras = pool.filter((c) => c.detail === "extra").length;
  if (visible < 1) problems.push(`${def.code}: no visible case`);
  if (extras < 2) problems.push(`${def.code}: ${extras} extra case(s), needs at least 2`);
  if (new Set(pool.map((c) => c.label)).size !== pool.length) {
    problems.push(`${def.code}: duplicate case labels`);
  }
  // A pool where every case expects the same thing grades nothing.
  if (new Set(pool.map((c) => c.expected)).size < 2 && !isSql) {
    problems.push(`${def.code}: every case expects the same answer`);
  }

  entries.push({ def, pool });
}

if (problems.length > 0) {
  console.error("Case pool problems:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

/* ---- emit ------------------------------------------------------------- */

const lit = (value) => JSON.stringify(value);

function renderCase(testCase) {
  const parts = [
    `label: ${lit(testCase.label)}`,
    `args: ${JSON.stringify(testCase.args)}`,
    `expected: ${lit(testCase.expected)}`,
    `detail: ${lit(testCase.detail)}`,
  ];
  if (testCase.note) parts.push(`note: ${lit(testCase.note)}`);
  if (testCase.compare) parts.push(`compare: ${lit(testCase.compare)}`);
  if (testCase.ordered) parts.push(`ordered: true`);
  if (testCase.setup) parts.push(`setup: ${lit(testCase.setup)}`);
  return `      {\n        ${parts.join(",\n        ")},\n      },`;
}

const body = entries
  .map(({ def, pool }) => {
    const lines = [
      `  ${lit(def.code)}: {`,
      `    languages: [${def.languages.map(lit).join(", ")}],`,
      `    entryPoint: ${lit(def.entry)},`,
      `    signature: ${lit(def.signature)},`,
      `    contract: ${lit(def.contract)},`,
    ];
    const perLanguage = {};
    if (def.starter) perLanguage.javascript = def.starter;
    if (def.starterPy) perLanguage.python = def.starterPy;
    const primary = def.starter ?? def.starterPy ?? "";
    lines.push(`    starterCode: ${lit(primary)},`);
    lines.push(
      `    starters: { ${Object.entries(perLanguage)
        .map(([lang, code]) => `${lang}: ${lit(code)}`)
        .join(", ")} },`,
    );
    if (def.extraSnippet) lines.push(`    worksheet: ${lit(def.extraSnippet)},`);
    lines.push("    casePool: [", ...pool.map(renderCase), "    ],", "  },");
    return lines.join("\n");
  })
  .join("\n");

const totalCases = entries.reduce((sum, e) => sum + e.pool.length, 0);

const file = `/*
 * GENERATED by scripts/author-case-pools.mjs — do not edit by hand.
 *
 * Grading data for ${entries.length} coding targets, ${totalCases} cases. Every
 * \`expected\` string is the output of that target's known-good reference
 * solution, normalised exactly the way the browser grader normalises. Change
 * cases in scripts/pool-defs-round*.mjs, then:
 *
 *   node scripts/author-case-pools.mjs
 *   node scripts/validate-case-pool.mjs
 *
 * These cases ship to the participant's browser: they are hidden from the UI,
 * not from the device. See lib/grader/types.ts for what that does and does not
 * protect, and lib/dealing.ts for the per-crew seed that picks a subset.
 */

import type { Language, TestCase } from "./grader/types";

export interface GradedTarget {
  languages: Language[];
  entryPoint: string;
  /** Shown above the editor: twoSum(nums: number[], target: number): number[] */
  signature: string;
  /** One or two lines on the answer convention, shown beside the editor. */
  contract: string;
  starterCode: string;
  /** Per-language starter text, so switching language does not hand over the wrong syntax. */
  starters?: Partial<Record<Language, string>>;
  /** Extra worksheet copy merged into the target's \`snippet\`. */
  worksheet?: string;
  casePool: TestCase[];
}

export const GRADING: Record<string, GradedTarget> = {
${body}
};

/** Grading data for a target, keyed by the "T-01" style code at the start of its title. */
export function gradingFor(title) {
  const match = /^\\s*(T-\\d{2})\\b/.exec(title ?? "");
  return match ? GRADING[match[1]] ?? null : null;
}
`;

const typed = file.replace("export function gradingFor(title) {", "export function gradingFor(title: string): GradedTarget | null {");

if (CHECK) {
  const existing = readFileSync(OUT, "utf8");
  if (existing !== typed) {
    console.error("lib/case-pools.ts is stale. Run: node scripts/author-case-pools.mjs");
    process.exit(1);
  }
  console.log(`case pools up to date (${entries.length} targets, ${totalCases} cases)`);
} else {
  writeFileSync(OUT, typed, "utf8");
  console.log(`wrote lib/case-pools.ts — ${entries.length} targets, ${totalCases} cases`);
}
