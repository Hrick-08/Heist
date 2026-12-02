/*
 * `grade(spec)` — the seam the crew page and the volunteer's re-run screen both
 * call. Same spec in, same Verdict out, on any device.
 *
 * Runs entirely on this device. There is no server round-trip in here, no
 * external judge, no network from the worker.
 */

import { CASE_TIMEOUT_MS, GRADER_LANGUAGES, OUTPUT_LIMIT_BYTES } from "./env";
import { buildCases } from "./cases";
import { runJsSuite } from "./run-js";
import { runPythonSuite } from "./run-py";
import { runSqlSuite } from "./run-sql";
import type { CaseResult, GradeSpec, Language, TestCase, Verdict } from "./types";

export type { CaseResult, GradeSpec, Language, TestCase, Verdict };
export { buildCases, codeHash, shortHash, normalize, caseMatches } from "./cases";
export { renderRows } from "./harness";
export { GRADER_LANGUAGES, CASE_TIMEOUT_MS, OUTPUT_LIMIT_BYTES } from "./env";

export interface GradeTask {
  casePool?: TestCase[];
}

/** Grade a suite. `spec.cases` should come from `buildCases(task, seed)`. */
export async function grade(spec: GradeSpec): Promise<Verdict> {
  const timeoutMs = spec.timeoutMs ?? CASE_TIMEOUT_MS;
  const outputLimitBytes = spec.outputLimitBytes ?? OUTPUT_LIMIT_BYTES;
  const began = Date.now();

  const finish = (
    results: CaseResult[],
    error?: string,
  ): Verdict => ({
    language: spec.language,
    seed: spec.seed,
    results,
    passed: results.filter((r) => r.verdict === "pass").length,
    total: results.length,
    runtimeMs: Date.now() - began,
    ...(error ? { error } : {}),
  });

  if (spec.cases.length === 0) {
    return finish([], "This target has no test cases yet — the desk signs it off by hand.");
  }

  try {
    if (spec.language === "javascript") {
      const run = await runJsSuite({
        code: spec.code,
        entryPoint: spec.entryPoint,
        cases: spec.cases,
        timeoutMs,
        outputLimitBytes,
      });
      return finish(run.results, run.error);
    }
    if (spec.language === "python") {
      const run = await runPythonSuite({
        code: spec.code,
        entryPoint: spec.entryPoint,
        cases: spec.cases,
        timeoutMs,
        outputLimitBytes,
      });
      return finish(run.results, run.error);
    }
    if (spec.language === "sql") {
      const run = await runSqlSuite({
        query: spec.code,
        cases: spec.cases,
        timeoutMs,
        outputLimitBytes,
      });
      return finish(run.results, run.error);
    }
    return finish(
      spec.cases.map((testCase) => ({
        label: testCase.label,
        detail: testCase.detail,
        verdict: "runtime_error" as const,
        ms: 0,
        error: `${spec.language} cannot be graded in the browser.`,
      })),
      `${spec.language} is not a supported language on this board.`,
    );
  } catch (error) {
    return finish(
      spec.cases.map((testCase) => ({
        label: testCase.label,
        detail: testCase.detail,
        verdict: "runtime_error" as const,
        ms: 0,
        error: error instanceof Error ? error.message : String(error),
      })),
      error instanceof Error ? error.message : String(error),
    );
  }
}

/** A claim for the server, built from a local verdict. It is a claim, never an award. */
export function toClaim(verdict: Verdict) {
  return {
    passed: verdict.passed,
    total: verdict.total,
    runtimeMs: verdict.runtimeMs,
    results: verdict.results.map((r) => ({ label: r.label, verdict: r.verdict })),
  };
}
