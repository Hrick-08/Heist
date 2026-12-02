/*
 * SQL runtime: self-hosted sql.js (SQLite compiled to WASM), same-origin under
 * /sqljs. Each case gets a fresh in-memory database seeded from its own `setup`
 * script, so one case cannot see another's rows and the crew's query is always
 * run against exactly the data the worksheet shows.
 *
 * Only a single SELECT / WITH … SELECT is accepted — the crew's answer is a
 * query, not a script, and this keeps the sample data intact.
 */

import { harnessCompare } from "./harness";
import { SQLJS_SCRIPT, SQLJS_WASM, assetUrl } from "./env";
import { assertSingleSelect, compareModeOf } from "./cases";
import type { CaseResult, TestCase } from "./types";

/** Shown when the suite is abandoned because the answer clearly never terminates. */
const TLE_NOTE = "Stopped early: the same time limit was hit twice.";

export interface SqlRunOptions {
  query: string;
  cases: TestCase[];
  timeoutMs: number;
  outputLimitBytes: number;
  onStatus?: (status: string) => void;
}

function workerSource(script: string, wasm: string, compare: string, limit: number): string {
  return `
importScripts(${JSON.stringify(script)});

const compare = ${compare};
const LIMIT = ${limit};

let SQL = null;
async function ready() {
  if (!SQL) {
    self.postMessage({ type: "loading" });
    SQL = await initSqlJs({ locateFile: (file) => ${JSON.stringify(wasm)}.replace(/[^/]+$/, file) });
    self.postMessage({ type: "ready" });
  }
  return SQL;
}

function cell(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "string") return value.trim();
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Uint8Array) {
    return Array.from(value).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  return String(value);
}

self.onmessage = async (event) => {
  const job = event.data || {};
  let sql;
  try {
    sql = await ready();
  } catch (error) {
    self.postMessage({ type: "fatal", error: String((error && error.message) || error) });
    return;
  }
  for (const item of job.cases) {
    self.postMessage({ type: "start", i: item.i });
    const began = performance.now();
    let db = null;
    try {
      db = new sql.Database();
      if (item.setup) db.run(item.setup);
      const statement = db.prepare(item.query);
      const rows = [];
      while (statement.step()) rows.push(statement.getAsObject());
      statement.free();
      if (rows.length && Object.keys(rows[0]).length === 0) {
        throw new Error("Your query returns no columns — did you alias the aggregates?");
      }
      const text = rows.map((row) => Object.values(row).map(cell).join("|")).join("\\n");
      const out = compare(text, item.expected, item.mode);
      if (out.actual.length > LIMIT) {
        self.postMessage({ i: item.i, type: "case", ok: false, limited: true, ms: performance.now() - began });
      } else {
        self.postMessage({ i: item.i, type: "case", ok: out.pass, actual: text, ms: performance.now() - began });
      }
    } catch (error) {
      self.postMessage({
        i: item.i,
        type: "case",
        ok: false,
        error: String((error && error.message) || error),
        ms: performance.now() - began,
      });
    } finally {
      if (db) { try { db.close(); } catch (e) {} }
    }
  }
  self.postMessage({ type: "done" });
};
`;
}

let cached: { worker: Worker; url: string } | null = null;
let loading: Promise<Worker> | null = null;

function getWorker(): Promise<Worker> {
  if (cached) return Promise.resolve(cached.worker);
  loading ??= (async () => {
    if (typeof Worker === "undefined") {
      throw new Error("This browser has no Web Worker support, so SQL targets cannot run here.");
    }
    // Absolute URLs: this worker is created from a blob, where "/sqljs/…" has no base.
    const src = workerSource(assetUrl(SQLJS_SCRIPT), assetUrl(SQLJS_WASM), harnessCompare.toString(), 65536);
    const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    const worker = new Worker(url);
    cached = { worker, url };
    return worker;
  })();
  return loading;
}

function dropWorker() {
  if (cached) {
    cached.worker.terminate();
    URL.revokeObjectURL(cached.url);
    cached = null;
    loading = null;
  }
}

export function sqlReady(): boolean {
  return Boolean(cached);
}

export async function preloadSql(onStatus?: (s: string) => void): Promise<void> {
  const worker = await getWorker();
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("SQLite runtime did not start in time.")), 60_000);
    worker.onmessage = (event: MessageEvent<{ type: string }>) => {
      if (event.data.type === "ready") {
        clearTimeout(timer);
        resolve();
      }
    };
    worker.onerror = () => {
      clearTimeout(timer);
      reject(new Error("SQLite runtime failed to load from /sqljs."));
    };
    onStatus?.("loading");
    worker.postMessage({ cases: [] });
  });
}

