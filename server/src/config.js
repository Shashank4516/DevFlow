/**
 * All settings come from environment variables. For local development they can live in
 * `server/.env` (see `.env.example`). In production the server refuses to start when a
 * required secret is missing, rather than running with an unsafe default.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "..");

const envFile = path.join(ROOT, process.env.NODE_ENV === "test" ? ".env.test" : ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const env = (name, fallback = "") => {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
};
const bool = (name, fallback) => {
  const value = env(name);
  return value === "" ? fallback : ["1", "true", "yes", "on"].includes(value.toLowerCase());
};
const list = name => env(name).split(",").map(s => s.trim().replace(/\/$/, "")).filter(Boolean);

const isProduction = env("NODE_ENV") === "production";
const port = Number(env("PORT", "4000"));
const frontendUrl = env("FRONTEND_URL", "http://localhost:3000").replace(/\/$/, "");
const publicUrlRaw = env("PUBLIC_URL", `http://localhost:${port}`).replace(/\/$/, "");

/** Same host (e.g. https://app.vercel.app and https://app.vercel.app/backend): first-party cookies. */
function sameSite(apiUrl, appUrl, production) {
  try {
    if (new URL(apiUrl).hostname === new URL(appUrl).hostname) return "lax";
  } catch {
    // Invalid URLs are reported by the checks below.
  }
  return production ? "none" : "lax";
}

export const config = {
  isProduction,
  isTest: env("NODE_ENV") === "test",
  port,
  /**
   * Public URL of this API as the browser sees it, used for OAuth callbacks and file links.
   * Behind the Vercel proxy it includes the prefix: https://your-app.vercel.app/backend
   */
  publicUrl: publicUrlRaw,
  /** Where the React app lives. Sign-in redirects go here. */
  frontendUrl,
  /** Origins allowed to call the API with cookies. */
  allowedOrigins: [frontendUrl, ...list("FRONTEND_ORIGINS")],
  /** In development any localhost port may call the API. */
  allowLoopbackOrigins: !isProduction,
  /**
   * Number of proxies in front of the app, so rate limits see the visitor's real IP.
   * Railway alone: 1. Vercel proxy -> Railway: 2. Check with GET /health ("ip" field).
   */
  trustProxy: Number(env("TRUST_PROXY", isProduction ? "1" : "0")),

  databaseUrl: env("DATABASE_URL", "postgres://localhost:5432/devflow_dev"),
  /**
   * Optional connection for migrations. Needed when DATABASE_URL is a transaction-mode pooler
   * (Supabase port 6543), which cannot hold the lock that migrations take.
   */
  directDatabaseUrl: env("DIRECT_URL"),
  /** TLS to Postgres. Default: on for remote hosts, off for localhost. */
  databaseSsl: env("DATABASE_SSL", ""),

  sessionSecret: env("SESSION_SECRET", isProduction ? "" : "dev-only-session-secret-change-me-0000"),
  /**
   * "lax" when the browser reaches the API through the frontend's own domain (the Vercel
   * /backend proxy, or app./api. subdomains of one domain). "none" only when the API is on a
   * different site, which Safari, Firefox and Brave block. Default: decided from the two URLs.
   */
  cookieSameSite: env("COOKIE_SAMESITE", sameSite(publicUrlRaw, frontendUrl, isProduction)),

  sessions: {
    /** Signed out after this many days without using the app. */
    idleDays: Number(env("SESSION_IDLE_DAYS", "30")),
    /** Signed out after this many days, however active. */
    maxDays: Number(env("SESSION_MAX_DAYS", "90")),
    /**
     * How long each server trusts a session it already checked, without asking the database.
     * A revoked session is dropped at once on every server (Postgres NOTIFY); this is only the
     * upper bound if that notification is missed.
     */
    cacheSeconds: Number(env("SESSION_CACHE_SECONDS", "30")),
    /** The idle expiry is extended at most this often, instead of on every request. */
    touchMinutes: Number(env("SESSION_TOUCH_MINUTES", "60")),
  },

  /** Failed sign-ins per email address before it is locked for `lockMinutes`. */
  loginLock: { maxFailures: Number(env("LOGIN_MAX_FAILURES", "10")), lockMinutes: Number(env("LOGIN_LOCK_MINUTES", "15")) },

  /**
   * Password hashes allowed at once. Each Argon2id hash takes ~20 ms and 19 MiB on a libuv
   * thread; capping them keeps a login burst from starving the rest of the server.
   */
  hashConcurrency: Number(env("HASH_CONCURRENCY", String(Math.max(2, Number(process.env.UV_THREADPOOL_SIZE || 4) - 2)))),
  /** 32-byte key (hex or base64) that encrypts stored GitHub tokens. */
  tokenEncryptionKey: env("TOKEN_ENCRYPTION_KEY", isProduction ? "" : "0".repeat(64)),

  google: { clientId: env("GOOGLE_CLIENT_ID"), clientSecret: env("GOOGLE_CLIENT_SECRET") },
  github: {
    clientId: env("GITHUB_CLIENT_ID"),
    clientSecret: env("GITHUB_CLIENT_SECRET"),
    webhookSecret: env("GITHUB_WEBHOOK_SECRET"),
  },
  /** Optional: TURN servers for video calls behind strict NATs. */
  twilio: { accountSid: env("TWILIO_ACCOUNT_SID"), authToken: env("TWILIO_AUTH_TOKEN") },

  /** SMTP connection URL, e.g. smtps://user:pass@smtp.resend.com:465. Without it, emails are logged. */
  smtpUrl: env("SMTP_URL"),
  mailFrom: env("MAIL_FROM", "DevFlow <no-reply@devflow.local>"),

  /**
   * Optional MongoDB for the showcase: a document copy of projects and bookmarks, plus
   * demo-only collections. On Railway: MONGO_URL=${{MongoDB.MONGO_URL}}.
   */
  mongo: {
    url: env("MONGO_URL"),
    /** Empty: the database in MONGO_URL, else "test" (the one Railway's Data tab shows). */
    dbName: env("MONGO_DB_NAME"),
    /** Copy projects and bookmarks from Postgres into MongoDB each time the server starts. */
    syncOnBoot: bool("MONGO_SYNC_ON_BOOT", false),
    /** Write the demo-only collections each time the server starts. */
    seedDemo: bool("MONGO_SEED_DEMO", false),
  },

  uploadMaxBytes: Number(env("UPLOAD_MAX_MB", "25")) * 1024 * 1024,

  /** Showcase only: "any email and password" signs you in as the seeded demo user. Never in production. */
  demoLogin: bool("DEMO_LOGIN", false),
  /** Showcase only: seeded teammates auto-reply to messages. */
  simulateTeam: bool("SIMULATE_TEAM", false),
  logRequests: bool("LOG_REQUESTS", !isProduction),
};

