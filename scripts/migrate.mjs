// Creates the CRM database if needed, applies migrations, and creates the first
// admin. Runs before every deploy; safe to run repeatedly.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { hashPassword } from "../src/lib/password.mjs";

const { DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
if (!DATABASE_URL) throw new Error("DATABASE_URL is not set");

async function connect(url) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

async function connectOrCreate() {
  try {
    return await connect(DATABASE_URL);
  } catch (err) {
    if (err.code !== "3D000") throw err; // 3D000 = database does not exist
  }
  const url = new URL(DATABASE_URL);
  const name = decodeURIComponent(url.pathname.slice(1));
  url.pathname = "/postgres";
  const server = await connect(url.toString());
  await server.query(`CREATE DATABASE ${pg.escapeIdentifier(name)}`);
  await server.end();
  console.log(`Created database "${name}"`);
  return connect(DATABASE_URL);
}

const client = await connectOrCreate();
try {
  const n8n = await client.query("SELECT to_regclass('public.workflow_entity') AS t");
  if (n8n.rows[0].t) {
    throw new Error(
      "DATABASE_URL points at n8n's own database. Use a separate database name, e.g. /waris_crm.",
    );
  }

  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("Migrations applied");

  const { rows } = await client.query("SELECT count(*)::int AS n FROM users");
  if (rows[0].n === 0) {
    if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
      throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) to create the first admin");
    }
    await client.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'admin')",
      [ADMIN_NAME || "Admin", ADMIN_EMAIL.trim().toLowerCase(), await hashPassword(ADMIN_PASSWORD)],
    );
    console.log("First admin created");
  }
} finally {
  await client.end();
}
