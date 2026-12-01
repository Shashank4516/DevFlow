import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { client, pool, resetDatabase, signUp, startServer } from "./helpers.js";
import { sha256 } from "../src/lib/crypto.js";
import { startSessionSync, stopSessionSync } from "../src/lib/sessions.js";
import { consumeOAuthState, issueOAuthState } from "../src/lib/oauthState.js";
import { signInWithProvider } from "../src/lib/users.js";

let server;
let base;

before(async () => {
  await resetDatabase();
  await startSessionSync();
  ({ server, base } = await startServer());
});

after(async () => {
  server.close();
  await stopSessionSync();
  await pool.end();
});

const tokenOf = c => decodeURIComponent(c.cookie.split("=")[1] || "");
const wait = ms => new Promise(r => setTimeout(r, ms));
const sessionRow = token => pool.query("SELECT * FROM auth_sessions WHERE token_hash = $1", [sha256(token)]).then(r => r.rows[0]);

describe("sessions", () => {
  it("stores only a hash of the session token", async () => {
    const { c } = await signUp(base, "Hash Check", "hash@example.com");
    const token = tokenOf(c);
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    const raw = await pool.query("SELECT count(*)::int AS n FROM auth_sessions WHERE token_hash = $1", [token]);
    assert.equal(raw.rows[0].n, 0, "the raw token is not in the database");
    assert.ok(await sessionRow(token), "its sha256 is");
  });

  it("does not write to the database on every request", async () => {
    const { c } = await signUp(base, "No Writes", "nowrites@example.com");
    const before = (await sessionRow(tokenOf(c))).last_seen_at;
    for (let i = 0; i < 20; i++) assert.equal((await c.get("/api/bookmarks/list.php")).status, 200);
    const after = (await sessionRow(tokenOf(c))).last_seen_at;
    assert.deepEqual(after, before);
  });

  it("rejects a made-up session cookie and tells the browser to drop it", async () => {
    const res = await fetch(`${base}/auth/me.php`, { headers: { Cookie: `devflow_session=${crypto.randomBytes(32).toString("base64url")}` } });
    assert.equal(res.status, 401);
    assert.match(res.headers.get("set-cookie") || "", /devflow_session=;/);
  });

  it("stops a session revoked by another server at once (Postgres NOTIFY)", async () => {
    const { c } = await signUp(base, "Other Server", "otherserver@example.com");
    assert.equal((await c.get("/auth/me.php")).status, 200); // Now cached on this server.
    const hash = sha256(tokenOf(c));
    // What a second API instance does when it signs this session out:
    await pool.query("DELETE FROM auth_sessions WHERE token_hash = $1", [hash]);
    await pool.query("SELECT pg_notify('devflow_sessions_revoked', $1)", [JSON.stringify([hash])]);
    await wait(300);
    assert.equal((await c.get("/auth/me.php")).status, 401);
  });

  it("expires sessions", async () => {
    const { c } = await signUp(base, "Old Session", "expired@example.com");
    const hash = sha256(tokenOf(c));
    await pool.query("UPDATE auth_sessions SET expires_at = now() - interval '1 minute' WHERE token_hash = $1", [hash]);
    await pool.query("SELECT pg_notify('devflow_sessions_revoked', $1)", [JSON.stringify([hash])]); // Drop the cached copy.
    await wait(300);
    assert.equal((await c.get("/auth/me.php")).status, 401);
  });

  it("logs out by deleting the session", async () => {
    const { c } = await signUp(base, "Log Out", "logout2@example.com");
    const token = tokenOf(c);
    await c.post("/auth/logout.php");
    assert.equal(await sessionRow(token), undefined);
    const reuse = await fetch(`${base}/auth/me.php`, { headers: { Cookie: `devflow_session=${token}` } });
    assert.equal(reuse.status, 401, "a copied cookie stops working too");
  });

  it("lists devices and signs out one or all others", async () => {
    const { c: laptop } = await signUp(base, "Many Devices", "devices@example.com");
    const phone = client(base);
    const tablet = client(base);
    for (const d of [phone, tablet]) {
      await d.post("/post-jwt-login", { email: "devices@example.com", password: "correct-horse-battery" }, { "User-Agent": "Phone/1.0" });
    }
    const list = (await laptop.get("/api/auth/sessions")).data.sessions;
    assert.equal(list.length, 3);
    assert.equal(list.filter(s => s.current).length, 1);

    const phoneId = list.find(s => !s.current).id;
    assert.equal((await laptop.del(`/api/auth/sessions/${phoneId}`)).status, 200);
    assert.equal((await laptop.get("/api/auth/sessions")).data.sessions.length, 2);

    const revoked = await laptop.post("/api/auth/sessions/revoke-others");
    assert.equal(revoked.data.signed_out, 1);
    assert.equal((await tablet.get("/auth/me.php")).status, 401);
    assert.equal((await laptop.get("/auth/me.php")).status, 200);

    const stranger = await signUp(base, "Stranger", "stranger@example.com");
    const mine = (await laptop.get("/api/auth/sessions")).data.sessions[0].id;
    assert.equal((await stranger.c.del(`/api/auth/sessions/${mine}`)).status, 404, "cannot end someone else's session");
  });
});

