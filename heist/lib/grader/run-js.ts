/*
 * JavaScript runtime: a dedicated Web Worker fed the crew's code as a **blob ES
 * module**. No `eval`, no `new Function` — the only thing that runs is an
 * `import()` of a same-origin blob URL, which is why the CSP needs `blob:` on
 * `worker-src`/`script-src` but never `'unsafe-eval'`.
 *
 * Watchdog: a worker cannot interrupt its own infinite loop, so the main thread
 * terminates it when a case passes the deadline, records `TLE`, and starts a
 * fresh worker for the cases that are left. The page never freezes.
 */

import { harnessCompare } from "./harness";
import { compareModeOf } from "./cases";
import type { CaseResult, TestCase } from "./types";

export interface JsRunOptions {
  code: string;
  entryPoint: string;
  cases: TestCase[];
  timeoutMs: number;
  outputLimitBytes: number;
  /** Called when a case finishes, so the UI can fill in progressively. */
  onCase?: (index: number, result: CaseResult) => void;
}

type WorkerMsg =
  | { type: "start"; i: number }
  | { type: "case"; i: number; ok: boolean; actual?: string; error?: string; limited?: boolean; ms: number }
  | { type: "fatal"; error: string }
  | { type: "done" };

/**
 * The worker body. Everything it needs from us is spliced in as text:
 * `harnessCompare.toString()` keeps pass/fail identical to the crew page, the
 * volunteer's device and the Node validator.
 */
function workerSource(compare: string, limit: number, entry: string): string {
  return `
const compare = ${compare};
const LIMIT = ${limit};
const ENTRY = ${JSON.stringify(entry)};

function text(value) {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s === undefined ? "" : s;
}

async function load(url) {
  const mod = await import(url);
  const fn = typeof mod.default === "function" ? mod.default : mod[ENTRY];
  if (typeof fn !== "function") {
    throw new Error('No function named "' + ENTRY + '" — define it and leave it in the file.');
  }
  return fn;
}

self.onmessage = async (event) => {
  const job = event.data || {};
  let fn;
  try {
    fn = await load(job.url);
  } catch (error) {
    self.postMessage({ type: "fatal", error: text(error && (error.stack || error.message || error)) });
    return;
  }
  for (const item of job.cases) {
    self.postMessage({ type: "start", i: item.i });
    const began = performance.now();
    try {
      const args = JSON.parse(item.args);
      let value = fn.apply(null, args);
      if (value && typeof value.then === "function") value = await value;
      const out = compare(value, item.expected, item.mode);
      const body = out.actual;
      if (body.length > LIMIT) {
        self.postMessage({ i: item.i, type: "case", ok: false, limited: true, ms: performance.now() - began });
      } else {
        self.postMessage({ i: item.i, type: "case", ok: out.pass, actual: body, ms: performance.now() - began });
      }
    } catch (error) {
      self.postMessage({
        i: item.i,
        type: "case",
        ok: false,
        error: text(error && (error.stack || error.message || error)),
        ms: performance.now() - began,
      });
    }
  }
  self.postMessage({ type: "done" });
};
`;
}

/** The module the crew's code is served as: their text, plus a default export of their entry point. */
function moduleUrl(code: string, entryPoint: string): string {
  const source = `${code}\n;\nexport default typeof ${entryPoint} !== "undefined" ? ${entryPoint} : undefined;\n`;
  return URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
}

/**
 * Run a whole JS suite on this device.
 * `results` is index-aligned with `cases`; every entry is filled, even after a
 * termination, so the caller never has to guess what ran.
 */
