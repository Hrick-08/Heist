import "server-only";

import { ObjectId } from "mongodb";

import { draftsCol, roundCallsCol, submissionsCol, tasksCol, teamTasksCol, teamsCol } from "./collections";
import {
  adjustTeamScore,
  getEventState,
  logAudit,
  markTaskComplete,
} from "./game";
import { peekBurst, recordBurst } from "./ratelimit";
import type {
  Claim,
  Draft,
  EventState,
  Language,
  RoundCall,
  Submission,
  Task,
  TeamTask,
} from "./types";
import { dealSeed } from "./dealing";
import { buildCases } from "./grader";
import type { TestCase } from "./grader/types";

/*
 * Submissions, round calls and the speed bonus.
 *
 * The rules this file exists to enforce:
 *
 *   - A crew's result is a CLAIM. Nothing in here changes a score. Scores move
 *     only through a control-room verify, which pays the target once via
 *     `markTaskComplete()` — the same path the physical station games use.
 *   - Pressing "We're done" can never cost anything. An incomplete call simply
 *     has nothing to award.
 *   - The resubmit cooldown is a cooldown. Never a penalty, never a deduction.
 */

export interface ActionResult {
  ok: boolean;
  message: string;
}

const RESUBMIT_STORM = 6;

function cooldownSeconds(state: EventState): number {
  const value = state.resubmitCooldownSeconds ?? 60;
  return Number.isFinite(value) && value >= 0 ? value : 60;
}

export function autoGradingOn(state: EventState): boolean {
  return state.autoGradingEnabled !== false;
}

/* ------------------------------------------------------------------ */
/* Seeds and drafts                                                    */
/* ------------------------------------------------------------------ */

/** The suite seed for one allotment. Derived, so every device agrees on it. */
export function seedFor(allotment: TeamTask): string {
  return allotment.seed ?? dealSeed(allotment.teamId, String(allotment.taskId), allotment.round);
}

export async function getDraft(
  teamId: string,
  allotmentId: string,
): Promise<Draft | null> {
  if (!ObjectId.isValid(allotmentId)) return null;
  const col = await draftsCol();
  return col.findOne({ teamId, allotmentId: new ObjectId(allotmentId) });
}

