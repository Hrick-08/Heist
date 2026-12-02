/*
 * A throwaway MongoDB for local browser testing.
 *
 * The Atlas cluster in .env is not reachable from every machine (and should not
 * be tested against anyway). This starts a temporary mongod on a fixed port so
 * `npm run dev` can be pointed at it with DATABASE=mongodb://127.0.0.1:27077.
 * Data lives in .cache/mongo and is safe to delete.
 */
import { MongoMemoryServer } from "mongodb-memory-server";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const dbPath = join(process.cwd(), ".cache", "mongo");
mkdirSync(dbPath, { recursive: true });

const server = await MongoMemoryServer.create({
  instance: { port: 27077, dbName: "last-heist", dbPath },
});
console.log("READY", server.getUri("last-heist"));
process.on("SIGINT", async () => {
  await server.stop({ doCleanup: false });
  process.exit(0);
});
