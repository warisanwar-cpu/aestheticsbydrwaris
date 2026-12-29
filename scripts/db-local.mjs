// Local Postgres for development; no Docker or install needed.
import { existsSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";

const server = new EmbeddedPostgres({
  databaseDir: "./.pgdata",
  user: "postgres",
  password: "postgres",
  port: 5433,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

if (!existsSync("./.pgdata/PG_VERSION")) await server.initialise();
await server.start();
console.log("Postgres ready on port 5433. Press Ctrl+C to stop.");

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await server.stop();
    process.exit(0);
  });
}
setInterval(() => {}, 1 << 30);
