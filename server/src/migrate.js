/**
 * Applies the SQL files in `db/migrations` in name order. Each file runs once, inside a
 * transaction, and is recorded in `schema_migrations`. An advisory lock makes it safe for
 * two deploys to start at the same time.
 *
 * Run with `npm run migrate`. Railway runs it before each deploy (see railway.json).
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT, config } from "./config.js";
import { createPool, pool } from "./db.js";

const MIGRATIONS_DIR = path.join(ROOT, "db", "migrations");
const LOCK_ID = 7_430_211; // Any constant; shared by every DevFlow instance.

export const migrate = async ({ log = console.log } = {}) => {
  // A transaction-mode pooler cannot hold the advisory lock below, so use DIRECT_URL when given.
  const own = config.directDatabaseUrl ? createPool(config.directDatabaseUrl, 1) : null;
  const client = await (own || pool).connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name        TEXT PRIMARY KEY,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
    const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map(r => r.name));
    const files = fs.readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith(".sql")).sort();

    let applied = 0;
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${file} failed: ${err.message}`);
      }
      log(`Applied ${file}`);
      applied += 1;
    }
    if (!applied) log("Database is up to date.");
    return applied;
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [LOCK_ID]).catch(() => {});
    client.release();
    if (own) await own.end();
  }
};

if (import.meta.url === `file://${process.argv[1]}`) {
  migrate()
    .then(() => pool.end())
    .catch(async err => {
      console.error(err.message);
      await pool.end();
      process.exit(1);
    });
}
