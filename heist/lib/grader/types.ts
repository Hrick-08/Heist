/*
 * Grader contract — shared by the crew's editor and the volunteer's re-run screen.
 *
 * NOTHING in lib/grader/ may import React, `server-only` or `mongodb`: the same
 * module has to run identically in two browsers (crew device, verifier device)
 * and in Node (scripts/validate-case-pool.mjs).
 *
 * HONEST LIMITATION, said plainly: every test case is delivered to and executed
 * by the participant's browser. The cases are hidden from the UI, not from the
 * device — anyone who opens DevTools can read them. Client results are CLAIMS,
 * never awards: scores only move from a control-room action backed by a
 * volunteer re-run. This is tamper-evident, not tamper-proof.
 */

export type Language = "javascript" | "python" | "sql";

/** `visible` cases print expected + actual; `extra` cases print a pass/fail line only. */
export type CaseDetail = "visible" | "extra";

/** How one case is compared. Defined here so `harnessCompare` and the pool agree. */
export type CompareMode = "exact" | "lines" | "items";

export interface TestCase {
  /** "sample", "edge: empty array" — shown in the results panel. */
  label: string;
  /** The harness contract: JSON-serialisable arguments only. Unused for SQL (see `setup`). */
  args: unknown[];
  /** Normalised expected output (see normalize()). */
  expected: string;
  detail: CaseDetail;
  /** Shown when the case fails, e.g. "order does not matter". */
  note?: string;
  /** SQL only: DDL + INSERTs run before the crew's query, so one pool can carry several datasets. */
  setup?: string;
  /** SQL only: compare rows in the order they came back (the task demands ORDER BY). */
  ordered?: boolean;
  /**
   * Non-deterministic answers need an explicit comparator, not judgement at the
   * desk. Default: `lines` (or `exact` when `ordered` is set).
   *
   *   exact  text must match exactly (string answer, ordered list)
   *   lines  a set of lines in any order (SQL rows without ORDER BY)
   *   items  a comma list in any order ("top K frequent", pair of indices)
   */
  compare?: CompareMode;
}

export type CaseVerdict = "pass" | "fail" | "tle" | "output_limit" | "runtime_error";

export interface CaseResult {
  label: string;
  detail: CaseDetail;
  verdict: CaseVerdict;
  /** Filled for `visible` cases only — extra cases stay pass/fail so there is less to copy. */
  expected?: string;
  actual?: string;
  note?: string;
  error?: string;
  ms: number;
}

/** What `grade()` returns, and what a crew stores as its unverified claim. */
export interface Verdict {
  results: CaseResult[];
  passed: number;
  total: number;
  runtimeMs: number;
  /** Harness-level failure (runtime would not start, entry point missing, …). */
  error?: string;
  language: Language;
  /** Seed the suite was built from — the volunteer re-runs with the same number. */
  seed: string;
}

/** A claim as it is posted to the server. Never trusted, only recorded. */
export interface Claim {
  passed: number;
  total: number;
  runtimeMs: number;
  results: { label: string; verdict: CaseVerdict }[];
}

export interface GradeSpec {
  language: Language;
  /** What the crew typed. */
  code: string;
  /** Function name (JS/Python) their answer has to define. */
  entryPoint: string;
  /** Already built by buildCases(), so both devices provably run the same suite. */
  cases: TestCase[];
  seed: string;
  /** Per-case CPU watchdog. Default 2000 ms. */
  timeoutMs?: number;
  /** Per-case output cap. Default 64 KB. */
  outputLimitBytes?: number;
  /** SQL only: schema + sample rows every case runs against. */
  sqlSetup?: string;
}

/** Languages the browser can actually run. C++/Java have no in-browser toolchain. */
export const SUPPORTED_LANGUAGES: readonly Language[] = ["javascript", "python", "sql"];

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/** A function name the harness can safely splice into generated module code. */
export function isEntryPoint(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/.test(value);
}
