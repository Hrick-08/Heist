/*
 * The one comparison implementation, shared by the grader worker, the crew page,
 * the volunteer's re-run and `scripts/validate-case-pool.mjs`.
 *
 * `harnessCompare` MUST stay self-contained: the grader worker is built from
 * `harnessCompare.toString()` at runtime (blob ES module, no `unsafe-eval`), so
 * any reference to a module-scope helper would break in a minified production
 * build. `normalize()` and `caseMatches()` below are thin wrappers, which keeps
 * the normalisation rules in exactly one place.
 */

import type { CompareMode } from "./types";

export type { CompareMode };

/**
 * Compare a returned value against the stored expected string.
 * Self-contained on purpose — see the note above.
 *
 *   exact  the text must match exactly (a string answer, an ordered list)
 *   lines  a set of lines in any order (SQL rows without ORDER BY)
 *   items  a comma list in any order ("top K frequent")
 */
export function harnessCompare(
  value: unknown,
  expected: string,
  mode: CompareMode,
): { actual: string; pass: boolean } {
  const norm = (v: unknown, nested: boolean): string => {
    if (v === null || v === undefined) return "null";
    const t = typeof v;
    if (t === "string") {
      const s = (v as string).trim();
      return nested ? s : s;
    }
    if (t === "boolean") return (v as boolean) ? "true" : "false";
    if (t === "number") {
      const n = v as number;
      if (Number.isNaN(n)) return "NaN";
      if (!Number.isFinite(n)) return n > 0 ? "Infinity" : "-Infinity";
      return Object.is(n, -0) ? "0" : String(n);
    }
    if (t === "bigint") return (v as bigint).toString();
    if (Array.isArray(v)) return v.map((x) => norm(x, true)).join(",");
    if (t === "object") {
      const keys = Object.keys(v as Record<string, unknown>).sort();
      return keys
        .map((k) => {
          const cell = (v as Record<string, unknown>)[k];
          return `${k}=${Array.isArray(cell) ? `[${cell.map((x) => norm(x, true)).join(",")}]` : norm(cell, true)}`;
        })
        .join(",");
    }
    return String(v);
  };

  const fold = (text: string): string => {
    if (mode === "exact") return text.trim();
    if (mode === "items") {
      return text
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== "")
        .sort()
        .join(",");
    }
    return text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "")
      .sort()
      .join("\n");
  };

  const actual = norm(value, false);
  return { actual, pass: fold(actual) === fold(expected) };
}

/** Canonical text for a value — used when authoring or validating case pools. */
export function normalize(value: unknown): string {
  return harnessCompare(value, "", "exact").actual;
}

/** Render SQL rows the way the case pool stores them: cells by "|", rows by "\n". */
export function renderRows(rows: unknown[][]): string {
  return rows
    .map((row) => row.map((cell) => normalize(cell)).join("|"))
    .join("\n");
}
