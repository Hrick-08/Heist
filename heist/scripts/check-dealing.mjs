#!/usr/bin/env node
/*
 * Dealing check — `node scripts/check-dealing.mjs`
 *
 * Asserts what the board depends on, for 20 / 10 / 5 crews against each tier:
 *
 *   - every crew gets `technicalPerRound` DISTINCT targets
 *   - the load is balanced: busiest target is at most one crew ahead of quietest
 *   - the per-crew seed is stable and differs between crews
 */

import { dealSeed, planSharedDeal, usageOf } from "../lib/dealing.ts";

const TIERS = [
  { name: "round 1 tier", size: 12 },
  { name: "round 2 tier", size: 8 },
  { name: "round 3 tier", size: 12 },
];
const CREWS = [20, 10, 5];
const PER_TEAM = 5;

let failures = 0;
const fail = (message) => {
  console.error(`  FAIL ${message}`);
  failures += 1;
};

for (const tier of TIERS) {
  const shared = Array.from({ length: tier.size }, (_, i) => `task-${i + 1}`);
  for (const crewCount of CREWS) {
    const teamIds = Array.from({ length: crewCount }, (_, i) => `TLH-${String(i + 1).padStart(2, "0")}`);
    const { rows, each, shortfall } = planSharedDeal(teamIds, shared, PER_TEAM);

    console.log(`${tier.name} (${tier.size} targets) x ${crewCount} crews -> ${each} each${shortfall ? ` (short by ${shortfall})` : ""}`);

    for (const row of rows) {
      if (new Set(row.taskIds).size !== row.taskIds.length) {
        fail(`${row.teamId} was dealt the same target twice: ${row.taskIds.join(", ")}`);
      }
    }

    const expectedEach = Math.min(PER_TEAM, tier.size);
    if (rows.some((r) => r.taskIds.length !== expectedEach)) {
      fail(`a crew got ${rows[0].taskIds.length} targets instead of ${expectedEach}`);
    }

    const usage = usageOf(rows);
    const counts = [...usage.values()];
    if (usage.size !== tier.size) fail(`${tier.size - usage.size} target(s) in the tier were never dealt`);
    const spread = Math.max(...counts) - Math.min(...counts);
    if (spread > 1) fail(`load is not balanced: busiest ${Math.max(...counts)}, quietest ${Math.min(...counts)}`);

    // The same plan twice must be identical — the deal is not random.
    const again = planSharedDeal(teamIds, shared, PER_TEAM);
    if (JSON.stringify(again.rows) !== JSON.stringify(rows)) fail("the deal changed between two runs");

    // Seeds: stable per crew+target+round, different between crews.
    const seeds = new Set();
    for (const row of rows) {
      for (const taskId of row.taskIds) {
        const seed = dealSeed(row.teamId, taskId, 1);
        if (seed !== dealSeed(row.teamId, taskId, 1)) fail(`${row.teamId}/${taskId}: seed is not stable`);
        seeds.add(`${row.teamId}|${taskId}|${seed}`);
      }
    }
    const bySeed = new Map();
    for (const key of seeds) {
      const seed = key.split("|")[2];
      bySeed.set(seed, (bySeed.get(seed) ?? 0) + 1);
    }
    const crewSeeds = new Set(teamIds.map((t) => dealSeed(t, "task-1", 1)));
    if (crewSeeds.size !== teamIds.length) fail("two crews share a seed for the same target");
  }
}

// The bug this replaced, spelled out so it cannot come back quietly.
{
  const tier = 12;
  const crews = 20;
  const old = [];
  for (let pass = 0; pass < 5; pass += 1) {
    for (let index = 0; index < crews; index += 1) {
      old.push(`T${(pass * crews + index) % tier}`);
    }
  }
  const perCrew = [];
  for (let index = 0; index < crews; index += 1) {
    const mine = [];
    for (let pass = 0; pass < 5; pass += 1) mine.push(old[pass * crews + index]);
    perCrew.push(mine);
  }
  const duplicates = perCrew.filter((list) => new Set(list).size !== list.length).length;
  if (duplicates === 0) {
    fail("expected the OLD rule to duplicate targets for some crew — the check itself is out of date");
  } else {
    console.log(`(the old rule duplicated targets for ${duplicates} of ${crews} crews; the new rule duplicates none)`);
  }
}

if (failures > 0) {
  console.error(`\n${failures} dealing problem(s)`);
  process.exit(1);
}
console.log("\ndealing OK — distinct per crew, balanced across the tier, stable seeds");