const problems = [];
if (isProduction) {
  if (config.sessionSecret.length < 32) problems.push("SESSION_SECRET must be set to at least 32 random characters");
  if (!config.tokenEncryptionKey) problems.push("TOKEN_ENCRYPTION_KEY must be set (32 random bytes, hex or base64)");
  if (!env("DATABASE_URL")) problems.push("DATABASE_URL must be set");
  if (!config.publicUrl.startsWith("https://")) problems.push("PUBLIC_URL must be the https:// URL of this API");
  if (!config.frontendUrl.startsWith("https://")) problems.push("FRONTEND_URL must be the https:// URL of the React app");
  if (config.demoLogin) problems.push("DEMO_LOGIN must not be enabled in production");
}
for (const [name, value] of Object.entries({ ...config.sessions, ...config.loginLock, hashConcurrency: config.hashConcurrency })) {
  if (!Number.isFinite(value) || value <= 0) problems.push(`${name} must be a positive number`);
}
if (config.sessions.maxDays < config.sessions.idleDays) problems.push("SESSION_MAX_DAYS must be at least SESSION_IDLE_DAYS");
if (!["lax", "strict", "none"].includes(config.cookieSameSite)) {
  problems.push("COOKIE_SAMESITE must be lax, strict or none");
}
if (problems.length) {
  console.error(`Invalid configuration:\n  - ${problems.join("\n  - ")}`);
  process.exit(1);
}

export const googleEnabled = () => !!(config.google.clientId && config.google.clientSecret);
export const githubEnabled = () => !!(config.github.clientId && config.github.clientSecret);
