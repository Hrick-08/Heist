/*
 * Python runtime: self-hosted Pyodide (WASM) inside a dedicated Web Worker.
 *
 * Self-hosted under /pyodide — never a CDN, because the CSP is `'self'` and the
 * venue Wi-Fi cannot be trusted. ~13.8 MB, downloaded once and kept warm for
 * the whole session (and precached by the Service Worker).
 *
 * Long runs: `pyodide.setInterruptTimeout()` asks the interpreter for a
 * KeyboardInterrupt; a crew that beats that (C-level loop in a package) is
 * stopped by terminating the worker. Either way the page stays usable and the
 * case is reported as TLE. Re-creating the worker re-uses the cached assets.
 */

import { harnessCompare } from "./harness";
import { compareModeOf } from "./cases";
import { PYODIDE_BASE, assetUrl } from "./env";
import type { CaseResult, TestCase } from "./types";

/** Shown when the suite is abandoned because the answer clearly never terminates. */
const TLE_NOTE = "Stopped early: the same time limit was hit twice.";

export interface PyRunOptions {
  code: string;
  entryPoint: string;
  cases: TestCase[];
  timeoutMs: number;
  outputLimitBytes: number;
  onStatus?: (status: string) => void;
}

const PY_HARNESS = `
import json as __json

def __call_entry(__name, __args_json):
    __fn = globals()[__name]
    if not callable(__fn):
        raise TypeError("No function named " + repr(__name) + " is defined in your file.")
    return __fn(*__json.loads(__args_json))
`;

function workerSource(base: string, compare: string, limit: number, timeoutMs: number): string {
  return `
importScripts(${JSON.stringify(`${base}/pyodide.js`)});

const compare = ${compare};
const LIMIT = ${limit};
const HARNESS = ${JSON.stringify(PY_HARNESS)};

let pyodide = null;
async function ready() {
  if (!pyodide) {
    self.postMessage({ type: "loading" });
    pyodide = await loadPyodide({ indexURL: ${JSON.stringify(base + "/") } });
    // A runaway loop is stopped by killing this worker from the main thread and
    // rebuilding it for the next case (see runPythonSuite). Newer Pyodide builds
    // can raise KeyboardInterrupt inside the runtime instead, so use it when the
    // method is there - 0.26.4, the version vendored under /public, does not have it.
    if (typeof pyodide.setInterruptTimeout === "function") {
      try { pyodide.setInterruptTimeout(${timeoutMs}); } catch (e) {}
    }
    self.postMessage({ type: "ready" });
  }
  return pyodide;
}

function plain(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === "object" && typeof value.toJs === "function") {
    const js = value.toJs({ dict_converter: Object.fromEntries, depth: 20 });
    if (value.destroy) { try { value.destroy(); } catch (e) {} }
    return js;
  }
  return value;
}

self.onmessage = async (event) => {
  const job = event.data || {};
  let py;
  try {
    py = await ready();
  } catch (error) {
    self.postMessage({ type: "fatal", error: String((error && error.message) || error) });
    return;
  }
  try {
    py.runPython(HARNESS);
    py.runPython(job.code);
  } catch (error) {
    self.postMessage({ type: "fatal", error: String((error && error.message) || error) });
    return;
  }
  for (const item of job.cases) {
    self.postMessage({ type: "start", i: item.i });
    const began = performance.now();
    try {
      // Attribute access on the Pyodide proxy refuses leading underscores, so
      // the harness helper is fetched out of globals explicitly.
      const call = py.globals.get("__call_entry");
      let raw;
      try {
        raw = call(job.entry, item.args);
      } finally {
        if (call && call.destroy) { try { call.destroy(); } catch (e) {} }
      }
      const out = compare(plain(raw), item.expected, item.mode);
      if (out.actual.length > LIMIT) {
        self.postMessage({ i: item.i, type: "case", ok: false, limited: true, ms: performance.now() - began });
      } else {
        self.postMessage({ i: item.i, type: "case", ok: out.pass, actual: out.actual, ms: performance.now() - began });
      }
    } catch (error) {
      const message = String((error && error.message) || error);
      const timedOut = /KeyboardInterrupt|TimeoutError/i.test(message);
      self.postMessage({ i: item.i, type: "case", ok: false, tle: timedOut, error: message, ms: performance.now() - began });
    }
  }
  self.postMessage({ type: "done" });
};
`;
}

let cached: { worker: Worker; url: string } | null = null;
let loading: Promise<Worker> | null = null;

async function getWorker(timeoutMs: number, onStatus?: (s: string) => void): Promise<Worker> {
  if (cached) return cached.worker;
  loading ??= (async () => {
    if (typeof Worker === "undefined") {
      throw new Error("This browser has no Web Worker support, so Python targets cannot run here.");
    }
    // Absolute URL: a blob worker has no base to resolve "/pyodide" against.
    const src = workerSource(assetUrl(PYODIDE_BASE), harnessCompare.toString(), 65536, timeoutMs);
    const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    const worker = new Worker(url);
    cached = { worker, url };
    return worker;
  })();
  const worker = await loading;
  onStatus?.("loading");
  return worker;
}

/** Warm the runtime without grading anything (the dashboard's "warm up" button). */
export async function preloadPython(onStatus?: (s: string) => void): Promise<void> {
  const worker = await getWorker(2000, onStatus);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Python runtime did not start in time.")), 90_000);
    worker.onmessage = (event: MessageEvent<{ type: string }>) => {
      if (event.data.type === "ready") {
        clearTimeout(timer);
        resolve();
      }
    };
    worker.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Python runtime failed to load from /pyodide."));
    };
    worker.postMessage({ warm: true });
  });
}

/** True once the Pyodide worker exists — the chip reads this. */
export function pythonReady(): boolean {
  return Boolean(cached);
}

/** A killed or broken worker is thrown away; the next run rebuilds it from cache. */
function dropWorker() {
  if (cached) {
    cached.worker.terminate();
    URL.revokeObjectURL(cached.url);
    cached = null;
    loading = null;
  }
}

export async function runPythonSuite(options: PyRunOptions): Promise<{
  results: CaseResult[];
  error?: string;
}> {
  const { code, entryPoint, cases, timeoutMs, outputLimitBytes, onStatus } = options;
  const began = performance.now();
  const results: (CaseResult | undefined)[] = new Array(cases.length);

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

  let fatalError: string | undefined;
  let next = 0;
  // Two timeouts in a row is an infinite loop, not a slow case. Each Python
  // timeout costs a runtime rebuild, so stopping there keeps a forgot-the-return
  // answer from holding a crew for half a minute.
  let tleStreak = 0;
  const TLE_STREAK_LIMIT = 2;

  while (next < cases.length) {
    const startIndex = next;
    let worker: Worker;
    try {
      worker = await getWorker(timeoutMs, onStatus);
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
        // Pyodide's own interrupt fires first; this is the backstop.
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
              error: `Output passed ${outputLimitBytes} bytes.`,
            });
          } else if (msg.tle) {
            tleStreak += 1;
            results[i] = describe(testCase, "tle", { error: `Over ${timeoutMs} ms — interrupted.` });
          } else if (msg.error) {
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
        resolve({ fatal: event.message || "The Python worker stopped." });
      };
      arm();
      worker.postMessage({
        code,
        entry: entryPoint,
        cases: cases.map((testCase, i) => ({
          i,
          args: JSON.stringify(testCase.args ?? []),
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
      // The worker was killed mid-case: that case timed out. Rebuild for the rest.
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
