"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  awardRoundBonusAction,
  bulkVerifyAction,
  overrideSubmissionAction,
  unlockTargetAction,
  verifySubmissionAction,
} from "@/lib/actions/admin-actions";
import { codeHash, grade } from "@/lib/grader";
import type { CaseResult, DeskCall, DeskQueue, DeskSubmission } from "@/lib/desk-types";
import { useAdmin } from "./provider";
import { Empty, PageHead, Panel, Stat } from "./ui";

/*
 * The grading desk. A volunteer stands here with a phone and does three things:
 *
 *   1. re-runs the frozen answer on THIS device — the same cases, the same
 *      per-crew seed, the same `grade()` the crew's page called;
 *   2. checks the code hash still matches the snapshot — a mismatch blocks the
 *      award and says so loudly;
 *   3. verifies or rejects, then awards the round bonus once every target is
 *      verified.
 *
 * Phone ergonomics: big tap targets, one column, one tap to verify, one to
 * award, retry on a flaky connection.
 */

const VERDICT_LABEL: Record<string, string> = {
  pass: "pass",
  fail: "fail",
  tle: "TLE",
  output_limit: "OUTPUT_LIMIT",
  runtime_error: "RUNTIME_ERROR",
};

interface Rerun {
  running: boolean;
  passed: number;
  total: number;
  results: CaseResult[];
  hashMatches: boolean;
  ranHash: string;
  error?: string;
}

type RunMap = Record<string, { device: string; codeHash: string; passed: number; total: number }>;

