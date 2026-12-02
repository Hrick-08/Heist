/*
 * Serialisable view models for the grading desk.
 *
 * Kept out of lib/submissions.ts (which is `server-only`) so the desk screen can
 * import them into a client component.
 */

import type { Claim, Language } from "./grader/types";
import type { CaseResult } from "./grader/types";

export type { CaseResult };

export interface DeskSubmission {
  id: string;
  teamId: string;
  crewName: string;
  taskId: string;
  /** teamTasks._id — what gets marked complete when the volunteer is happy. */
  allotmentId: string;
  title: string;
  signature: string;
  contract: string;
  worksheet: string;
  entryPoint: string;
  /** The suite to reproduce: buildCases(task.casePool, seed). */
  cases: import("./grader/types").TestCase[];
  round: number;
  language: Language;
  code: string;
  codeHash: string;
  seed: string;
  caseCount: number;
  /** Whole pool size, so the desk can see the suite is only a subset of it. */
  caseTotal: number;
  claim: Claim;
  status: "claimed" | "verified" | "rejected";
  flags: string[];
  notes: string;
  submittedAt: string;
  verifiedBy: string | null;
  verifyRuns: { device: string; codeHash: string; passed: number; total: number; at: string }[];
}

export interface DeskBonusPreview {
  bonus: number;
  pool: number;
  floor: number;
  decay: number;
  minutes: number;
  live: boolean;
}

export interface DeskCall {
  id: string;
  teamId: string;
  crewName: string;
  round: number;
  calledAt: string;
  status: "pending" | "awarded" | "closed";
  bonus: number;
  bonusPreview: DeskBonusPreview;
  submissions: { id: string; title: string; status: "claimed" | "verified" | "rejected"; claim: Claim }[];
}

export interface DeskQueue {
  submissions: DeskSubmission[];
  calls: DeskCall[];
}
