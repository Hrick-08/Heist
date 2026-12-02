/*
 * Target dealing — pure, so `scripts/check-dealing.mjs` can assert it without a
 * database, React or MongoDB.
 *
 * The published tiers are `shared`: every crew runs the tier, dealt round-robin,
 * because twelve targets cannot be handed one-per-crew to twenty crews.
 *
 * The old rule was `shared[(pass * eligible.length + index) % shared.length]`.
 * With 20 crews and a 12-target tier that hands a crew the SAME target twice:
 * the offsets are i, i+20, i+40, i+60, i+80 (mod 12) and `i` comes back at pass 3.
 * `planSharedDeal` fixes it by giving every crew a consecutive block of offsets,
 * which is distinct inside a crew by construction and balanced across crews.
 */

export interface DealRow {
  teamId: string;
  /** Task ids in deal order. */
  taskIds: string[];
}

/**
 * Deal `perTeam` DISTINCT targets to every crew from one shared tier, keeping
 * the load even: after the deal, the busiest target is at most one crew ahead of
 * the quietest (when `crews * perTeam` divides evenly they are all equal).
 *
 * If the tier is smaller than `perTeam`, each crew gets the whole tier — never a
 * duplicate. The caller reports the shortfall; the crew never sees the same
 * target twice.
 */
export function planSharedDeal(
  teamIds: string[],
  sharedTaskIds: string[],
  perTeam: number,
): { rows: DealRow[]; each: number; shortfall: number } {
  const crews = teamIds.length;
  const tier = sharedTaskIds.length;
  if (crews === 0 || tier === 0 || perTeam <= 0) {
    return { rows: teamIds.map((teamId) => ({ teamId, taskIds: [] })), each: 0, shortfall: perTeam };
  }
  const each = Math.min(perTeam, tier);
  const rows: DealRow[] = teamIds.map((teamId, crewIndex) => {
    const taskIds: string[] = [];
    for (let i = 0; i < each; i += 1) {
      taskIds.push(sharedTaskIds[(crewIndex * each + i) % tier]);
    }
    return { teamId, taskIds };
  });
  return { rows, each, shortfall: perTeam - each };
}

/** How many times each target is dealt, for the balance assertion in the script. */
export function usageOf(rows: DealRow[]): Map<string, number> {
  const usage = new Map<string, number>();
  for (const row of rows) {
    for (const id of row.taskIds) usage.set(id, (usage.get(id) ?? 0) + 1);
  }
  return usage;
}

/* ------------------------------------------------------------------ */
/* Per-crew case seed                                                  */
/* ------------------------------------------------------------------ */

/**
 * The seed for one crew on one target. Derived, not random: the crew's browser,
 * the volunteer's phone and the audit trail all land on the same suite from the
 * same three facts, and the desk never has to hand anything out by hand.
 *
 * It is not a secret and it protects nothing — its job is comparability, so a
 * leaked answer on one crew's device is not the answer on another's.
 */
export function dealSeed(teamId: string, taskId: string, round: number): string {
  const key = `${teamId}|${taskId}|${round}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(36);
  return `${teamId.replace(/[^A-Za-z0-9]/g, "")}-r${round}-${hex}`;
}
