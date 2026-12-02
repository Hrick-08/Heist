"use client";

import type { ComponentProps, ComponentType } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditorView, keymap } from "@codemirror/view";

import { saveDraftAction, submitTargetAction } from "@/lib/actions/team-actions";
import { grade } from "@/lib/grader";
import { runtimeOf } from "@/lib/grader/cases";
import {
  BLOCK_PASTE,
  CASE_TIMEOUT_MS,
  GRADER_LANGUAGES,
  OUTPUT_LIMIT_BYTES,
  RUNTIME_SIZE_HINT,
  RUN_GAP_MS,
  RUNS_PER_WINDOW,
  RUN_WINDOW_MS,
} from "@/lib/grader/env";
import {
  checkRunAllowed,
  clearStash,
  emptyTypingStats,
  readStash,
  stashDraft,
  typingFlags,
  type TypingStats,
} from "@/lib/grader/client";
import { preloadPython } from "@/lib/grader/run-py";
import { preloadSql } from "@/lib/grader/run-sql";
import type { CaseResult, Language } from "@/lib/grader/types";

/*
 * CodeMirror 6 only, never Monaco — and only in the browser.
 *
 * The editor is pulled in with a plain dynamic import held in state rather than
 * `next/dynamic`. With Cache Components on, `next/dynamic`'s `ssr: false` puts
 * it behind a bail-to-client boundary that stays on its fallback under
 * `npm run dev`, so an organiser testing on a laptop sees an editor that never
 * arrives. Same separate chunk, same browser-only guarantee, one fewer
 * Next-version-specific path.
 *
 * And if that chunk can never load - a bad build, a captive portal on the venue
 * Wi-Fi - the crew still gets a plain typing box, because nothing in this app
 * may ever stop a crew from answering.
 */
type EditorProps = ComponentProps<(typeof import("@uiw/react-codemirror"))["default"]>;

function useBrowserEditor(): ComponentType<EditorProps> | null {
  const [Editor, setEditor] = useState<ComponentType<EditorProps> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    import("@uiw/react-codemirror")
      .then((m) => live && setEditor(() => m.default))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  return failed ? null : Editor;
}

async function languageExtension(language: Language): Promise<unknown[]> {
  try {
    if (language === "python") return [(await import("@codemirror/lang-python")).python()];
    if (language === "sql") return [(await import("@codemirror/lang-sql")).sql()];
    return [(await import("@codemirror/lang-javascript")).javascript()];
  } catch {
    // A failed highlight chunk must never stop a crew from answering.
    return [];
  }
}

export interface CodeLabProps {
  teamId: string;
  /** teamTasks._id — the allotment this answer belongs to. */
  allotmentId: string;
  taskId: string;
  title: string;
  entryPoint: string;
  signature: string;
  contract: string;
  languages: Language[];
  seed: string;
  caseCount: number;
  visibleCount: number;
  /** This crew's suite, built on the server from their own seed. */
  cases: import("@/lib/grader/types").TestCase[];
  starters?: Partial<Record<Language, string>>;
  initialCode: string;
  initialLanguage: Language | null;
  submitted: boolean;
  submissionStatus: "claimed" | "verified" | "rejected" | null;
  claimed: { passed: number; total: number } | null;
  cooldownSeconds: number;
  rejections: number;
  deskNote: string;
}

type RunState =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "done"; results: CaseResult[]; passed: number; total: number; ms: number; error?: string }
  | { kind: "error"; message: string };

const VERDICT_LABEL: Record<CaseResult["verdict"], string> = {
  pass: "pass",
  fail: "fail",
  tle: "TLE",
  output_limit: "OUTPUT_LIMIT",
  runtime_error: "RUNTIME_ERROR",
};

