import "server-only";

import { io } from "next/cache";
import { MongoClient, type Db } from "mongodb";

// Read lazily, not at module top level: the module is loaded during `next build`
// ("Collecting page data") on every host, where the .env file is not present.
// Throwing here would abort the whole build even though no page actually queries
// the database at build time (getDb() suspends through io() during prerender).
function uri(): string {
  const value = process.env.DATABASE;
  if (!value) {
    throw new Error(
      "DATABASE env var is missing. Add it to .env (mongodb://... or mongodb+srv://...) or to the deploy env.",
    );
  }
  return value;
}

function dbName(): string {
  return process.env.DATABASE_NAME || "last-heist";
}

declare global {
  var __heistMongo: Promise<MongoClient> | undefined;
}

/** Uniqueness the application relies on, enforced by the database itself. */
async function ensureIndexes(db: Db): Promise<void> {
  try {
    await Promise.all([
      db.collection("teams").createIndex({ teamId: 1 }, { unique: true }),
      db.collection("teams").createIndex({ email: 1 }, { unique: true }),
      db.collection("teams").createIndex({ status: 1, points: -1 }),
      db.collection("admins").createIndex({ username: 1 }, { unique: true }),
      db.collection("teamTasks").createIndex({ teamId: 1, round: 1 }),
      db.collection("approvals").createIndex({ status: 1, requestedAt: 1 }),
      db.collection("approvals").createIndex(
        { teamId: 1, refId: 1 },
        { unique: true, partialFilterExpression: { status: "pending" } },
      ),
      db.collection("auditLog").createIndex({ at: -1 }),
      db.collection("rollbacks").createIndex({ createdAt: -1 }),
      db.collection("registrations").createIndex({ createdAt: 1 }),
      db.collection("registrations").createIndex({ "leader.email": 1 }),
    ]);
  } catch (error) {
    // Most likely pre-existing duplicate rows; the app keeps running and the log says why.
    console.error("[db] index setup skipped:", (error as Error).message);
  }
}

function connect(): Promise<MongoClient> {
  if (!globalThis.__heistMongo) {
    const client = new MongoClient(uri(), {
      serverSelectionTimeoutMS: 10_000,
    });
    globalThis.__heistMongo = client.connect().then(async (c) => {
      await ensureIndexes(c.db(dbName()));
      return c;
    });
  }
  return globalThis.__heistMongo;
}

export async function getDb(): Promise<Db> {
  // `io()` keeps the Mongo driver (which calls `new Date()` internally) out of
  // the prerender pass. It resolves immediately in server actions and requests,
  // and suspends the surrounding <Suspense> boundary while prerendering.
  await io();
  const client = await connect();
  return client.db(dbName());
}

export async function ping(): Promise<boolean> {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}