describe("brute force", () => {
  it("locks an account after 10 failed attempts, even for the right password", async () => {
    await signUp(base, "Target User", "target@example.com");
    const attacker = client(base);
    for (let i = 0; i < 9; i++) {
      assert.equal((await attacker.post("/post-jwt-login", { email: "target@example.com", password: `guess-${i}` })).status, 401);
    }
    const tenth = await attacker.post("/post-jwt-login", { email: "target@example.com", password: "guess-9" });
    assert.equal(tenth.status, 429);
    const owner = await client(base).post("/post-jwt-login", { email: "target@example.com", password: "correct-horse-battery" });
    assert.equal(owner.status, 429, "locked for everyone until it expires");
    assert.match(owner.data.error, /Try again in \d+ minutes?/);

    const other = await signUp(base, "Other User", "other@example.com");
    assert.ok(other.id, "other accounts are not affected");
  });

  it("locks unknown emails the same way, so lockouts reveal nothing", async () => {
    const c = client(base);
    let last;
    for (let i = 0; i < 10; i++) last = await c.post("/post-jwt-login", { email: "ghost@example.com", password: "nope-nope" });
    assert.equal(last.status, 429);
  });

  it("a password reset lifts the lock", async () => {
    const { rows } = await pool.query("SELECT id FROM users WHERE email = 'target@example.com'");
    await pool.query(
      "INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [sha256("unlock-token"), rows[0].id],
    );
    await client(base).post("/auth/reset-password", { token: "unlock-token", password: "a-brand-new-pass" });
    const res = await client(base).post("/post-jwt-login", { email: "target@example.com", password: "a-brand-new-pass" });
    assert.equal(res.status, 200);
  });
});

