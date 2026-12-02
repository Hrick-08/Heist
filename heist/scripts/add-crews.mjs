/*
 * Throwaway helper for local browser testing: create crews with known passcodes
 * so the crew side can be signed in without walking the registration form.
 * Not part of the event; requires a local mongod (see scripts/local-db.mjs).
 */
import { MongoClient } from "mongodb";
import { randomBytes, scrypt as scryptCb } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);
const uri = process.env.DATABASE || "mongodb://127.0.0.1:27077/last-heist";
const dbName = process.env.DATABASE_NAME || "last-heist";
const count = Number(process.argv[2] || 3);
const passcode = process.env.PASSCODE || "test-pass-1234";

async function hash(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${derived.toString("hex")}`;
}

const client = new MongoClient(uri);
await client.connect();
const teams = client.db(dbName).collection("teams");
const state = await client.db(dbName).collection("eventState").findOne({});
console.log("event:", state?.currentRound, "technicalPerRound", state?.technicalPerRound, "totalRounds", state?.totalRounds);

let made = 0;
for (let i = 1; i <= count; i += 1) {
  const teamId = `TLH-${String(i).padStart(2, "0")}`;
  const email = `crew${i}@test.local`;
  if (await teams.findOne({ email })) continue;
  const now = new Date();
  const member = (n) => ({ name: `Player ${n} of ${teamId}`, phone: `90000000${String(i)[0]}${n}` });
  await teams.insertOne({
    teamId,
    name: `Crew ${i}`,
    email,
    passcode,
    passwordHash: await hash(passcode),
    leader: { ...member(0), photo: "" },
    members: [member(1), member(2), member(3)],
    status: "registered",
    points: 0,
    money: 0,
    wanted: false,
    wantedAt: null,
    round: state?.currentRound ?? 1,
    eliminatedInRound: null,
    finalPoints: null,
    hintsUsed: 0,
    endgameUnlocked: false,
    dexterCompleted: [],
    createdAt: now,
    updatedAt: now,
  });
  made += 1;
}
console.log(`created ${made} crews; login with any crew email and passcode "${passcode}"`);
await client.close();
