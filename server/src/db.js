import pg from "pg";
import { config } from "./config.js";

// Return BIGINT ids as JS numbers. The React app compares ids as numbers, and ids stay
// far below Number.MAX_SAFE_INTEGER.
pg.types.setTypeParser(pg.types.builtins.INT8, value => Number(value));

const isLocal = url => /@?(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(url) || !url.includes("@");

const sslFor = url => {
  const setting = config.databaseSsl.toLowerCase();
  if (setting === "false" || setting === "off") return false;
  if (setting === "true" || setting === "require") return { rejectUnauthorized: false };
  if (setting === "verify") return { rejectUnauthorized: true };
  // Hosted Postgres (Railway, Supabase) uses TLS with certificates Node may not trust by default.
  return isLocal(url) ? false : { rejectUnauthorized: false };
};

/**
 * Drops URL options meant for other tools: `pgbouncer=true` (Prisma) and `sslmode`
 * (node-pg would treat `require` as full certificate checking, which Supabase's pooler
 * fails). TLS is set by `sslFor` / DATABASE_SSL instead.
 */
const cleanUrl = url => {
  try {
    const parsed = new URL(url);
    ["pgbouncer", "sslmode", "sslrootcert", "connection_limit"].forEach(key => parsed.searchParams.delete(key));
    return parsed.toString();
  } catch {
    return url;
  }
};

export const createPool = (url, max = Number(process.env.DATABASE_POOL_MAX || 10)) => {
  const created = new pg.Pool({
    connectionString: cleanUrl(url),
    ssl: sslFor(url),
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  created.on("error", err => {
    console.error("Postgres pool error:", err.message);
  });
  return created;
};

export const pool = createPool(config.databaseUrl);

/** Run one statement. Returns the rows. */
export const query = async (text, params = []) => (await pool.query(text, params)).rows;

/** Run one statement and return its first row, or null. */
export const one = async (text, params = []) => (await pool.query(text, params)).rows[0] ?? null;

/**
 * Run `fn(client)` inside a transaction. Use `client.query` for every statement in it.
 * Commits when `fn` resolves, rolls back when it throws.
 */
export const tx = async fn => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};