describe("passwords", () => {
  it("hashes new passwords with Argon2id", async () => {
    const { id } = await signUp(base, "Argon User", "argon@example.com");
    const { rows } = await pool.query("SELECT password_hash FROM users WHERE id = $1", [id]);
    assert.match(rows[0].password_hash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it("upgrades an old scrypt hash at the next sign-in", async () => {
    const salt = crypto.randomBytes(16);
    const hash = await promisify(crypto.scrypt)("legacy-password", salt, 64, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    const legacy = ["scrypt", 32768, 8, 1, salt.toString("base64"), hash.toString("base64")].join("$");
    await pool.query("INSERT INTO users (email, first_name, password_hash) VALUES ('legacy@example.com', 'Legacy', $1)", [legacy]);

    const login = await client(base).post("/post-jwt-login", { email: "legacy@example.com", password: "legacy-password" });
    assert.equal(login.status, 200);
    await wait(500);
    const { rows } = await pool.query("SELECT password_hash FROM users WHERE email = 'legacy@example.com'");
    assert.match(rows[0].password_hash, /^\$argon2id\$/);
    const again = await client(base).post("/post-jwt-login", { email: "legacy@example.com", password: "legacy-password" });
    assert.equal(again.status, 200);
  });
});

describe("email verification", () => {
  it("verifies with a single-use link", async () => {
    const { id } = await signUp(base, "Verify Me", "verify@example.com");
    await pool.query(
      "INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, purpose) VALUES ($1, $2, now() + interval '1 day', 'verify_email')",
      [sha256("verify-token"), id],
    );
    const first = await fetch(`${base}/auth/verify-email?token=verify-token`, { redirect: "manual" });
    assert.equal(first.status, 302);
    assert.match(first.headers.get("location"), /verified=1/);
    const { rows } = await pool.query("SELECT email_verified_at FROM users WHERE id = $1", [id]);
    assert.ok(rows[0].email_verified_at);
    const again = await fetch(`${base}/auth/verify-email?token=verify-token`, { redirect: "manual" });
    assert.match(again.headers.get("location"), /error=verify_link_invalid/);
  });

  it("a reset token cannot be used as a verification link", async () => {
    const { id } = await signUp(base, "Cross Purpose", "cross@example.com");
    await pool.query(
      "INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, purpose) VALUES ($1, $2, now() + interval '1 hour', 'reset')",
      [sha256("reset-only"), id],
    );
    const res = await fetch(`${base}/auth/verify-email?token=reset-only`, { redirect: "manual" });
    assert.match(res.headers.get("location"), /error=verify_link_invalid/);
  });
});

describe("Google / GitHub accounts", () => {
  it("blocks account pre-hijacking: an unverified password set by someone else is removed", async () => {
    // An attacker registers the victim's email with their own password, before the victim signs up.
    const attacker = await signUp(base, "Victim Name", "victim@example.com", "attacker-password");
    const userId = await signInWithProvider({
      provider: "google",
      providerUserId: "google-victim",
      email: "victim@example.com",
      emailVerified: true,
      name: "Victim Name",
    });
    assert.equal(userId, attacker.id, "same account, now owned by the verified Google user");
    const { rows } = await pool.query("SELECT password_hash, email_verified_at FROM users WHERE id = $1", [userId]);
    assert.equal(rows[0].password_hash, null);
    assert.ok(rows[0].email_verified_at);
    assert.equal((await attacker.c.get("/auth/me.php")).status, 401, "the attacker's session is ended");
    assert.equal(
      (await client(base).post("/post-jwt-login", { email: "victim@example.com", password: "attacker-password" })).status,
      401,
    );
  });

  it("keeps the password of a verified account when Google is linked", async () => {
    const owner = await signUp(base, "Real Owner", "owner2@example.com");
    await pool.query("UPDATE users SET email_verified_at = now() WHERE id = $1", [owner.id]);
    await signInWithProvider({ provider: "google", providerUserId: "google-owner2", email: "owner2@example.com", emailVerified: true, name: "Real Owner" });
    assert.equal((await owner.c.get("/auth/me.php")).status, 200);
    const login = await client(base).post("/post-jwt-login", { email: "owner2@example.com", password: "correct-horse-battery" });
    assert.equal(login.status, 200);
  });

  it("accepts the OAuth state only once, unchanged, from the same browser", () => {
    const cookies = {};
    const res = { cookie: (name, value) => (cookies[name] = value), clearCookie: () => {} };
    const state = issueOAuthState(res, "google");
    const req = (s, cookie = cookies.devflow_oauth) => ({ query: { state: s }, get: () => `devflow_oauth=${cookie}` });

    assert.equal(consumeOAuthState(req("wrong-state"), res, "google"), null, "state must match");
    assert.equal(consumeOAuthState(req(state), res, "github"), null, "provider must match");
    const [payload, sig] = cookies.devflow_oauth.split(".");
    const forged = Buffer.from(JSON.stringify({ p: "google", s: state, u: 1, t: Date.now() })).toString("base64url");
    assert.equal(consumeOAuthState(req(state, `${forged}.${sig}`), res, "google"), null, "cookie must be signed by us");
    assert.deepEqual(consumeOAuthState(req(state, `${payload}.${sig}`), res, "google"), { connectUserId: null });
  });

  it("does not create a database row just for opening the sign-in page", async () => {
    const before = (await pool.query("SELECT count(*)::int AS n FROM auth_sessions")).rows[0].n;
    for (let i = 0; i < 5; i++) await fetch(`${base}/auth/github/index.php`, { redirect: "manual" });
    const after = (await pool.query("SELECT count(*)::int AS n FROM auth_sessions")).rows[0].n;
    assert.equal(after, before);
  });
});