export async function saveDraft(input: {
  teamId: string;
  allotmentId: string;
  taskId: string;
  language: Language;
  code: string;
}): Promise<ActionResult> {
  if (!ObjectId.isValid(input.allotmentId) || !ObjectId.isValid(input.taskId)) {
    return { ok: false, message: "That target could not be found." };
  }
  const allotment = await (await teamTasksCol()).findOne({
    _id: new ObjectId(input.allotmentId),
    teamId: input.teamId,
  });
  if (!allotment) return { ok: false, message: "That target is not on your board." };

  const col = await draftsCol();
  const code = input.code.slice(0, 200_000);
  await col.updateOne(
    { teamId: input.teamId, allotmentId: new ObjectId(input.allotmentId) },
    {
      $set: {
        teamId: input.teamId,
        taskId: new ObjectId(input.taskId),
        allotmentId: new ObjectId(input.allotmentId),
        language: input.language,
        code,
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  );
  return { ok: true, message: "Draft saved." };
}

/* ------------------------------------------------------------------ */
/* Submissions                                                         */
/* ------------------------------------------------------------------ */

export interface SubmitInput {
  teamId: string;
  allotmentId: string;
  language: Language;
  code: string;
  codeHash: string;
  seed: string;
  claim: Claim;
  flags: string[];
}

/** A crew freezes an answer and files their own result. Unverified by definition. */
export async function submitTarget(input: SubmitInput): Promise<ActionResult> {
  const state = await getEventState();
  if (state.eventEnded) return { ok: false, message: "The event has ended. Scores are locked." };
  if (!state.eventLive) return { ok: false, message: "The event is paused. Try again in a moment." };
  if (!autoGradingOn(state)) {
    return { ok: false, message: "Automatic grading is switched off — take your answer to the desk." };
  }
  if (!ObjectId.isValid(input.allotmentId)) return { ok: false, message: "That target could not be found." };

  const allotmentId = new ObjectId(input.allotmentId);
  const tt = await teamTasksCol();
  const allotment = await tt.findOne({ _id: allotmentId, teamId: input.teamId });
  if (!allotment) return { ok: false, message: "That target is not on your board." };
  if (allotment.status === "completed") {
    return { ok: false, message: "The desk already signed this target off." };
  }

  const pool = await tasksCol();
  const task = await pool.findOne({ _id: allotment.taskId });
  if (!task) return { ok: false, message: "Target missing from the pool." };
  if (task.gradingMode === "manual" || !task.casePool || task.casePool.length === 0) {
    return { ok: false, message: "This target is signed off at the desk, not by the browser." };
  }
  const allowed = task.languages && task.languages.length > 0 ? task.languages : [input.language];
  if (!allowed.includes(input.language)) {
    return {
      ok: false,
      message: `${input.language} cannot be graded for this target. Allowed: ${allowed.join(", ")}.`,
    };
  }

  const col = await submissionsCol();
  const previous = await col
    .find({ teamId: input.teamId, allotmentId })
    .sort({ submittedAt: -1 })
    .toArray();

  const last = previous[0];
  if (last && last.status === "verified") {
    return { ok: false, message: "A volunteer has already verified this answer." };
  }
  // A rejection unlocks the editor on purpose, so that one is not made to wait.
  const locked = last && last.status !== "rejected";
  if (locked) {
    const waitMs = cooldownSeconds(state) * 1000 - (Date.now() - last.submittedAt.getTime());
    if (waitMs > 0) {
      return {
        ok: false,
        message: `You submitted this target ${Math.ceil(waitMs / 1000)}s ago. The desk reads the frozen answer — try again in ${Math.ceil(waitMs / 1000)}s.`,
      };
    }
  }

  const flags = [...new Set(input.flags.filter((f) => typeof f === "string").slice(0, 8))];
  const burst = await recordBurst("submit", `${input.teamId}:${input.allotmentId}`, 10 * 60 * 1000);
  if (burst > RESUBMIT_STORM) flags.push("resubmit_storm");
  if (input.code.length > 40_000) flags.push("oversized");

  const submission: Submission = {
    teamId: input.teamId,
    taskId: allotment.taskId,
    allotmentId,
    round: allotment.round,
    language: input.language,
    code: input.code.slice(0, 200_000),
    codeHash: input.codeHash,
    seed: input.seed || seedFor(allotment),
    claim: sanitizeClaim(input.claim),
    status: "claimed",
    submittedAt: new Date(),
    verifiedAt: null,
    verifiedBy: null,
    verifyRuns: [],
    flags,
    notes: "",
    unlockedAt: null,
  };
  await col.insertOne(submission);

  // Keep the draft in step so a dead tab restores exactly what was submitted.
  await saveDraft({
    teamId: input.teamId,
    allotmentId: input.allotmentId,
    taskId: String(allotment.taskId),
    language: input.language,
    code: input.code,
  });

  return {
    ok: true,
    message: `Submitted. ${submission.claim.passed}/${submission.claim.total} reported on your device — a volunteer re-runs the same suite before anything is awarded.`,
  };
}

function sanitizeClaim(claim: Claim): Claim {
  const total = Math.max(0, Math.min(200, Math.round(Number(claim?.total) || 0)));
  const passed = Math.max(0, Math.min(total, Math.round(Number(claim?.passed) || 0)));
  return {
    passed,
    total,
    runtimeMs: Math.max(0, Math.min(10 * 60_000, Math.round(Number(claim?.runtimeMs) || 0))),
    results: Array.isArray(claim?.results)
      ? claim.results.slice(0, 200).map((r) => ({
          label: String(r?.label ?? "").slice(0, 120),
          verdict: r?.verdict ?? "fail",
        }))
      : [],
  };
}

/** The crew's current answer for a target: the frozen one if there is one. */
export async function latestSubmissions(teamId: string): Promise<Submission[]> {
  const col = await submissionsCol();
  return col.find({ teamId }).sort({ submittedAt: -1 }).toArray();
}

/** Desk marks an answer rejected so the crew can keep working on it. */
export async function unlockTarget(
  teamId: string,
  allotmentId: string,
  adminName: string,
): Promise<ActionResult> {
  if (!ObjectId.isValid(allotmentId)) return { ok: false, message: "Invalid target." };
  const id = new ObjectId(allotmentId);
  const col = await submissionsCol();
  const latest = await col.findOne({ teamId, allotmentId: id }, { sort: { submittedAt: -1 } });
  if (!latest) return { ok: false, message: "That crew has not submitted this target." };
  await col.updateOne(
    { _id: latest._id },
    { $set: { status: "rejected", unlockedAt: new Date(), verifiedAt: new Date(), verifiedBy: adminName } },
  );
  return { ok: true, message: "Editor unlocked — the crew can fix it and submit again." };
}

/* ------------------------------------------------------------------ */
/* Round calls and the speed bonus                                     */
/* ------------------------------------------------------------------ */

export interface BonusPreview {
  bonus: number;
  pool: number;
  floor: number;
  decay: number;
  minutes: number;
  /** False when the round has no clock yet, so the UI shows "starts when the round opens". */
  live: boolean;
}

/** `max(floor, pool - decay * minutes since the round opened)` — nothing else. */
export function roundBonusPreview(state: EventState, now = new Date()): BonusPreview {
  const pool = state.bonusPool?.[state.currentRound] ?? 50;
  const floor = state.bonusFloor ?? 10;
  const decay = state.bonusDecayPerMinute ?? 1;
  const opened = state.roundOpenedAt ?? null;
  if (!opened) return { bonus: pool, pool, floor, decay, minutes: 0, live: false };
  const minutes = Math.max(0, (now.getTime() - new Date(opened).getTime()) / 60_000);
  const raw = pool - decay * minutes;
  return {
    bonus: Math.max(floor, Math.round(raw)),
    pool,
    floor,
    decay,
    minutes: Math.floor(minutes),
    live: true,
  };
}

/**
 * "We're done — call a volunteer."
 *
 * Deliberately harmless: it records the time and opens a call. Targets that are
 * missing or failing simply leave nothing to award. No penalty exists in this
 * feature, and there is no code path here that can subtract anything.
 */
export async function openRoundCall(
  teamId: string,
  round: number,
): Promise<ActionResult> {
  const state = await getEventState();
  const submissions = await (await submissionsCol())
    .find({ teamId, round })
    .sort({ submittedAt: -1 })
    .toArray();
  const ids = currentPerTarget(submissions).map((s) => String(s._id));

  const col = await roundCallsCol();
  const open = await col.findOne({ teamId, round, status: "pending" });
  if (open) {
    await col.updateOne(
      { _id: open._id },
      { $set: { submissionIds: ids, calledAt: open.calledAt ?? new Date() } },
    );
    return {
      ok: true,
      message: ids.length
        ? `A volunteer has already been called for round ${round}. Nothing was scored.`
        : `You called for round ${round} with nothing submitted — that is fine, nothing is awarded and nothing is lost.`,
    };
  }

  await col.insertOne({
    teamId,
    round,
    status: "pending",
    calledAt: new Date(),
    decidedAt: null,
    decidedBy: null,
    submissionIds: ids,
    bonus: 0,
    notes: "",
  });

  const preview = roundBonusPreview(state);
  return {
    ok: true,
    message: ids.length
      ? `Volunteer called. Round bonus right now is about +${preview.bonus} pts and drops ${preview.decay} pt per minute — a volunteer will confirm your targets at the desk.`
      : `You called with no submitted targets. Nothing was awarded and nothing was taken away.`,
  };
}

/** Newest submission per target, so a re-submission supersedes its earlier attempts. */
function currentPerTarget(submissions: Submission[]): Submission[] {
  const byTarget = new Map<string, Submission>();
  for (const submission of submissions) {
    // Rows come newest-first; keep the first seen per target.
    if (!byTarget.has(String(submission.taskId))) byTarget.set(String(submission.taskId), submission);
  }
  return [...byTarget.values()];
}

export async function callForTeamRound(
  teamId: string,
  round: number,
): Promise<RoundCall | null> {
  const col = await roundCallsCol();
  return col.findOne({ teamId, round }, { sort: { calledAt: -1 } });
}

/**
 * Pay the round bonus. Only when every technical target the crew was dealt for
 * this round has a VERIFIED submission. Idempotent on the call's status, so a
 * double tap cannot pay twice.
 */
export async function awardRoundBonus(
  callId: string,
  adminName: string,
): Promise<ActionResult> {
  if (!ObjectId.isValid(callId)) return { ok: false, message: "That call could not be found." };
  const id = new ObjectId(callId);
  const col = await roundCallsCol();
  const call = await col.findOne({ _id: id });
  if (!call) return { ok: false, message: "That call could not be found." };
  if (call.status === "awarded") {
    return { ok: false, message: `Bonus already awarded (+${call.bonus} pts) at ${call.decidedBy ?? "the desk"}.` };
  }

  const state = await getEventState();
  const ready = await roundIsVerified(call.teamId, call.round);
  if (!ready.ok) return ready;

  const preview = roundBonusPreview(state);

  // Claim the call before paying, so two operators at two desks cannot both award.
  const claimed = await col.findOneAndUpdate(
    { _id: id, status: { $ne: "awarded" } },
    {
      $set: {
        status: "awarded",
        decidedAt: new Date(),
        decidedBy: adminName,
        bonus: preview.bonus,
      },
    },
    { returnDocument: "before" },
  );
  if (!claimed) return { ok: false, message: "That call was awarded a moment ago." };

  await adjustTeamScore(call.teamId, preview.bonus, 0);
  await logAudit(
    adminName,
    "round-bonus",
    call.teamId,
    `Round ${call.round} speed bonus +${preview.bonus} pts (${preview.pool} pool − ${preview.decay}/min × ${preview.minutes} min, floor ${preview.floor}).`,
  );
  return {
    ok: true,
    message: `Speed bonus awarded: +${preview.bonus} pts for round ${call.round}.`,
  };
}

/** Are all of the crew's dealt technical targets verified? */
async function roundIsVerified(teamId: string, round: number): Promise<ActionResult> {
  const tt = await teamTasksCol();
  const allotments = await tt
    .find({ teamId, round, type: "technical", isEndgame: false })
    .toArray();
  if (allotments.length === 0) {
    return { ok: false, message: "That crew had no technical targets in this round." };
  }
  const pool = await tasksCol();
  const tasks = await pool
    .find({ _id: { $in: allotments.map((a) => a.taskId) } })
    .project<Task>({ gradingMode: 1, title: 1 })
    .toArray();
  const auto = new Map(tasks.map((t) => [String(t._id), t.gradingMode !== "manual"]));

  const submissions = await (await submissionsCol())
    .find({ teamId, round })
    .sort({ submittedAt: -1 })
    .toArray();
  const current = currentPerTarget(submissions);
  const verified = new Set(
    current.filter((s) => s.status === "verified").map((s) => String(s.taskId)),
  );
  const missing = allotments
    .filter((a) => auto.get(String(a.taskId)) !== false)
    .filter((a) => !verified.has(String(a.taskId)));
  if (missing.length > 0) {
    return {
      ok: false,
      message: `${missing.length} of ${allotments.length} technical targets are not verified yet — the bonus waits for the last one.`,
    };
  }
  return { ok: true, message: "All targets verified." };
}

/* ------------------------------------------------------------------ */
/* Verification (the only thing that pays)                             */
/* ------------------------------------------------------------------ */

export interface VerifyRun {
  device: string;
  codeHash: string;
  passed: number;
  total: number;
}

/**
 * Record a volunteer's re-run and, with it, the verdict.
 *
 * A hash mismatch is not a warning: the frozen snapshot the volunteer ran is not
 * the code on the record, so nothing is paid.
 */
export async function verifySubmission(input: {
  submissionId: string;
  verdict: "verified" | "rejected";
  adminName: string;
  note: string;
  run?: VerifyRun;
}): Promise<ActionResult> {
  if (!ObjectId.isValid(input.submissionId)) return { ok: false, message: "That submission could not be found." };
  const id = new ObjectId(input.submissionId);
  const col = await submissionsCol();
  const submission = await col.findOne({ _id: id });
  if (!submission) return { ok: false, message: "That submission could not be found." };

  if (input.run) {
    await col.updateOne(
      { _id: id },
      {
        $push: {
          verifyRuns: {
            device: input.run.device.slice(0, 60),
            codeHash: input.run.codeHash,
            passed: Math.max(0, Math.round(input.run.passed)),
            total: Math.max(0, Math.round(input.run.total)),
            at: new Date(),
          },
        } as never,
      },
    );
    if (input.run.codeHash && input.run.codeHash !== submission.codeHash) {
      await col.updateOne(
        { _id: id },
        { $addToSet: { flags: "hash_mismatch" } as never },
      );
      return {
        ok: false,
        message:
          `Code hash mismatch — the re-run was not against the frozen snapshot ` +
          `(recorded ${submission.codeHash.slice(0, 12)}, ran ${input.run.codeHash.slice(0, 12)}). Nothing was awarded.`,
      };
    }
  }

  if (submission.status === "verified" && input.verdict === "verified") {
    return { ok: false, message: "Already verified — the target has been paid once." };
  }

  if (input.verdict === "rejected") {
    await col.updateOne(
      { _id: id },
      {
        $set: {
          status: "rejected",
          verifiedAt: new Date(),
          verifiedBy: input.adminName,
          notes: input.note.slice(0, 600),
          unlockedAt: new Date(),
        },
      },
    );
    await logAudit(input.adminName, "submission-rejected", submission.teamId, `${submission.notes || ""} ${input.note}`.trim());
    return { ok: true, message: "Rejected. The crew's editor is unlocked so they can keep working." };
  }

  // Pay the target through the normal path: points, cash, closes its approval request.
  const paid = await markTaskComplete(submission.teamId, String(submission.allotmentId), input.adminName);
  if (!paid.ok) return paid;

  await col.updateOne(
    { _id: id },
    {
      $set: {
        status: "verified",
        verifiedAt: new Date(),
        verifiedBy: input.adminName,
        notes: input.note.slice(0, 600),
      },
    },
  );
  await logAudit(
    input.adminName,
    "submission-verified",
    submission.teamId,
    `${Math.round(input.run?.passed ?? submission.claim.passed)}/${Math.round(input.run?.total ?? submission.claim.total)} on the verifier's device.`,
  );
  return { ok: true, message: `Verified and paid. ${paid.message}` };
}

/** Arbiter path: the volunteer's run disagrees with reality, reason required. */
export async function overrideSubmission(input: {
  submissionId: string;
  verdict: "verified" | "rejected";
  reason: string;
  adminName: string;
}): Promise<ActionResult> {
  if (input.reason.trim().length < 8) {
    return { ok: false, message: "An override needs a real reason (at least 8 characters)." };
  }
  if (!ObjectId.isValid(input.submissionId)) return { ok: false, message: "That submission could not be found." };
  const id = new ObjectId(input.submissionId);
  const col = await submissionsCol();
  const submission = await col.findOne({ _id: id });
  if (!submission) return { ok: false, message: "That submission could not be found." };

  await col.updateOne({ _id: id }, { $addToSet: { flags: "desk_override" } as never });
  const result = await verifySubmission({
    submissionId: input.submissionId,
    verdict: input.verdict,
    adminName: input.adminName,
    note: `OVERRIDE: ${input.reason.trim()}`,
  });
  if (result.ok) {
    await logAudit(
      input.adminName,
      "submission-override",
      submission.teamId,
      `${input.verdict}: ${input.reason.trim()}`,
    );
  }
  return result;
}

/** The "I checked all five at the desk" one-tap path. */
export async function bulkVerify(input: {
  submissionIds: string[];
  adminName: string;
  runs: Record<string, VerifyRun>;
}): Promise<ActionResult> {
  const results: string[] = [];
  let paid = 0;
  let failed = 0;
  for (const submissionId of input.submissionIds) {
    const run = input.runs[submissionId];
    const result = await verifySubmission({
      submissionId,
      verdict: "verified",
      adminName: input.adminName,
      note: "Bulk verified on the volunteer's device.",
      ...(run ? { run } : {}),
    });
    if (result.ok) paid += 1;
    else {
      failed += 1;
      results.push(result.message);
    }
  }
  return {
    ok: paid > 0,
    message: `Verified ${paid} submission(s)${failed ? `, ${failed} could not be paid: ${results.slice(0, 2).join(" ")}` : ""}.`,
  };
}

/* ------------------------------------------------------------------ */
/* Desk views                                                          */
/* ------------------------------------------------------------------ */

import type { DeskCall, DeskQueue, DeskSubmission } from "./desk-types";

export type { DeskCall, DeskQueue, DeskSubmission };

/**
 * The desk queue: every crew's current answer that still needs a decision,
 * oldest first, plus the calls waiting for a volunteer.
 */
export async function getDeskQueue(): Promise<DeskQueue> {
  const [col, callsCol] = await Promise.all([submissionsCol(), roundCallsCol()]);
  const rows = await col.find({}).sort({ submittedAt: 1 }).toArray();
  const calls = await callsCol.find({ status: "pending" }).sort({ calledAt: 1 }).toArray();
  if (rows.length === 0 && calls.length === 0) return { submissions: [], calls: [] };

  const [teamRows, taskRows, allotments] = await Promise.all([
    teamsCol().then((c) =>
      c
        .find({ teamId: { $in: [...new Set([...rows.map((r) => r.teamId), ...calls.map((c) => c.teamId)])] } })
        .project<{ teamId: string; name: string }>({ teamId: 1, name: 1 })
        .toArray(),
    ),
    tasksCol().then((c) =>
      c
        .find({ _id: { $in: [...new Set(rows.map((r) => r.taskId))] } })
        .toArray(),
    ),
    teamTasksCol().then((c) =>
      c
        .find({ _id: { $in: rows.map((r) => r.allotmentId) } })
        .toArray(),
    ),
  ]);
  const crewName = new Map(teamRows.map((t) => [t.teamId, t.name]));
  const taskById = new Map(taskRows.map((t) => [String(t._id), t]));
  const allotmentById = new Map(allotments.map((a) => [String(a._id), a]));

  // Newest per target wins; older attempts of the same target are history.
  const current = new Map<string, Submission>();
  for (const row of [...rows].sort((a, b) => +b.submittedAt - +a.submittedAt)) {
    const key = `${row.teamId}|${row.allotmentId}`;
    if (!current.has(key)) current.set(key, row);
  }

  const submissions = [...current.values()]
    .filter((row) => {
      const allotment = allotmentById.get(String(row.allotmentId));
      // A completed allotment has been paid; no reason to sit on the desk.
      return allotment?.status !== "completed" || row.status === "claimed";
    })
    .filter((row) => row.status !== "verified")
    .map((row) => {
      const task = taskById.get(String(row.taskId));
      return {
        id: String(row._id),
        teamId: row.teamId,
        crewName: crewName.get(row.teamId) ?? row.teamId,
        taskId: String(row.taskId),
        allotmentId: String(row.allotmentId),
        title: task?.title ?? "Target",
        signature: task?.signature ?? "",
        contract: task?.contract ?? "",
        worksheet: task?.snippet ?? "",
        entryPoint: task?.entryPoint ?? "sql",
        cases: task?.casePool ? buildCases({ casePool: task.casePool }, row.seed) : [],
        caseTotal: task?.casePool?.length ?? 0,
        round: row.round,
        language: row.language,
        code: row.code,
        codeHash: row.codeHash,
        seed: row.seed,
        caseCount: task?.casePool?.length ?? 0,
        claim: row.claim,
        status: row.status,
        flags: row.flags ?? [],
        notes: row.notes,
        submittedAt: row.submittedAt.toISOString(),
        verifiedBy: row.verifiedBy,
        verifyRuns: (row.verifyRuns ?? []).map((r) => ({
          ...r,
          at: new Date(r.at).toISOString(),
        })),
      } satisfies DeskSubmission;
    })
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));

  const state = await getEventState();
  const callViews: DeskCall[] = calls.map((call) => ({
    id: String(call._id),
    teamId: call.teamId,
    crewName: crewName.get(call.teamId) ?? call.teamId,
    round: call.round,
    calledAt: call.calledAt.toISOString(),
    status: call.status,
    bonus: call.bonus,
    bonusPreview: roundBonusPreview(state),
    submissions: (call.submissionIds ?? []).map((id) => {
      const row = rows.find((r) => String(r._id) === id);
      const task = row ? taskById.get(String(row.taskId)) : undefined;
      return {
        id,
        title: task?.title ?? "Target",
        status: row?.status ?? "claimed",
        claim: row?.claim ?? { passed: 0, total: 0, runtimeMs: 0, results: [] },
      };
    }),
  }));

  return { submissions, calls: callViews };
}

/** Counts for the sidebar badge. */
export async function deskCounts(): Promise<{ submissions: number; calls: number }> {
  const [submissions, calls] = await Promise.all([
    submissionsCol().then((c) => c.countDocuments({ status: "claimed" })),
    roundCallsCol().then((c) => c.countDocuments({ status: "pending" })),
  ]);
  return { submissions, calls };
}

/** How many times this crew has submitted anything recently (for the volunteer). */
export async function submitStorm(teamId: string): Promise<number> {
  return peekBurst("submit", `${teamId}:*`);
}
