import type { ObjectId } from "mongodb";

import type { CaseResult, Claim, Language, TestCase } from "./grader/types";

export type TeamStatus =
  | "registered"
  | "selected"
  | "waitlisted"
  | "eliminated"
  | "champion";

export type TaskType = "physical" | "technical";

export type TaskStatus = "pending" | "completed";

export type MissionScope = "all" | "selected";

export interface Member {
  name: string;
  email: string;
  phone: string;
  role: string;
}

export interface Team {
  _id?: ObjectId;
  /** Public team identifier handed out at registration, e.g. "TLH-01". */
  teamId: string;
  name: string;
  /** Leader's email — this is the login id. */
  email: string;
  /** Stored in plain text so control can read it out and email it to the crew. */
  passcode: string;
  passwordHash: string;
  leader: Member & { photo: string };
  members: Member[];
  /** `registered` means credentials exist but the crew has NOT entered the heist yet. */
  status: TeamStatus;
  points: number;
  money: number;
  wanted: boolean;
  wantedAt: Date | null;
  /** Round the team is currently competing in (1..4). */
  round: number;
  eliminatedInRound: number | null;
  finalPoints: number | null;
  hintsUsed: number;
  endgameUnlocked: boolean;
  /** Dexter mission ids already completed by this team. */
  dexterCompleted: string[];
  /** Sessions issued before this moment are rejected (passcode reset or removed from the heist). */
  passwordChangedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface Task {
  _id?: ObjectId;
  title: string;
  description: string;
  type: TaskType;
  round: number;
  points: number;
  money: number;
  /** Hint text revealed when the team pays `hintCost`. */
  hint: string;
  hintCost: number;
  /**
   * Shared technical tiers are the published shortlist: every crew runs one,
   * dealt round-robin. A technical target without this flag keeps the older
   * one-crew-each rule, where no task is ever handed to two crews in a round.
   */
  shared?: boolean;
  /** Code or test data the crew works on, shown as a monospace block. */
  snippet?: string;
  /*
   * Grading. Every field is optional, so a target written before the in-browser
   * grader exists keeps working and is simply signed off at the desk.
   *
   * `casePool` is delivered to the crew's browser. It is hidden from the UI,
   * not from the device — see the note at the top of lib/grader/types.ts.
   */
  languages?: Language[];
  /** Harness entry point, e.g. "twoSum". Ignored for SQL. */
  entryPoint?: string;
  /** Shown above the editor: twoSum(nums: number[], target: number): number[] */
  signature?: string;
  /** Pre-filled editor content for the default language. */
  starterCode?: string;
  /** Pre-filled editor content per language, so switching does not hand over the wrong syntax. */
  starters?: Partial<Record<Language, string>>;
  /** One or two lines on the answer convention, shown beside the editor. */
  contract?: string;
  /** Every case, visible and extra. The crew's suite is built from this by seed. */
  casePool?: TestCase[];
  /** 'auto' = run in the browser; 'manual' = desk signs it off (the old flow). */
  gradingMode?: "auto" | "manual";
  /** SQL only: schema + sample rows every case is seeded from. */
  sqlSetup?: string;
  /** Endgame tasks are only allotted when a team unlocks the final heist. */
  isEndgame: boolean;
  active: boolean;
  /*
   * Optional extras shown on the player's task page. They are read-only on the
   * player side and optional, so existing tasks and the admin forms keep
   * working without any database change.
   */
  station?: string;
  minutes?: number;
  materials?: string[];
  judging?: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface TeamTask {
  _id?: ObjectId;
  teamId: string;
  taskId: ObjectId;
  /**
   * Per-crew case seed, dealt with the target. Same seed -> same suite, so the
   * volunteer's re-run is comparable and nobody's answer is another crew's.
   */
  seed?: string;
  round: number;
  type: TaskType;
  status: TaskStatus;
  points: number;
  money: number;
  hintPurchased: boolean;
  isEndgame: boolean;
  completedAt: Date | null;
  completedBy: string | null;
  createdAt: Date;
}

export interface DexterMission {
  _id?: ObjectId;
  title: string;
  description: string;
  round: number;
  difficulty: "easy" | "medium" | "hard";
  points: number;
  money: number;
  scope: MissionScope;
  /** Team ids the mission is targeted at when scope is "selected". */
  teamIds: string[];
  active: boolean;
  /** How many teams have completed this mission. */
  completions: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventState {
  _id: "state";
  currentRound: number;
  totalRounds: number;
  maxTeams: number;
  physicalPerRound: number;
  technicalPerRound: number;
  hintCostMultiplier: number;
  wantedRemovalCost: number;
  endgameCost: number;
  eventLive: boolean;
  eventEnded: boolean;
  championTeamId: string | null;
  /** Public switch: while true the site shows crew sign-up instead of team login. */
  registrationOpen: boolean;
  /** Team login switch. Missing (older databases) counts as open; only an explicit false closes it. */
  teamLoginOpen?: boolean;
  /** Team sessions issued before this moment are rejected (set when team login is turned off). */
  teamSessionsValidFrom?: Date;
  /*
   * In-browser grading. Behaviour lives here rather than in env so the desk can
   * retune it mid-event without a rebuild.
   */
  /** Technical targets dealt to each crew in a round. */
  technicalTargetsPerCrew?: number;
  /** False = the event runs entirely through the old desk/approvals flow. */
  autoGradingEnabled?: boolean;
  /** Maximum speed bonus per tier, before decay. */
  bonusPool?: Record<number, number>;
  /** Points the round bonus loses per minute after the round opened. */
  bonusDecayPerMinute?: number;
  /** The bonus never drops below this. */
  bonusFloor?: number;
  /** Calm-down between two submissions of the same target. Cooldown, never penalty. */
  resubmitCooldownSeconds?: number;
  /** Stamped when a round's targets are dealt; the speed-bonus clock starts here. */
  roundOpenedAt?: Date | null;
  updatedAt: Date;
}

/* ------------------------------------------------------------------ */
/* In-browser grading: what a crew claims, what a volunteer verifies   */
/* ------------------------------------------------------------------ */

export type SubmissionStatus = "claimed" | "verified" | "rejected";

/**
 * One frozen answer for one target. `claim` is what the crew's device reported
 * and is NEVER trusted: scores move only when a volunteer re-runs the suite on
 * their own device and an operator records the verdict.
 */
export interface Submission {
  _id?: ObjectId;
  teamId: string;
  /** tasks._id */
  taskId: ObjectId;
  /** teamTasks._id — the allotment this answer belongs to. */
  allotmentId: ObjectId;
  round: number;
  language: Language;
  code: string;
  codeHash: string;
  seed: string;
  claim: Claim;
  status: SubmissionStatus;
  submittedAt: Date;
  verifiedAt: Date | null;
  verifiedBy: string | null;
  /** Every device that re-ran the snapshot, with what it saw. */
  verifyRuns: {
    device: string;
    codeHash: string;
    passed: number;
    total: number;
    at: Date;
  }[];
  /** paste-anomaly, oversized, re-submit storm, … */
  flags: string[];
  notes: string;
  /** Set when the desk rejects an answer so the crew's editor unlocks. */
  unlockedAt: Date | null;
}

/**
 * A crew's "we're done" call. It carries only the speed bonus: an incomplete or
 * failing round simply has nothing to award, so pressing it can never hurt.
 */
export interface RoundCall {
  _id?: ObjectId;
  teamId: string;
  round: number;
  status: "pending" | "awarded" | "closed";
  calledAt: Date;
  decidedAt: Date | null;
  decidedBy: string | null;
  submissionIds: string[];
  bonus: number;
  notes: string;
}

/** A crew's unsent work, so a dead tab does not lose it. Nothing score-related. */
export interface Draft {
  _id?: ObjectId;
  teamId: string;
  taskId: ObjectId;
  allotmentId: ObjectId;
  language: Language;
  code: string;
  updatedAt: Date;
}

/* ------------------------------------------------------------------ */
/* Pre-event crew sign-ups (the public /register form)                */
/* ------------------------------------------------------------------ */

export type RegistrationStatus = "pending" | "selected";

export interface Registration {
  _id?: ObjectId;
  crewName: string;
  leader: Member;
  /** Data URL, stored separately from the rest of the record so lists stay light. */
  leaderPhoto: string;
  /** 2 to 4 crew mates beside the leader (crew size is leader + 3, +1 optional). */
  members: Member[];
  status: RegistrationStatus;
  /** Set once an admin turns this sign-up into a real crew. */
  teamId: string | null;
  createdAt: Date;
}

/** Serializable projection of a sign-up, safe to pass into client components. */
export interface RegistrationRow {
  id: string;
  crewName: string;
  leaderName: string;
  leaderEmail: string;
  leaderPhone: string;
  hasPhoto: boolean;
  membersCount: number;
  status: RegistrationStatus;
  teamId: string | null;
  createdAt: Date;
}

export interface SessionPayload {
  role: "team" | "admin";
  /** Team id for team sessions, admin id for admin sessions. */
  sub: string;
  name: string;
  /** Issued-at, in seconds. */
  iat?: number;
}

export interface AuthState {
  error?: string;
  success?: string;
}

export interface TeamWithTasks extends Team {
  tasks: TeamTask[];
}

/** What a crew is asking the desk to approve. */
export type ApprovalKind = "target" | "dexter";

export type { CaseResult, Claim, Language, TestCase };

export interface ApprovalRequest {
  _id?: ObjectId;
  /** "target" for a task allotment, "dexter" for a Dexter mission. */
  kind: ApprovalKind;
  /** teamTasks._id for a task, dexterMissions._id for a Dexter mission. */
  refId: ObjectId;
  teamId: string;
  status: "pending" | "approved" | "dismissed";
  /** Optional note the crew left for the desk. */
  note: string;
  requestedAt: Date;
  resolvedAt: Date | null;
  resolvedBy: string | null;
}

/** A pending request joined with the crew and the task/mission it refers to.
 *  Plain and serialisable so it can cross the server/client boundary. */
export interface ApprovalView {
  id: string;
  kind: ApprovalKind;
  /** teamTasks id for a task, dexterMissions id for a Dexter mission. */
  refId: string;
  teamId: string;
  crewName: string;
  title: string;
  description: string;
  points: number;
  money: number;
  round: number;
  kindLabel: string;
  note: string;
  status: "pending" | "approved" | "dismissed";
  requestedAt: Date;
  resolvedAt: Date | null;
  resolvedBy: string | null;
}

/** Serializable projection of a team, safe to pass into client components. */
/** Serializable projection of a task, safe to pass into client components. */
export interface TaskRow {
  id: string;
  title: string;
  description: string;
  type: TaskType;
  round: number;
  points: number;
  money: number;
  hint: string;
  hintCost: number;
  shared: boolean;
  snippet: string;
  isEndgame: boolean;
  active: boolean;
  /** How this target is signed off, and with what. */
  gradingMode: "auto" | "manual";
  languages: Language[];
  entryPoint: string;
  signature: string;
  caseCount: number;
}

/** Serializable projection of a Dexter mission. */
export interface MissionRow {
  id: string;
  title: string;
  description: string;
  round: number;
  difficulty: "easy" | "medium" | "hard";
  points: number;
  money: number;
  scope: MissionScope;
  teamIds: string[];
  active: boolean;
  completions: number;
}

export interface TeamRow {
  teamId: string;
  name: string;
  email: string;
  leaderName: string;
  status: TeamStatus;
  points: number;
  money: number;
  wanted: boolean;
  round: number;
  membersCount: number;
  eliminatedInRound: number | null;
  createdAt: Date;
  /** True when the leader has a photo on file (served from /api/photo/[teamId]). */
  hasPhoto: boolean;
  finalPoints: number | null;
}

export interface LeaderboardRow {
  rank: number;
  teamId: string;
  name: string;
  points: number;
  completed: number;
  status: TeamStatus;
  isWanted: boolean;
}

/* ------------------------------------------------------------------ */
/* Player UI view models (read-only projections, no new collections)    */
/* ------------------------------------------------------------------ */

/** One line of the cash history sheet. Positive = cash in, negative = out. */
export interface LedgerEntry {
  label: string;
  /** Empty when the original action left no timestamp behind. */
  time: string;
  amount: number;
}

/** A task allotment as the player sees it. Safe to pass to client components. */
export interface PlayerTask {
  /** teamTasks._id */
  id: string;
  title: string;
  description: string;
  type: TaskType;
  round: number;
  points: number;
  money: number;
  status: TaskStatus;
  isEndgame: boolean;
  /** What the clue costs this crew right now (base price x event multiplier). */
  clueCost: number;
  hintPurchased: boolean;
  /** Only filled after the clue has been bought. */
  hint: string;
  /** True while a sign-off request is waiting at the desk. */
  requested: boolean;
  completedLabel: string;
  completedBy: string | null;
  station: string;
  minutes: number | null;
  materials: string[];
  judging: string[];
  /** Code or test data for the target, empty when the task is all prose. */
  snippet: string;
  /*
   * In-browser grading view. `null` when the target is signed off at the desk.
   */
  grading: PlayerGrading | null;
}

/** Everything the editor screen needs, plus the crew's own state on this target. */
export interface PlayerGrading {
  /** tasks._id — what the draft and the submission are filed against. */
  taskId: string;
  languages: Language[];
  entryPoint: string;
  signature: string;
  contract: string;
  starterCode: string;
  starters?: Partial<Record<Language, string>>;
  mode: "auto" | "manual";
  /** Per-crew seed handed out by the server. The volunteer re-runs with the same one. */
  seed: string;
  /** How many cases this crew will run (visible + seed-picked extras). */
  caseCount: number;
  /** How many of them print expected + actual. */
  visibleCount: number;
  /** This crew's suite (buildCases(task.casePool, seed)) — the volunteer re-derives the same list. */
  cases: TestCase[];
  draft: string;
  draftLanguage: Language | null;
  /** The crew's own last local result, restored from their draft record. */
  lastResult: { passed: number; total: number; at: string } | null;
  submitted: boolean;
  submissionStatus: SubmissionStatus | null;
  claimed: { passed: number; total: number } | null;
  /** Seconds before another submission of this target is accepted. */
  cooldownSeconds: number;
  /** True when every one of this crew's auto-graded targets has been submitted. */
  crewAllSubmitted: boolean;
  rejections: number;
  deskNote: string;
}

/** A leaderboard row enriched for the Ranks tab. */
export interface RankedCrew extends LeaderboardRow {
  leaderName: string;
  membersCount: number;
  wantedSince: string;
  /** Police stars, 0 when not wanted. */
  stars: number;
  hasPhoto: boolean;
  bounty: number;
}

/** Compact picture of a crew's situation, diffed in the browser to raise notifications. */
export interface NotifySnap {
  rank: number;
  round: number;
  totalRounds: number;
  wanted: boolean;
  endgameUnlocked: boolean;
  status: TeamStatus;
  tasks: {
    id: string;
    title: string;
    points: number;
    money: number;
    done: boolean;
    requested: boolean;
    clue: boolean;
    endgame: boolean;
  }[];
  dexter: {
    id: string;
    title: string;
    points: number;
    money: number;
    done: boolean;
    requested: boolean;
  }[];
}

/** Operator actions we keep a restore point for, so a mispress can be undone. */
export type RollbackKind =
  | "round"
  | "champion"
  | "mission"
  | "approval"
  | "pool"
  | "submit";

/** Every collection an operator action can mutate, captured verbatim before it runs.
 *  Holding the whole picture keeps a restore exact — points, eliminations, task
 *  allotments and approval queues all go back to the same instant. */
export interface GameSnapshot {
  teams: Team[];
  teamTasks: TeamTask[];
  missions: DexterMission[];
  approvals: ApprovalRequest[];
  eventState: EventState | null;
  /**
   * Target pool. Optional because restore points written before the pool was
   * versioned do not carry it; a restore then leaves the pool untouched.
   */
  tasks?: Task[];
  /**
   * Grading records. Also optional: a restore point created before the grader
   * existed restores without touching them, so old points still restore.
   */
  submissions?: Submission[];
  roundCalls?: RoundCall[];
}

/** One entry in the undo stack. Newest entry is the next one rolled back. */
export interface RollbackRecord {
  _id?: ObjectId;
  label: string;
  kind: RollbackKind;
  actor: string;
  createdAt: Date;
  snapshot: GameSnapshot;
}

/** Compact picture of the desk, diffed in the browser to raise admin notifications. */
export interface AdminSnap {
  pending: {
    id: string;
    teamId: string;
    crew: string;
    title: string;
    kind: "target" | "dexter";
    at: number;
  }[];
  crews: number;
  waitlisted: number;
  latest: { teamId: string; name: string; status: TeamStatus } | null;
  round: number;
  totalRounds: number;
  ended: boolean;
  /** Sign-ups still waiting for review (drives the badge on the Registration tab). */
  registrations?: number;
  /** Submissions + calls waiting at the desk (drives the badge on the Desk tab). */
  desk?: number;
  /** The restore point the next "Undo" would consume. */
  undo: { id: string; label: string; kind: RollbackKind; at: number } | null;
}