export function CodeLab(props: CodeLabProps) {
  const allowed = props.languages.length > 0 ? props.languages : GRADER_LANGUAGES;
  const [language, setLanguage] = useState<Language>(
    () => (props.initialLanguage && allowed.includes(props.initialLanguage) ? props.initialLanguage : allowed[0]),
  );
  // The server renders the stored draft. Anything in this tab's stash is adopted
  // after mount (see below) — reading it during the first render would make the
  // client HTML disagree with what the server sent.
  const [code, setCode] = useState(props.initialCode);
  const [run, setRun] = useState<RunState>({ kind: "idle" });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"" | "run" | "submit" | "warm">("");
  const [draftAt, setDraftAt] = useState("");
  const [toast, setToast] = useState("");
  const [runtime, setRuntime] = useState<"idle" | "loading" | "ready">("idle");
  const [askSubmit, setAskSubmit] = useState(false);
  const [cooldown, setCooldown] = useState(props.cooldownSeconds);
  const [langExt, setLangExt] = useState<unknown[]>([]);
  /* The editor arrives a beat after first paint; the fallback is a typing box. */
  const Editor = useBrowserEditor();

  const stats = useRef<TypingStats>(emptyTypingStats());
  const saveTimer = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);
  const readOnly = props.submitted || props.submissionStatus === "verified";

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 4500);
  }, []);

  useEffect(() => {
    const stashed = readStash(props.teamId, props.allotmentId);
    if (!stashed) return;
    setDraftAt(formatClock(stashed.savedAt));
    // The stash only ever holds this crew's own keystrokes on this device.
    if (stashed.code && stashed.code.length > 0 && stashed.code !== props.initialCode) {
      setCode(stashed.code);
    }
  }, [props.teamId, props.allotmentId, props.initialCode]);

  useEffect(() => {
    let alive = true;
    void languageExtension(language).then((ext) => {
      if (alive) setLangExt(ext as never[]);
    });
    return () => {
      alive = false;
    };
  }, [language]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(
    () => () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  /* ----------------------------- drafts ------------------------------ */

  const queueDraft = useCallback(
    (next: string) => {
      if (readOnly) return;
      stashDraft(props.teamId, props.allotmentId, { code: next, language, savedAt: Date.now() });
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        void saveDraftAction({
          allotmentId: props.allotmentId,
          taskId: props.taskId,
          language,
          code: next,
        }).then((result) => {
          // A dead database must not look like a dead editor: the tab still holds it.
          if (result.ok) setDraftAt(formatClock(Date.now()));
        });
      }, 800);
    },
    [language, props.allotmentId, props.taskId, readOnly],
  );

  /* ----------------------------- runtime ----------------------------- */

  const needs = runtimeOf(language);
  useEffect(() => setRuntime("idle"), [language]);

  const warm = useCallback(async () => {
    setBusy("warm");
    setRuntime("loading");
    try {
      const status = (value: string) => setRuntime(value === "loading" ? "loading" : "ready");
      if (language === "python") await preloadPython(status);
      else if (language === "sql") await preloadSql(status);
      else setRuntime("ready");
    } catch (error) {
      setRuntime("idle");
      showToast(error instanceof Error ? error.message : "The runtime did not load. Tell the desk.");
    } finally {
      setBusy("");
    }
  }, [language, showToast]);

  /* ------------------------------- run ------------------------------- */

  const doRun = useCallback(async () => {
    if (busy) return;
    const gate = checkRunAllowed(props.teamId, props.allotmentId, {
      windowMs: RUN_WINDOW_MS,
      maxRuns: RUNS_PER_WINDOW,
      gapMs: RUN_GAP_MS,
    });
    if (!gate.allowed) {
      setNote(
        gate.reason === "burst"
          ? `That is ${RUNS_PER_WINDOW} runs in five minutes for your crew. Wait ${gate.waitSeconds}s — nothing was lost.`
          : `One run every 3 seconds per target. Wait ${gate.waitSeconds}s.`,
      );
      return;
    }
    setNote("");
    setBusy("run");
    setRun({ kind: "running" });
    try {
      // No server round-trip: the suite runs here, on this device.
      const verdict = await grade({
        language,
        code,
        entryPoint: props.entryPoint,
        cases: props.cases,
        seed: props.seed,
      });
      setRun({
        kind: "done",
        results: verdict.results,
        passed: verdict.passed,
        total: verdict.total,
        ms: verdict.runtimeMs,
        ...(verdict.error ? { error: verdict.error } : {}),
      });
    } catch (error) {
      setRun({ kind: "error", message: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy("");
    }
  }, [busy, code, language, props.allotmentId, props.cases, props.entryPoint, props.seed, props.teamId]);

  /* ----------------------------- submit ------------------------------ */

  const doSubmit = useCallback(async () => {
    const verdict = run.kind === "done" ? run : null;
    setBusy("submit");
    const result = await submitTargetAction({
      allotmentId: props.allotmentId,
      taskId: props.taskId,
      language,
      code,
      seed: props.seed,
      // What THIS device saw. Stored as a claim; a volunteer re-runs the same
      // suite before the target pays anything.
      claim: verdict
        ? {
            passed: verdict.passed,
            total: verdict.total,
            runtimeMs: verdict.ms,
            results: verdict.results.map((r) => ({ label: r.label, verdict: r.verdict })),
          }
        : { passed: 0, total: 0, runtimeMs: 0, results: [] },
      flags: typingFlags(stats.current, code.length),
    });
    setBusy("");
    setAskSubmit(false);
    setNote(result.message);
    if (result.ok) {
      clearStash(props.teamId, props.allotmentId);
      window.setTimeout(() => window.location.reload(), 700);
    }
  }, [code, language, props.allotmentId, props.seed, props.taskId, props.teamId, run]);

  /* ---------------------- editor extensions -------------------------- */

  const extensions = [
    ...langExt,
    EditorView.lineWrapping,
    keymap.of([
      {
        key: "Ctrl-Enter",
        mac: "Cmd-Enter",
        preventDefault: true,
        run: () => {
          void doRun();
          return true;
        },
      },
    ]),
    // Returning true swallows the event: nothing enters the document except
    // keystrokes. Copying OUT of the editor stays allowed on purpose — blocking
    // it punishes the honest crew and stops nothing real.
    ...(BLOCK_PASTE
      ? [
          EditorView.domEventHandlers({
            paste: () => {
              stats.current.pasteAttempts += 1;
              showToast("Typing only — paste is disabled during the event.");
              return true;
            },
            drop: () => {
              stats.current.pasteAttempts += 1;
              showToast("Dragging files into the editor is disabled too. Type your answer.");
              return true;
            },
            dragover: () => true,
            contextmenu: () => true,
          }),
        ]
      : []),
    EditorView.updateListener.of((update) => {
      for (const transaction of update.transactions) {
        let inserted = 0;
        transaction.changes.iterChanges((_fromA, _toA, _fromB, _toB, newText) => {
          inserted += newText.length;
        });
        if (inserted > 0) {
          stats.current.insertedChars += inserted;
          if (inserted > stats.current.biggestBurst) stats.current.biggestBurst = inserted;
        }
      }
    }),
  ];

  const onKeyDown = (event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void doRun();
      return;
    }
    if (!(event.ctrlKey || event.metaKey || event.altKey) && (event.key.length === 1 || event.key === "Enter")) {
      stats.current.keystrokes += 1;
    }
  };

  const allPass = run.kind === "done" && run.total > 0 && run.passed === run.total;

  return (
    <section className="codelab" data-locked={readOnly ? "1" : "0"}>
      <div className="cl-head">
        <div>
          <h2>Your answer</h2>
          {props.signature ? <p className="cl-sig">{props.signature}</p> : null}
          {props.contract ? <p className="mute small">{props.contract}</p> : null}
        </div>
        <div className="cl-pick">
          <label className="cl-lang">
            <span className="mute small">Language</span>
            <select
              value={language}
              disabled={readOnly}
              onChange={(event) => {
                const next = event.target.value as Language;
                setLanguage(next);
                setRun({ kind: "idle" });
                if (!readOnly) {
                  // Swap the starter text so switching never hands over the wrong syntax.
                  const starter = props.starters?.[next];
                  if (starter) setCode(starter);
                }
              }}
            >
              {allowed.map((item) => (
                <option key={item} value={item}>
                  {item === "javascript" ? "JavaScript" : item === "python" ? "Python" : "SQL"}
                </option>
              ))}
            </select>
          </label>
          <span className={`chip rt rt-${runtime}`}>
            {needs === "worker"
              ? "JS worker: ready"
              : runtime === "loading"
                ? `${language === "python" ? "Python" : "SQLite"} runtime: loading ${RUNTIME_SIZE_HINT[needs]}…`
                : runtime === "ready"
                  ? `${language === "python" ? "Python" : "SQLite"} runtime: ready`
                  : `${language === "python" ? "Python" : "SQLite"} runtime: not loaded · ${RUNTIME_SIZE_HINT[needs]}`}
          </span>
          {needs !== "worker" && runtime !== "ready" && (
            <button type="button" className="btn ghost sm" onClick={warm} disabled={busy === "warm"}>
              {busy === "warm" ? "Loading…" : "Warm up"}
            </button>
          )}
        </div>
      </div>

      {readOnly && (
        <div className="cl-banner">
          <b>Submitted — locked.</b>{" "}
          {props.submissionStatus === "verified"
            ? "A volunteer re-ran this on their device and the desk paid it."
            : `Your code is frozen${props.claimed ? ` (${props.claimed.passed}/${props.claimed.total} reported on your device)` : ""} and waiting for a volunteer. Editing it again needs the desk.`}
          {props.deskNote ? <div className="mute small">Desk note: {props.deskNote}</div> : null}
          {props.rejections > 0 ? (
            <div className="mute small">Rejected {props.rejections} time(s) before this attempt.</div>
          ) : null}
        </div>
      )}

      <div className="cl-editor" onPasteCapture={(event) => {
        // Belt to CodeMirror's suspenders: covers long-press menus on phones.
        if (readOnly || !BLOCK_PASTE) return;
        event.preventDefault();
        stats.current.pasteAttempts += 1;
        showToast("Typing only — paste is disabled during the event.");
      }}>
        {!Editor ? (
          <textarea
            className="cl-fallback"
            aria-label={`Answer for ${props.title}`}
            value={code}
            readOnly={readOnly}
            spellCheck={false}
            rows={14}
            onPaste={(e) => BLOCK_PASTE && e.preventDefault()}
            onDrop={(e) => BLOCK_PASTE && e.preventDefault()}
            onChange={(e) => {
              setCode(e.target.value);
              queueDraft(e.target.value);
            }}
          />
        ) : (
        <Editor
          value={code}
          extensions={extensions as never}
          height="300px"
          editable={!readOnly}
          readOnly={readOnly}
          basicSetup={{
            lineNumbers: true,
            bracketMatching: true,
            indentOnInput: true,
            autocompletion: false,
            foldGutter: false,
            highlightActiveLine: true,
            highlightSelectionMatches: false,
          }}
          onChange={(next) => {
            setCode(next);
            queueDraft(next);
          }}
          onKeyDown={onKeyDown}
          aria-label={`Answer for ${props.title}`}
        />
        )}
        {toast && (
          <div className="cl-toast" role="status">
            {toast}
          </div>
        )}
      </div>

      {BLOCK_PASTE && !readOnly ? (
        <p className="mute small cl-hint">
          Typing only — paste is disabled during the event. You can run the suite as often as you like;
          nothing is sent until you submit.
        </p>
      ) : null}

      <div className="cl-actions">
        <button type="button" className="btn" onClick={doRun} disabled={busy !== ""}>
          {busy === "run" ? "Running…" : "Run"}
        </button>
        <span className="mute small">
          Ctrl / Cmd + Enter · {props.visibleCount} shown of {props.caseCount} cases · runs on this device only
        </span>
        <span className="grow" />
        {!readOnly &&
          (askSubmit ? (
            <span className="row" style={{ gap: 8 }}>
              <button type="button" className="btn ghost sm" onClick={() => setAskSubmit(false)}>
                Cancel
              </button>
              <button type="button" className="btn green sm" onClick={doSubmit} disabled={busy !== ""}>
                {busy === "submit" ? "Submitting…" : "Yes — submit and lock"}
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="btn green"
              onClick={() => setAskSubmit(true)}
              disabled={busy !== "" || cooldown > 0}
            >
              {cooldown > 0 ? `Submit again in ${cooldown}s` : "Submit this target"}
            </button>
          ))}
      </div>

      {askSubmit && (
        <p className="cl-confirm">
          <b>Once submitted this code is locked. Re-submitting needs the desk.</b> A volunteer re-runs the
          same {props.caseCount} cases on their own device before the target pays — you may submit whether
          or not everything passes.
        </p>
      )}

      {note ? (
        <p className={note.startsWith("Submitted") ? "note ok" : "note err"} role="status">
          {note}
        </p>
      ) : null}

      {!readOnly && draftAt ? (
        <p className="mute tiny">draft saved {draftAt} · also held in this tab</p>
      ) : null}

      {run.kind === "running" ? (
        <div className="cl-results">
          <p className="mute small">Running against {props.caseCount} cases on this device…</p>
        </div>
      ) : null}

      {run.kind === "error" ? (
        <div className="cl-results">
          <div className="cl-verdict bad">
            <b>Could not run</b>
            <span>{run.message}</span>
          </div>
        </div>
      ) : null}

      {run.kind === "done" ? (
        <div className="cl-results">
          <div className={`cl-verdict ${allPass ? "good" : ""}`}>
            <b>
              {run.passed}/{run.total} passing
            </b>
            <span className="mute small">
              {run.ms} ms here · each case is killed after {CASE_TIMEOUT_MS} ms and capped at{" "}
              {Math.round(OUTPUT_LIMIT_BYTES / 1024)} KB
            </span>
          </div>
          <ul className="cl-cases">
            {run.results.map((result, index) => (
              <li key={`${result.label}-${index}`} className={`cl-case v-${result.verdict}`}>
                <span className={`cl-v v-${result.verdict}`}>{VERDICT_LABEL[result.verdict]}</span>
                <div className="cl-cbody">
                  <b>{result.label}</b>
                  {result.detail === "visible" ? (
                    <>
                      <pre>
                        <span className="mute">expected </span>
                        {result.expected ?? ""}
                      </pre>
                      <pre>
                        <span className="mute">actual&nbsp;&nbsp; </span>
                        {result.actual ?? shortError(result.error ?? "")}
                      </pre>
                    </>
                  ) : (
                    <span className="mute small">
                      extra case — {result.verdict === "pass" ? "passed" : "failed"}
                      {result.error ? ` (${shortError(result.error)})` : ""}
                    </span>
                  )}
                  {result.note && result.verdict !== "pass" ? (
                    <span className="mute small"> · note: {result.note}</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          {run.error ? <p className="note err">{run.error}</p> : null}
          {!allPass ? (
            <p className="mute small">
              Fix it and run again — Run never submits. Submitting is the separate button above, and the
              volunteer decides, so you may submit an answer that still fails.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function shortError(error: string): string {
  const first = (error || "").split("\n")[0] ?? "";
  return first.length > 100 ? `${first.slice(0, 97)}…` : first;
}

function formatClock(ms?: number): string {
  if (!ms) return "";
  return new Date(ms).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}
