/*
 * Runtime configuration for the in-browser grader.
 *
 * Everything here is public by definition: `NEXT_PUBLIC_*` is inlined into the
 * bundle at build time, so it may never carry a secret. Browser-only grading
 * needs no secret at all — no judge URL, no judge key, no per-run server cost.
 */

import type { Language } from "./types";

function env(name: string, fallback: string): string {
  const value = (process.env as Record<string, string | undefined>)[name];
  return value && value !== "" ? value : fallback;
}

function numEnv(name: string, fallback: number): number {
  const parsed = Number(env(name, String(fallback)));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function flagEnv(name: string, fallback = true): boolean {
  const raw = env(name, fallback ? "1" : "0").toLowerCase();
  return raw !== "0" && raw !== "false" && raw !== "off";
}

/** Languages offered by the editor; must stay a subset of each task's `languages`. */
export const GRADER_LANGUAGES: Language[] = env("NEXT_PUBLIC_GRADER_LANGUAGES", "javascript,python,sql")
  .split(",")
  .map((l) => l.trim())
  .filter((l) => l === "javascript" || l === "python" || l === "sql");

/** Self-hosted Pyodide directory. Never a CDN URL — the CSP is `'self'`. */
export const PYODIDE_BASE = env("NEXT_PUBLIC_PYODIDE_BASE", "/pyodide").replace(/\/+$/, "");
export const PYODIDE_VERSION = env("NEXT_PUBLIC_PYODIDE_VERSION", "0.26.4");

/** Self-hosted SQLite/WASM, used by the two SQL targets. */
export const SQLJS_WASM = env("NEXT_PUBLIC_SQLJS_WASM", "/sqljs/sql-wasm.wasm");
export const SQLJS_SCRIPT = SQLJS_WASM.replace(/[^/]+$/, "sql-wasm.js");

/**
 * Absolute URL for a self-hosted runtime asset.
 *
 * The grader workers are built from blob URLs, so their base is
 * `blob:null/<uuid>` and a relative `/pyodide/pyodide.js` is simply an invalid
 * URL inside them. Anything spliced into a worker source has to be absolute,
 * and it stays same-origin: the CSP is `'self'`, and venue Wi-Fi is not a
 * dependency we are willing to take.
 */
export function assetUrl(path: string): string {
  if (/^https?:/i.test(path)) return path;
  const origin = typeof window !== "undefined" && window.location ? window.location.origin : "";
  if (!origin) return path;
  return `${origin}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** Per-case CPU watchdog and per-case output cap. */
export const CASE_TIMEOUT_MS = numEnv("NEXT_PUBLIC_CASE_TIMEOUT_MS", 2000);
export const OUTPUT_LIMIT_BYTES = numEnv("NEXT_PUBLIC_OUTPUT_LIMIT_BYTES", 65536);

/** `lazy` loads a runtime the first time a target needs it; `eager` warms them on the dashboard. */
export const GRADER_PRELOAD: "lazy" | "eager" =
  env("NEXT_PUBLIC_GRADER_PRELOAD", "lazy") === "eager" ? "eager" : "lazy";

/** Service Worker precache so the runtimes survive venue Wi-Fi dying. */
export const SW_PRECACHE = flagEnv("NEXT_PUBLIC_SW_PRECACHE", true);

/** Typing-only editor kill-switch. Emergency / accessibility escape hatch only. */
export const BLOCK_PASTE = flagEnv("NEXT_PUBLIC_BLOCK_PASTE", true);

/**
 * Client-side throttle: a stuck loop or a spam-clicking crew must not melt a
 * phone or flood the desk queue. Cooldown, never penalty.
 */
export const RUN_WINDOW_MS = 5 * 60 * 1000;
export const RUNS_PER_WINDOW = 20;
export const RUN_GAP_MS = 3000;

/** Rough download size shown to the crew before they warm a runtime. */
export const RUNTIME_SIZE_HINT: Record<string, string> = {
  pyodide: "13.8 MB, once",
  sqljs: "1.6 MB, once",
  worker: "already loaded",
};