export async function runSqlSuite(options: SqlRunOptions): Promise<{
  results: CaseResult[];
  error?: string;
}> {
  const { query, cases, timeoutMs, outputLimitBytes, onStatus } = options;
  const began = performance.now();

  const describe = (
    testCase: TestCase,
    verdict: CaseResult["verdict"],
    extra: Partial<CaseResult> = {},
  ): CaseResult => ({
    label: testCase.label,
    detail: testCase.detail,
    verdict,
    ms: 0,
    ...(testCase.detail === "visible" ? { expected: testCase.expected } : {}),
    ...(testCase.note ? { note: testCase.note } : {}),
    ...extra,
  });

  const refused = assertSingleSelect(query);
  if (refused) {
    return {
      results: cases.map((testCase) => describe(testCase, "runtime_error", { error: refused })),
      error: refused,
      runtimeMs: 0,
    } as { results: CaseResult[]; error?: string };
  }

  const results: (CaseResult | undefined)[] = new Array(cases.length);
  let fatalError: string | undefined;
  let next = 0;
  // See run-py: two timeouts in a row is a runaway query, so stop asking.
  let tleStreak = 0;
  const TLE_STREAK_LIMIT = 2;

  while (next < cases.length) {
    const startIndex = next;
    let worker: Worker;
    try {
      worker = await getWorker();
    } catch (error) {
      fatalError = error instanceof Error ? error.message : String(error);
      for (let i = startIndex; i < cases.length; i += 1) {
        results[i] ??= describe(cases[i], "runtime_error", { error: fatalError });
      }
      break;
    }

    const outcome = await new Promise<{ fatal?: string }>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const arm = () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          dropWorker();
          resolve({});
        }, timeoutMs + 4000);
      };
      worker.onmessage = (event: MessageEvent<Record<string, unknown>>) => {
        const msg = event.data;
        if (msg.type === "loading") {
          onStatus?.("loading");
          return;
        }
        if (msg.type === "ready") {
          onStatus?.("ready");
          return;
        }
        if (msg.type === "fatal") {
          if (timer) clearTimeout(timer);
          resolve({ fatal: String(msg.error) });
          return;
        }
        if (msg.type === "case") {
          const i = Number(msg.i);
          const testCase = cases[i];
          if (msg.limited) {
            results[i] = describe(testCase, "output_limit", {
              error: `Result passed ${outputLimitBytes} bytes.`,
            });
          } else if (msg.error) {
            tleStreak = 0;
            results[i] = describe(testCase, "runtime_error", { error: String(msg.error) });
          } else {
            tleStreak = 0;
            results[i] = describe(testCase, msg.ok ? "pass" : "fail", {
              actual: String(msg.actual ?? ""),
              ms: Number(msg.ms ?? 0),
            });
          }
          next = i + 1;
          arm();
          return;
        }
        if (msg.type === "done") {
          if (timer) clearTimeout(timer);
          next = cases.length;
          resolve({});
        }
      };
      worker.onerror = (event) => {
        if (timer) clearTimeout(timer);
        dropWorker();
        // A script-level failure (a missing runtime file, say) is worth
        // reporting; a silent "timeout" would send the crew chasing a bug
        // in their own query.
        resolve({ fatal: event.message || "The SQLite worker stopped." });
      };
      arm();
      worker.postMessage({
        cases: cases.map((testCase, i) => ({
          i,
          query: query.trim().replace(/;+\s*$/, ""),
          setup: testCase.setup ?? "",
          expected: testCase.expected,
          mode: compareModeOf(testCase),
        })),
      });
    });

    if (outcome.fatal) {
      fatalError = outcome.fatal;
      for (let i = startIndex; i < cases.length; i += 1) {
        results[i] ??= describe(cases[i], "runtime_error", { error: outcome.fatal });
      }
      break;
    }
    if (next < cases.length && !results[next]) {
      results[next] = describe(cases[next], "tle", { error: `Over ${timeoutMs} ms — runtime restarted.` });
      next += 1;
      tleStreak += 1;
      dropWorker();
      if (tleStreak >= TLE_STREAK_LIMIT) {
        for (let i = next; i < cases.length; i += 1) {
          results[i] ??= describe(cases[i], "tle", { error: TLE_NOTE });
        }
        break;
      }
    }
  }

  for (let i = 0; i < cases.length; i += 1) {
    results[i] ??= describe(cases[i], "runtime_error", { error: "Did not run." });
  }
  return {
    results: results as CaseResult[],
    ...(fatalError ? { error: fatalError } : {}),
    runtimeMs: Math.round(performance.now() - began),
  } as { results: CaseResult[]; error?: string };
}
