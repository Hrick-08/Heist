"use server";

import { revalidatePath } from "next/cache";

import {
  purchaseHint,
  removeWanted,
  requestApproval,
  unlockEndgame,
} from "@/lib/game";
import { requireTeam } from "@/lib/session";
import { openRoundCall, saveDraft, submitTarget } from "@/lib/submissions";
import type { Claim, Language } from "@/lib/grader/types";

export interface TeamActionResult {
  ok: boolean;
  message: string;
}

export async function buyHintAction(
  _prev: TeamActionResult,
  formData: FormData,
): Promise<TeamActionResult> {
  const { team } = await requireTeam();
  const teamTaskId = String(formData.get("teamTaskId") ?? "");
  const result = await purchaseHint(team.teamId, teamTaskId);
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  return result;
}

export async function removeWantedAction(
  _prev: TeamActionResult,
  _formData: FormData,
): Promise<TeamActionResult> {
  const { team } = await requireTeam();
  const result = await removeWanted(team.teamId);
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  return result;
}

export async function unlockEndgameAction(
  _prev: TeamActionResult,
  _formData: FormData,
): Promise<TeamActionResult> {
  const { team } = await requireTeam();
  const result = await unlockEndgame(team.teamId);
  revalidatePath("/dashboard");
  revalidatePath("/endgame");
  revalidatePath("/tasks");
  return result;
}

/**
 * A crew asks the control room to sign off a task or a Dexter mission.
 */
export async function requestApprovalAction(
  _prev: TeamActionResult,
  formData: FormData,
): Promise<TeamActionResult> {
  const { team } = await requireTeam();
  const kind = String(formData.get("kind") ?? "target");
  const refId = String(formData.get("refId") ?? "");
  const note = String(formData.get("note") ?? "");
  const result = await requestApproval(
    kind === "dexter" ? "dexter" : "target",
    team.teamId,
    refId,
    note,
  );
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  return result;
}

/* ------------------------------------------------------------------ */
/* In-browser grading: drafts, submissions and the round call          */
/* ------------------------------------------------------------------ */

/*
 * Nothing in this section changes a score.
 *
 * `submitTargetAction` stores what the crew's device reported as a CLAIM, marked
 * unverified: scores move only when a volunteer re-runs the same suite on their
 * own device and an operator records the verdict. `openRoundCallAction` records a
 * completion time — there is no penalty for calling, and no code path here that
 * can subtract anything.
 *
 * The test that proves it: fabricate a submission with every case "passing"
 * (curl the action, or edit the claim in DevTools), then look at the leaderboard.
 * Nothing moves until a control-room verify happens.
 */

const LANGUAGES: Language[] = ["javascript", "python", "sql"];

function language(value: unknown): Language {
  const text = String(value ?? "");
  return (LANGUAGES as string[]).includes(text) ? (text as Language) : "javascript";
}

/** Debounced editor autosave. Nothing score-related, never a result. */
export async function saveDraftAction(input: {
  allotmentId: string;
  taskId: string;
  language: Language;
  code: string;
}): Promise<TeamActionResult> {
  const { team } = await requireTeam();
  const result = await saveDraft({
    teamId: team.teamId,
    allotmentId: String(input.allotmentId ?? ""),
    taskId: String(input.taskId ?? ""),
    language: language(input.language),
    code: typeof input.code === "string" ? input.code : "",
  });
  return result;
}

/** Freeze an answer and file the crew's own (unverified) result. */
export async function submitTargetAction(input: {
  allotmentId: string;
  taskId: string;
  language: Language;
  code: string;
  seed: string;
  claim: Claim;
  flags: string[];
}): Promise<TeamActionResult> {
  const { team } = await requireTeam();
  const claim = input.claim && typeof input.claim === "object" ? input.claim : { passed: 0, total: 0, runtimeMs: 0, results: [] };
  const result = await submitTarget({
    teamId: team.teamId,
    allotmentId: String(input.allotmentId ?? ""),
    language: language(input.language),
    code: typeof input.code === "string" ? input.code.slice(0, 200_000) : "",
    codeHash: await codeHashOf(typeof input.code === "string" ? input.code : ""),
    seed: String(input.seed ?? "").slice(0, 80),
    claim,
    flags: Array.isArray(input.flags) ? input.flags.map((f) => String(f).slice(0, 40)) : [],
  });
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  return result;
}

/**
 * "We're done — call a volunteer." Allowed with anything submitted or nothing
 * submitted: a call with failing targets simply has nothing to award.
 */
export async function openRoundCallAction(): Promise<TeamActionResult> {
  const { team } = await requireTeam();
  const result = await openRoundCall(team.teamId, team.round);
  revalidatePath("/dashboard");
  return result;
}

async function codeHashOf(code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
