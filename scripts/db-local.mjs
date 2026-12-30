// Local Postgres for development; no Docker or install needed. The login comes from DATABASE_URL in .env.
import { existsSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";

const url = URL.canParse(process.env.DATABASE_URL ?? "") ? new URL(process.env.DATABASE_URL) : null;
if (!url?.username || !url.password || !["localhost", "127.0.0.1"].includes(url.hostname)) {
  console.error("Set DATABASE_URL in .env to a local address with a user and password; see .env.example.");
  process.exit(1);
}
const port = Number(url.port || 5432);

const server = new EmbeddedPostgres({
  databaseDir: "./.pgdata",
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

if (!existsSync("./.pgdata/PG_VERSION")) await server.initialise();
await server.start();
console.log(`Postgres ready on port ${port}. Press Ctrl+C to stop.`);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await server.stop();
    process.exit(0);
  });
}
setInterval(() => {}, 1 << 30);
