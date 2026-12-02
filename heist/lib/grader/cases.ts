/*
 * Pure grading helpers — no DOM, no React, no MongoDB, no `server-only`.
 *
 * These functions are the contract between three runtimes:
 *   - the crew's browser   (`Run` in the editor)
 *   - the volunteer's phone (`Verify on this device` at the desk)
 *   - Node                (`scripts/validate-case-pool.mjs`)
 * Because all three call the same `buildCases()` + `normalize()`, a suite is
 * provably identical on every device that shares a seed.
 */

import { harnessCompare } from "./harness";
import type { CompareMode, Language, TestCase } from "./types";

/* ------------------------------------------------------------------ */
/* Output normalisation                                                */
/* ------------------------------------------------------------------ */

/**
 * Canonical text for a value, so "expected" can be stored as a plain string.
 *
 *   [1, 2]            -> "1,2"
 *   {b:1, a:2}        -> "a=1,b=2"   (keys sorted: no formatting luck)
 *   true / null       -> "true" / "null"
 *   "  hi \n"         -> "hi"        (outer whitespace is never graded)
 *   1e21              -> "1e+21"
 *
 * Grades behaviour, not incidental formatting.
 */
export function normalize(value: unknown): string {
  return harnessCompare(value, "", "exact").actual;
}

/** Which comparator this case uses — declared by the task, never by the desk. */
export function compareModeOf(testCase: TestCase): CompareMode {
  return testCase.compare ?? (testCase.ordered ? "exact" : "lines");
}

/**
 * Compare one case. Row sets (SQL, "order does not matter" answers) are sorted
 * before comparing, unless the task says the order is part of the answer.
 */
export function caseMatches(testCase: TestCase, actual: string): boolean {
  return harnessCompare(actual, testCase.expected, compareModeOf(testCase)).pass;
}

/* ------------------------------------------------------------------ */
/* Per-crew case suites                                                */
/* ------------------------------------------------------------------ */

/** Stable 32-bit string hash (FNV-1a) — the seed is text, the PRNG wants a number. */
export function seedToNumber(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Deterministic PRNG so the same seed gives the same suite on any device. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CasePoolTask {
  casePool?: TestCase[];
}

/**
 * The suite this crew runs: every `visible` case, plus a seed-picked subset of
 * the `extra` pool so nobody's suite is another crew's suite.
 *
 * Same seed -> same suite, which is what makes the volunteer's re-run
 * comparable. Visible cases always run, because they are the worksheet.
 */
export function buildCases(
  task: CasePoolTask,
  seed: string,
  extraCount = 5,
): TestCase[] {
  const pool = task.casePool ?? [];
  const visible = pool.filter((c) => c.detail === "visible");
  const extra = pool.filter((c) => c.detail === "extra");

  if (extra.length === 0) return visible;
  if (extra.length <= extraCount) return [...visible, ...extra];

  const rand = mulberry32(seedToNumber(`${seed}|cases`));
  const picked = [...extra];
  // Fisher-Yates, then take the first `extraCount`.
  for (let i = picked.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return [...visible, ...picked.slice(0, extraCount)];
}

/* ------------------------------------------------------------------ */
/* Frozen code fingerprint                                             */
/* ------------------------------------------------------------------ */

/** SHA-256 hex of the submitted code. Works in the browser and in Node 20+. */
export async function codeHash(code: string): Promise<string> {
  const bytes = new TextEncoder().encode(code);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Short form for the desk screen. */
export function shortHash(hash: string): string {
  return hash ? hash.slice(0, 12) : "";
}

/* ------------------------------------------------------------------ */
/* Language helpers                                                    */
/* ------------------------------------------------------------------ */

/** Languages the browser can run, intersected with what the task allows. */
export function offeredLanguages(
  allowed: Language[] | undefined,
  enabled: Language[],
): Language[] {
  const list = allowed && allowed.length > 0 ? allowed : [...enabled];
  return list.filter((l) => enabled.includes(l));
}

/** Runtime a language needs, for the status chip and the preload switch. */
export function runtimeOf(language: Language): "worker" | "pyodide" | "sqljs" {
  if (language === "python") return "pyodide";
  if (language === "sql") return "sqljs";
  return "worker";
}

/** A SQL answer must be one read-only statement; anything else is refused client-side. */
export function assertSingleSelect(query: string): string | null {
  const trimmed = query.trim().replace(/;+\s*$/, "");
  if (!trimmed) return "Write a query first.";
  if (trimmed.includes(";")) return "One statement only — no semicolons inside the query.";
  if (!/^(select|with)\b/i.test(trimmed)) {
    return "Only a SELECT (or WITH … SELECT) query is graded here.";
  }
  return null;
}

/** Cap a harness-sized payload so a flood cannot eat the page. */
export function clampText(text: string, limit: number): { text: string; truncated: boolean } {
  if (text.length <= limit) return { text, truncated: false };
  return { text: `${text.slice(0, limit)}\n… truncated`, truncated: true };
}