function waitingSince(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function deviceName(): string {
  if (typeof navigator === "undefined") return "device";
  const ua = navigator.userAgent;
  const kind = /Android|iPhone|iPad/i.test(ua) ? "phone" : "desk";
  const tag = Math.abs([...ua].reduce((h, c) => (h * 33 + c.charCodeAt(0)) | 0, 7)).toString(36).slice(-4);
  return `${kind}-${tag}`;
}

/** Re-run a batch of frozen answers on this device. Mismatches are never sent as a verification. */
async function rerunBatch(items: DeskSubmission[]): Promise<{ runs: RunMap; blocked: string[] }> {
  const runs: RunMap = {};
  const blocked: string[] = [];
  for (const item of items) {
    const verdict = await grade({
      language: item.language,
      code: item.code,
      entryPoint: item.entryPoint,
      cases: item.cases,
      seed: item.seed,
    });
    const ranHash = await codeHash(item.code);
    if (ranHash !== item.codeHash) {
      blocked.push(`${item.crewName} · ${item.title}`);
      continue;
    }
    runs[item.id] = { device: deviceName(), codeHash: ranHash, passed: verdict.passed, total: verdict.total };
  }
  return { runs, blocked };
}

export function DeskView({ submissions, calls }: DeskQueue) {
  const { run, ask, toast } = useAdmin();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(submissions[0]?.id ?? null);
  const [reruns, setReruns] = useState<Record<string, Rerun>>({});
  const [note, setNote] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  // Age the "waiting" labels honestly while somebody reads the queue.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const greenHere = Object.values(reruns).filter((r) => !r.running && r.total > 0 && r.passed === r.total).length;

  return (
    <>
      <PageHead eyebrow="The desk" title="Grading queue">
        Crews write and run their code on their own devices. A result reported by a browser is a claim,
        never a score: a volunteer re-runs the same suite — same cases, same per-crew seed — on this
        device, and only then does the desk pay. Every action here takes a restore point, so a mispress
        can be undone.
      </PageHead>

      <div className="stats">
        <Stat label="Answers waiting" value={submissions.length} tone="red" sub="Submitted, not yet verified" />
        <Stat label="Volunteer calls" value={calls.length} tone="gold" sub="Someone needs to walk over" />
        <Stat label="Green on this device" value={greenHere} tone="green" sub="Full suites that passed here" />
      </div>

      <Panel
        title="Submitted answers"
        sub="Oldest first. Open one, re-run it here, then verify and pay, or unlock it for the crew."
        accent="cash"
        flush={submissions.length > 0}
      >
        {submissions.length === 0 ? (
          <Empty title="Nothing waiting">No crew has submitted an answer that needs a decision.</Empty>
        ) : (
          <ul className="list dqueue">
            {submissions.map((item) => {
              const rerun = reruns[item.id];
              const expanded = open === item.id;
              return (
                <li key={item.id} className="dcard" data-status={item.status}>
                  <div className="dhead" onClick={() => setOpen(expanded ? null : item.id)}>
                    <div className="dmain">
                      <h3>
                        {item.title}
                        <span className="tag">{item.language}</span>
                        <span className="tag">Round {item.round}</span>
                        {item.flags.map((flag) => (
                          <span key={flag} className="tag flag">
                            {flag}
                          </span>
                        ))}
                      </h3>
                      <p className="mute small">
                        <b style={{ color: "var(--blue)" }}>{item.crewName}</b> · {item.teamId} · waiting{" "}
                        {waitingSince(item.submittedAt)} · crew claimed {item.claim.passed}/
                        {item.claim.total} · suite {item.cases.length}/{item.caseTotal} cases · hash{" "}
                        <code>{item.codeHash.slice(0, 12)}</code>
                      </p>
                    </div>
                    <span className="mute small">{expanded ? "hide ▴" : "open ▾"}</span>
                  </div>

                  {expanded && (
                    <div className="dbody">
                      <div className="dsplit">
                        <div>
                          <h4>Frozen answer ({item.language})</h4>
                          <pre className="code small">{item.code}</pre>
                        </div>
                        <div>
                          <h4>Worksheet</h4>
                          <pre className="code small">{item.worksheet || "—"}</pre>
                          {item.signature ? (
                            <p className="mute small">
                              Entry: <code>{item.signature}</code>
                            </p>
                          ) : null}
                          {item.contract ? <p className="mute small">{item.contract}</p> : null}
                          <p className="mute small">
                            Seed <code>{item.seed}</code> — this crew&apos;s own case set. Their device
                            claimed {item.claim.passed}/{item.claim.total}; that number is not believed here.
                          </p>
                        </div>
                      </div>

                      <div className="dacts">
                        <button
                          className="btn sm"
                          disabled={busy === item.id || rerun?.running === true}
                          onClick={async () => {
                            setBusy(item.id);
                            setReruns((prev) => ({
                              ...prev,
                              [item.id]: {
                                running: true,
                                passed: 0,
                                total: 0,
                                results: [],
                                hashMatches: true,
                                ranHash: "",
                              },
                            }));
                            const verdict = await grade({
                              language: item.language,
                              code: item.code,
                              entryPoint: item.entryPoint,
                              cases: item.cases,
                              seed: item.seed,
                            });
                            const ranHash = await codeHash(item.code);
                            setReruns((prev) => ({
                              ...prev,
                              [item.id]: {
                                running: false,
                                passed: verdict.passed,
                                total: verdict.total,
                                results: verdict.results,
                                hashMatches: ranHash === item.codeHash,
                                ranHash,
                                ...(verdict.error ? { error: verdict.error } : {}),
                              },
                            }));
                            setBusy(null);
                          }}
                        >
                          {rerun?.running ? "Re-running…" : "Verify on this device"}
                        </button>
                        {rerun && !rerun.running ? (
                          <span className={rerun.hashMatches ? "note ok" : "note err"}>
                            {rerun.hashMatches
                              ? `Re-ran here: ${rerun.passed}/${rerun.total} passing.`
                              : `CODE HASH MISMATCH — the record says ${item.codeHash.slice(0, 12)}, this snapshot hashes ${rerun.ranHash.slice(0, 12)}. Awarding is blocked.`}
                          </span>
                        ) : null}
                      </div>

                      {rerun && !rerun.running && rerun.results.length > 0 ? (
                        <ul className="dcases">
                          {rerun.results.map((result, index) => (
                            <li key={`${result.label}-${index}`} data-verdict={result.verdict}>
                              <span className={`dv v-${result.verdict}`}>{VERDICT_LABEL[result.verdict]}</span>
                              <b>{result.label}</b>
                              {result.detail === "visible" ? (
                                <span className="mute small">
                                  expected <code>{result.expected}</code> · got{" "}
                                  <code>{result.actual ?? result.error ?? ""}</code>
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {rerun?.error ? <p className="note err">{rerun.error}</p> : null}

                      <div className="drow">
                        <input
                          className="dnote"
                          placeholder="Note for the crew (shown on their target page)"
                          value={note[item.id] ?? ""}
                          onChange={(event) => setNote({ ...note, [item.id]: event.target.value })}
                        />
                        <button
                          className="btn green sm"
                          disabled={!rerun || rerun.running || !rerun.hashMatches || busy === item.id}
                          onClick={() =>
                            ask({
                              title: "Verify and pay this target?",
                              body: `Pays ${item.crewName} this target's own points and cash, exactly once. The crew's claimed result is ignored — this device's re-run is what counts.`,
                              cta: "Verify and pay",
                              tone: "green",
                              onYes: async () => {
                                setBusy(item.id);
                                await run(verifySubmissionAction, {
                                  submissionId: item.id,
                                  verdict: "verified",
                                  note: note[item.id] ?? "",
                                  device: deviceName(),
                                  codeHash: rerun?.ranHash ?? "",
                                  passed: String(rerun?.passed ?? 0),
                                  total: String(rerun?.total ?? 0),
                                  crew: item.crewName,
                                  title: item.title,
                                });
                                setBusy(null);
                                router.refresh();
                              },
                            })
                          }
                        >
                          Verify &amp; pay
                        </button>
                        <button
                          className="btn ghost sm"
                          disabled={busy === item.id}
                          onClick={async () => {
                            await run(unlockTargetAction, {
                              teamId: item.teamId,
                              allotmentId: item.allotmentId,
                            });
                            router.refresh();
                          }}
                        >
                          Unlock for the crew
                        </button>
                      </div>

                      <div className="drow">
                        <input
                          className="dreason"
                          placeholder="Override reason (required, audit log)"
                          value={reason[item.id] ?? ""}
                          onChange={(event) => setReason({ ...reason, [item.id]: event.target.value })}
                        />
                        <button
                          className="btn ghost sm"
                          disabled={busy === item.id || (reason[item.id] ?? "").trim().length < 8}
                          onClick={async () => {
                            await run(overrideSubmissionAction, {
                              submissionId: item.id,
                              verdict: "verified",
                              reason: reason[item.id] ?? "",
                            });
                            router.refresh();
                          }}
                        >
                          Override → verified
                        </button>
                        <button
                          className="btn ghost sm"
                          disabled={busy === item.id || (reason[item.id] ?? "").trim().length < 8}
                          onClick={async () => {
                            await run(overrideSubmissionAction, {
                              submissionId: item.id,
                              verdict: "rejected",
                              reason: reason[item.id] ?? "",
                            });
                            router.refresh();
                          }}
                        >
                          Override → rejected
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="Volunteer calls"
        sub="Raised when a crew presses “We're done”. Calling costs a crew nothing — an incomplete call simply has nothing to award."
        accent="blue"
        flush={calls.length > 0}
      >
        {calls.length === 0 ? (
          <Empty title="No calls">No crew has called a volunteer yet.</Empty>
        ) : (
          <ul className="list dqueue">
            {calls.map((call) => {
              const ids = call.submissions.map((s) => s.id);
              const items = submissions.filter((s) => ids.includes(s.id));
              return (
                <li key={call.id} className="dcard call">
                  <div className="dmain">
                    <h3>
                      {call.crewName}
                      <span className="tag">Round {call.round}</span>
                      <span className="tag">{call.submissions.length} submitted</span>
                    </h3>
                    <p className="mute small">
                      called {waitingSince(call.calledAt)} ago · speed bonus right now{" "}
                      <b>+{call.bonusPreview.bonus} pts</b> ({call.bonusPreview.pool} pool −{" "}
                      {call.bonusPreview.decay}/min × {call.bonusPreview.minutes} min, floor{" "}
                      {call.bonusPreview.floor})
                    </p>
                    <ul className="csub">
                      {call.submissions.map((sub) => (
                        <li key={sub.id} data-status={sub.status}>
                          <span
                            className={`dv v-${sub.status === "verified" ? "pass" : sub.status === "rejected" ? "fail" : "pend"}`}
                          >
                            {sub.status}
                          </span>
                          {sub.title}{" "}
                          <span className="mute small">
                            claimed {sub.claim.passed}/{sub.claim.total}
                          </span>
                        </li>
                      ))}
                      {call.submissions.length === 0 ? (
                        <li className="mute small">Nothing submitted for this round yet — awarding will wait.</li>
                      ) : null}
                    </ul>
                  </div>
                  <div className="dacts">
                    <button
                      className="btn sm"
                      disabled={items.length === 0 || busy === call.id}
                      onClick={() =>
                        ask({
                          title: `Re-run ${items.length} answer(s) on this device and verify them?`,
                          body: "Runs each frozen answer against that crew's own suite here. Anything whose code hash no longer matches is reported and NOT awarded.",
                          cta: "Re-run and verify all",
                          tone: "green",
                          onYes: async () => {
                            setBusy(call.id);
                            const { runs, blocked } = await rerunBatch(items);
                            const result = await run(bulkVerifyAction, {
                              submissionIds: items.map((item) => item.id),
                              runs: JSON.stringify(runs),
                            });
                            if (blocked.length > 0) {
                              toast(`${blocked.length} blocked by a code hash mismatch: ${blocked[0]}`, "err");
                            }
                            void result;
                            setBusy(null);
                            router.refresh();
                          },
                        })
                      }
                    >
                      Verify all on this device
                    </button>
                    <button
                      className="btn green sm"
                      disabled={busy === call.id}
                      onClick={() =>
                        ask({
                          title: `Award the round bonus (+${call.bonusPreview.bonus} pts)?`,
                          body: "Only pays when every technical target this crew was dealt this round has been verified. Pays exactly once — a second press tells you it was already awarded.",
                          cta: "Award bonus",
                          tone: "green",
                          onYes: async () => {
                            setBusy(call.id);
                            await run(awardRoundBonusAction, {
                              callId: call.id,
                              crew: call.crewName,
                              round: String(call.round),
                            });
                            setBusy(null);
                            router.refresh();
                          },
                        })
                      }
                    >
                      Award speed bonus
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
