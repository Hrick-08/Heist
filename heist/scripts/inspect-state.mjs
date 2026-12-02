/* Throwaway inspection helper for local testing (reads the DATABASE env). */
import { MongoClient } from "mongodb";

const uri = process.env.DATABASE || "mongodb://127.0.0.1:27077/last-heist";
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
await client.connect();
const db = client.db(process.env.DATABASE_NAME || "last-heist");

const state = await db.collection("eventState").findOne({});
console.log("round:", state?.currentRound, "tech/round:", state?.technicalPerRound, "physical:", state?.physicalPerRound);

const tasks = await db.collection("tasks").find({}).toArray();
for (const task of tasks.filter((item) => item.isEndgame || (item.points ?? 0) >= 50)) {
  console.log(`  endgame?${Boolean(task.isEndgame)} r${task.round} ${task.points}pts  ${String(task.title).slice(0, 52)}`);
}

const allot = await db.collection("teamTasks").find({}).toArray();
const byId = new Map(tasks.map((t) => [String(t._id), t]));
const byTeam = {};
for (const a of allot) {
  const t = byId.get(String(a.taskId));
  if (!t) continue;
  const code = /^(T-\d\d)/.exec(String(t.title))?.[1] ?? String(t.title).slice(0, 14);
  ((byTeam[a.teamId] ??= []).push(`r${t.round}:${t.type === "technical" ? code : "PHY"}:${a.status}`));
}
for (const [team, list] of Object.entries(byTeam)) console.log(team, list.sort().join(" "));

const subs = await db.collection("submissions").find({}).toArray();
console.log("submissions:", subs.map((s) => `${s.teamId} ${s.status} ${s.claim?.passed}/${s.claim?.total}`).join(" | ") || "none");
await client.close();
