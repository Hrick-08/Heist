"use client";

import { useEffect, useMemo, useState } from "react";

import { CodeLab } from "@/components/player/code-lab";
import { GRADING } from "@/lib/case-pools";
import { grade } from "@/lib/grader";
import { buildCases } from "@/lib/grader/cases";
/* The authoring scripts are plain JS with no declarations; they are only read
   here so a browser test can run each target's own reference solution. */
// @ts-expect-error - untyped authoring script
import { DEFS as R1 } from "../../scripts/pool-defs-round1.mjs";
// @ts-expect-error - untyped authoring script
import { DEFS as R2 } from "../../scripts/pool-defs-round2.mjs";
// @ts-expect-error - untyped authoring script
import { DEFS as R3 } from "../../scripts/pool-defs-round3.mjs";

/*
 * Grader lab.
 *
 * Runs the real editor against the real, shipped case pools with no accounts, no
 * operator and no database. The grading path has to work when the venue network is
 * hostile, so it must be testable while the database is not even reachable: this
 * page exercises the CSP, the Web Workers, Pyodide, sql.js and the comparison
 * harness end to end.
 *
 * The seed box matters — change it and the suite changes, which is the whole
 * per-crew dealing scheme. Press `r` to re-roll it.
 */

/*
 * A test handle for browser automation. Everything here is already public — the
 * case pools ship to the browser anyway — so exposing the entry point on a
 * development page leaks nothing new. It lets a browser test run the real grading
 * engine (workers, Pyodide, sql.js, CSP) instead of simulating keystrokes.
 */
interface AuthorDef {
  code: string;
  entry: string;
  ref?: string;
  refPy?: string;
  refSql?: string;
}

const REFERENCE: Record<string, AuthorDef> = {};
for (const def of [...R1, ...R2, ...R3]) REFERENCE[(def as AuthorDef).code] = def as AuthorDef;

export function LabDemo() {
  const ids = useMemo(() => Object.keys(GRADING).sort(), []);
  const [id, setId] = useState(ids.includes("T-01") ? "T-01" : ids[0] ?? "");
  const [seed, setSeed] = useState("lab:crew-a");
  const [log, setLog] = useState<string[]>([]);

  const def = GRADING[id];
  const suite = useMemo(() => (def ? buildCases({ casePool: def.casePool }, seed) : []), [def, seed]);

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__heistLab = {
      grade,
      buildCases,
      pools: Object.fromEntries(Object.entries(GRADING).map(([key, value]) => [key, value.casePool])),
      references: REFERENCE,
      /** Run arbitrary code against a target's suite: how a browser test checks
       * the failure paths (wrong answer, infinite loop, output bomb). */
      runCode: async (
        id: string,
        code: string,
        language: "javascript" | "python" | "sql",
        seed = "lab:crew-a",
        timeoutMs = 20000,
      ) => {
        const def = GRADING[id];
        if (!def) return { error: `no pool for ${id}` };
        const cases = buildCases({ casePool: def.casePool }, seed);
        const verdict = await grade({
          language,
          code,
          entryPoint: def.entryPoint,
          cases,
          seed,
          timeoutMs,
          outputLimitBytes: 4096,
        });
        return {
          passed: verdict.passed,
          total: verdict.total,
          verdicts: verdict.results.map((r) => r.verdict),
          error: verdict.error,
        };
      },
      /** Run one target's own reference solution through the shipped engine. */
      runReference: async (
        id: string,
        seed = "lab:crew-a",
        timeoutMs = 20000,
        force?: "javascript" | "python" | "sql",
      ) => {
        const def = GRADING[id];
        const ref = REFERENCE[id];
        if (!def || !ref) return { error: `no pool for ${id}` };
        const language =
          force ?? (ref.ref !== undefined ? "javascript" : ref.refPy !== undefined ? "python" : "sql");
        const code = String(
          force === "python" ? (ref.refPy ?? "") : force === "sql" ? (ref.refSql ?? "") : force === "javascript" ? (ref.ref ?? "") : (ref.ref ?? ref.refPy ?? ref.refSql ?? ""),
        );
        const cases = buildCases({ casePool: def.casePool }, seed);
        const started = Date.now();
        const verdict = await grade({
          language,
          code,
          entryPoint: def.entryPoint,
          cases,
          seed,
          timeoutMs,
          outputLimitBytes: 65536,
        });
        return {
          language,
          seed,
          ms: Date.now() - started,
          passed: verdict.results.filter((r) => r.verdict === "pass").length,
          total: verdict.results.length,
          bad: verdict.results
            .filter((r) => r.verdict !== "pass")
            .map((r) => ({ label: r.label, verdict: r.verdict, error: r.error, actual: r.actual })),
        };
      },
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement) return;
      if (event.key === "r") setSeed(`lab:crew-${Math.random().toString(36).slice(2, 7)}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!def) {
    return <main style={{ padding: 24, fontFamily: "monospace" }}>No generated pools found.</main>;
  }

  return (
    <main
      style={{
        padding: 20,
        maxWidth: 1100,
        margin: "0 auto",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        color: "#ece4d0",
        background: "#12100e",
        minHeight: "100vh",
      }}
    >
      <h1 style={{ fontSize: 18, margin: "0 0 4px" }}>Grader lab</h1>
      <p style={{ color: "#a4977c", fontSize: 13, margin: "0 0 14px" }}>
        Shipped editor, shipped case pools, no database. Pick a target, solve it, press Run
        (Ctrl+Enter). Paste is blocked here exactly as it is in play — type the answer.
      </p>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12, fontSize: 13 }}>
        <label>
          target{" "}
          <select
            value={id}
            onChange={(event) => setId(event.target.value)}
            style={{ background: "#1d1a15", color: "#ece4d0", padding: 6, borderRadius: 8 }}
          >
            {ids.map((option) => (
              <option key={option} value={option}>
                {option} — {GRADING[option].signature || GRADING[option].entryPoint}
              </option>
            ))}
          </select>
        </label>
        <label>
          crew seed{" "}
          <input
            value={seed}
            onChange={(event) => setSeed(event.target.value)}
            style={{ background: "#1d1a15", color: "#ece4d0", padding: 6, borderRadius: 8, width: 160 }}
          />
        </label>
        <span style={{ alignSelf: "center", color: "#a4977c" }}>
          {suite.length} cases ({suite.filter((c) => c.detail === "visible").length} with expected values) ·
          press r for a new crew
        </span>
      </div>

      <CodeLab
        teamId="lab"
        allotmentId={`lab-${id}`}
        taskId={`lab-${id}`}
        title={`${id} (lab)`}
        entryPoint={def.entryPoint}
        signature={def.signature}
        contract={def.contract}
        languages={def.languages}
        seed={seed}
        caseCount={suite.length}
        visibleCount={suite.filter((c) => c.detail === "visible").length}
        cases={suite}
        starters={def.starters}
        initialCode={def.starterCode}
        initialLanguage={null}
        submitted={false}
        submissionStatus={null}
        claimed={null}
        cooldownSeconds={0}
        rejections={0}
        deskNote=""
      />

      {log.length > 0 && (
        <div style={{ marginTop: 14, fontSize: 12, color: "#a4977c" }}>
          {log.map((line, index) => (
            <div key={index}>{line}</div>
          ))}
        </div>
      )}
    </main>
  );
}