export async function runJsSuite(options: JsRunOptions): Promise<{
  results: CaseResult[];
  error?: string;
}> {
  const { code, entryPoint, cases, timeoutMs, outputLimitBytes, onCase } = options;
  const results: (CaseResult | undefined)[] = new Array(cases.length);
  const began = performance.now();

  if (typeof Worker === "undefined") {
    throw new Error("This browser has no Web Worker support, so JavaScript targets cannot run here.");
  }

  const url = moduleUrl(code, entryPoint);
  const workerSrc = workerSource(harnessCompare.toString(), outputLimitBytes, entryPoint);
  const workerUrl = URL.createObjectURL(new Blob([workerSrc], { type: "text/javascript" }));

  let worker: Worker | null = null;
  let next = 0;
  let fatalError: string | undefined;
  // Two timeouts in a row is an infinite loop, not a slow case. Stopping there
  // turns a 40-second wait into a few seconds for a crew that just forgot to
  // return from a while loop.
  let tleStreak = 0;
  const TLE_STREAK_LIMIT = 2;
  const TLE_NOTE = "Stopped early: the same time limit was hit twice.";

  const fill = (index: number, result: CaseResult) => {
    results[index] = result;
    onCase?.(index, result);
  };

  const describe = (testCase: TestCase, verdict: CaseResult["verdict"], extra: Partial<CaseResult> = {}): CaseResult => ({
    label: testCase.label,
    detail: testCase.detail,
    verdict,
    ms: 0,
    // Only visible cases print expected + actual; extras stay a pass/fail line.
    ...(testCase.detail === "visible" ? { expected: testCase.expected } : {}),
    ...(testCase.note ? { note: testCase.note } : {}),
    ...extra,
  });

  try {
    while (next < cases.length) {
      const startIndex = next;
      const outcome = await new Promise<{ fatal?: string }>((resolve) => {
        let current = startIndex;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const arm = () => {
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            // Hard loop or a runaway output: kill the worker, keep the page.
            worker?.terminate();
            worker = null;
            resolve({});
          }, timeoutMs + 250);
        };

        worker = new Worker(workerUrl, { name: "heist-grader" });
        const active = worker;
        active.onmessage = (event: MessageEvent<WorkerMsg>) => {
          const msg = event.data;
          if (msg.type === "start") {
            current = msg.i;
            arm();
            return;
          }
          if (msg.type === "fatal") {
            if (timer) clearTimeout(timer);
            active.terminate();
            worker = null;
            resolve({ fatal: msg.error });
            return;
          }
          if (msg.type === "case") {
            const testCase = cases[msg.i];
            if (msg.limited) {
              fill(msg.i, describe(testCase, "output_limit", { error: `Output passed ${outputLimitBytes} bytes.` }));
            } else if (msg.error) {
              fill(msg.i, describe(testCase, "runtime_error", { error: msg.error }));
            } else {
              tleStreak = 0;
              fill(msg.i, describe(testCase, msg.ok ? "pass" : "fail", { actual: msg.actual, ms: msg.ms }));
            }
            next = msg.i + 1;
            arm();
            return;
          }
          if (msg.type === "done") {
            if (timer) clearTimeout(timer);
            next = cases.length;
            active.terminate();
            worker = null;
            resolve({});
          }
        };
        active.onerror = (event) => {
          if (timer) clearTimeout(timer);
          active.terminate();
          worker = null;
          resolve({ fatal: event.message || "The grader worker stopped." });
        };

        arm();
        active.postMessage({
          url,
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
          if (!results[i]) fill(i, describe(cases[i], "runtime_error", { error: outcome.fatal }));
        }
        break;
      }

      // The worker died on the case it was holding: that case is a timeout. A
      // clean "done" leaves `next` past the end of the suite, so bound the check —
      // reading results[cases.length] is how a passing suite used to report a crash.
      if (next < cases.length && !results[next]) {
        fill(next, describe(cases[next], "tle", { error: `Over ${timeoutMs} ms — killed.` }));
        next += 1;
        tleStreak += 1;
        if (tleStreak >= TLE_STREAK_LIMIT) {
          for (let i = next; i < cases.length; i += 1) {
            fill(i, describe(cases[i], "tle", { error: TLE_NOTE }));
          }
          break;
        }
      }
    }
  } finally {
    // `worker` is only ever assigned inside the promise above, so TypeScript has
    // narrowed it away here by the time we clean up.
    (worker as Worker | null)?.terminate();
    URL.revokeObjectURL(workerUrl);
    URL.revokeObjectURL(url);
  }

  for (let i = 0; i < cases.length; i += 1) {
    if (!results[i]) results[i] = describe(cases[i], "runtime_error", { error: "Did not run." });
  }

  const list = results as CaseResult[];
  return {
    results: list,
    ...(fatalError ? { error: fatalError } : {}),
    runtimeMs: Math.round(performance.now() - began),
  } as { results: CaseResult[]; error?: string };
}
