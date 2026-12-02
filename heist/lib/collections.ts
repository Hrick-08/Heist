import "server-only";

import type { Collection } from "mongodb";

import { getDb } from "./db";
import type {
  ApprovalRequest,
  DexterMission,
  Draft,
  EventState,
  Registration,
  RoundCall,
  RollbackRecord,
  Submission,
  Task,
  Team,
  TeamTask,
} from "./types";

export interface AdminUser {
  _id?: unknown;
  username: string;
  passwordHash: string;
  name: string;
  createdAt: Date;
}

export async function teamsCol(): Promise<Collection<Team>> {
  return (await getDb()).collection<Team>("teams");
}

export async function tasksCol(): Promise<Collection<Task>> {
  return (await getDb()).collection<Task>("tasks");
}

export async function teamTasksCol(): Promise<Collection<TeamTask>> {
  return (await getDb()).collection<TeamTask>("teamTasks");
}

export async function missionsCol(): Promise<Collection<DexterMission>> {
  return (await getDb()).collection<DexterMission>("dexterMissions");
}

export async function adminsCol(): Promise<Collection<AdminUser>> {
  return (await getDb()).collection<AdminUser>("admins");
}

export interface AuditEntry {
  _id?: unknown;
  actor: string;
  action: string;
  teamId: string;
  detail: string;
  at: Date;
}

export async function auditCol(): Promise<Collection<AuditEntry>> {
  return (await getDb()).collection<AuditEntry>("auditLog");
}

export async function stateCol(): Promise<Collection<EventState>> {
  return (await getDb()).collection<EventState>("eventState");
}

export async function approvalsCol(): Promise<Collection<ApprovalRequest>> {
  return (await getDb()).collection<ApprovalRequest>("approvals");
}

/** Undo stack of full-game snapshots, one per reversible operator action. */
export async function rollbacksCol(): Promise<Collection<RollbackRecord>> {
  return (await getDb()).collection<RollbackRecord>("rollbacks");
}

/** Pre-event crew sign-ups, waiting to be picked and turned into real teams. */
export async function registrationsCol(): Promise<Collection<Registration>> {
  return (await getDb()).collection<Registration>("registrations");
}

/**
 * Frozen answers. Records a claim and a verification, never a score: points and
 * cash still move through `markTaskComplete()` when the desk verifies a target.
 */
export async function submissionsCol(): Promise<Collection<Submission>> {
  return (await getDb()).collection<Submission>("submissions");
}

/** One "we're done — call a volunteer" per crew per round. Carries only the bonus. */
export async function roundCallsCol(): Promise<Collection<RoundCall>> {
  return (await getDb()).collection<RoundCall>("roundCalls");
}

/** Unsent editor content. Nothing here is score-related. */
export async function draftsCol(): Promise<Collection<Draft>> {
  return (await getDb()).collection<Draft>("drafts");
}
