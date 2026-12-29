import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

type Db = NodePgDatabase<typeof schema>;
const globalForDb = globalThis as unknown as { crmDb?: Db };

/** Created on first use so `next build` works without a database. */
export function db(): Db {
  if (!globalForDb.crmDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    const pool = new Pool({ connectionString, max: 10 });
    pool.on("error", (err) => console.error("Postgres pool error", err));
    globalForDb.crmDb = drizzle(pool, { schema });
  }
  return globalForDb.crmDb;
}
