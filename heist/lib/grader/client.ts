/*
 * Client-side throttle + draft stash. Local only: it protects a phone from a
 * stuck loop and the desk queue from a spam-clicking crew. It is a cooldown,
 * never a penalty, and the server records the same thing for the audit trail.
 */

const RUNS_KEY = "heist:runs";
const DRAFT_KEY = "heist:draft";

export interface ThrottleState {
  at: number;
}

function store(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readRuns(): Record<string, number[]> {
  const raw = store()?.getItem(RUNS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, number[]>;
    return typeof parsed === "object" && parsed ? parsed : {};
  } catch {
    return {};
  }
}

export interface ThrottleVerdict {
  allowed: boolean;
  /** Seconds until the next run is allowed, for the button label. */
  waitSeconds: number;
  reason?: "gap" | "burst";
}

/**
 * `max 20 runs / 5 min per crew, 3 s gap between runs of the same target`.
 * `crewKey` is the crew id, `targetKey` the target being run.
 */
export function checkRunAllowed(
  crewKey: string,
  targetKey: string,
  limits: { windowMs: number; maxRuns: number; gapMs: number },
  now = Date.now(),
): ThrottleVerdict {
  const all = readRuns();
  const mine = (all[crewKey] ?? []).filter((at) => now - at < limits.windowMs);
  if (mine.length >= limits.maxRuns) {
    const wait = Math.ceil((limits.windowMs - (now - mine[0])) / 1000);
    return { allowed: false, waitSeconds: Math.max(1, wait), reason: "burst" };
  }
  const last = mine[mine.length - 1];
  if (last !== undefined && now - last < limits.gapMs) {
    return { allowed: false, waitSeconds: Math.ceil((limits.gapMs - (now - last)) / 1000), reason: "gap" };
  }
  all[crewKey] = [...mine, now];
  store()?.setItem(RUNS_KEY, JSON.stringify(all));
  void targetKey;
  return { allowed: true, waitSeconds: 0 };
}

/* ------------------------------------------------------------------ */
/* Draft stash (localStorage, beside the server-side draft record)     */
/* ------------------------------------------------------------------ */

export interface StashedDraft {
  code: string;
  language: string;
  savedAt: number;
}

export function stashDraft(teamId: string, teamTaskId: string, draft: StashedDraft): void {
  store()?.setItem(`${DRAFT_KEY}:${teamId}:${teamTaskId}`, JSON.stringify(draft));
}

export function readStash(teamId: string, teamTaskId: string): StashedDraft | null {
  const raw = store()?.getItem(`${DRAFT_KEY}:${teamId}:${teamTaskId}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StashedDraft;
    return typeof parsed?.code === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function clearStash(teamId: string, teamTaskId: string): void {
  store()?.removeItem(`${DRAFT_KEY}:${teamId}:${teamTaskId}`);
}

/* ------------------------------------------------------------------ */
/* Keystroke telemetry — an anomaly signal, not enforcement            */
/* ------------------------------------------------------------------ */

export interface TypingStats {
  keystrokes: number;
  insertedChars: number;
  /** Largest single insertion that arrived without keystrokes behind it. */
  biggestBurst: number;
  pasteAttempts: number;
}

export function emptyTypingStats(): TypingStats {
  return { keystrokes: 0, insertedChars: 0, biggestBurst: 0, pasteAttempts: 0 };
}

/**
 * Flags worth a volunteer's attention. They are recorded on the submission and
 * nothing else: a paste-blocked editor plus a phone in a pocket is not a case.
 */
export function typingFlags(stats: TypingStats, codeLength: number): string[] {
  const flags: string[] = [];
  if (stats.pasteAttempts > 0) flags.push("paste_attempt");
  if (stats.biggestBurst > 120) flags.push("suspicious_insertion_burst");
  if (codeLength > 40 && stats.keystrokes > 0 && stats.insertedChars / stats.keystrokes > 3) {
    flags.push("keystroke_length_mismatch");
  }
  if (codeLength > 200 && stats.keystrokes === 0) flags.push("typed_without_keystrokes");
  return flags;
}
