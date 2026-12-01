/**
 * Sign-in: email + password, Google and GitHub, plus email verification, password reset
 * and session management. Paths match the old PHP backend, so the React app and the OAuth
 * redirect URLs registered with Google and GitHub keep working.
 */
import { Router } from "express";
import { config, githubEnabled, googleEnabled } from "../config.js";
import { one, query, tx } from "../db.js";
import { authLimiter, loadUser, logIn, logOut, loginLimiter, requireUser } from "../middleware.js";
import { burnPasswordCheck, hashPassword, needsRehash, randomToken, sha256, verifyPassword } from "../lib/crypto.js";
import { HttpError, badRequest, idParam, notFound, text } from "../lib/http.js";
import { assertNotLocked, clearFailures, recordFailure } from "../lib/loginThrottle.js";
import { sendMail } from "../lib/mailer.js";
import { consumeOAuthState, issueOAuthState } from "../lib/oauthState.js";
import { listSessions, revokeSession, revokeUserSessions } from "../lib/sessions.js";
import {
  AuthError,
  createPasswordUser,
  findUserByEmail,
  githubIdentity,
  signInWithProvider,
  splitName,
  toAuthUser,
  toBasicDetails,
} from "../lib/users.js";

const router = Router();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;
const RESET_TTL_MS = 60 * 60 * 1000;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

const readEmail = value => {
  const email = text(value, "email", { max: 254, required: true }).toLowerCase();
  if (!EMAIL.test(email)) throw badRequest("invalid_email");
  return email;
};

const readNewPassword = value => {
  const password = typeof value === "string" ? value : "";
  if (password.length < MIN_PASSWORD) throw badRequest(`Password must be at least ${MIN_PASSWORD} characters`);
  if (password.length > MAX_PASSWORD) throw badRequest("password_too_long");
  return password;
};

const sessionPayload = async user => {
  const github = await githubIdentity(user.id);
  // Showcase: the GitHub tab shows the sample repository (see routes/github.js).
  if (config.demoLogin && !github?.access_token_enc) {
    return { user: toAuthUser(user), basicDetails: toBasicDetails(user), github_connected: true, github_username: "shashank-m" };
  }
  return {
    user: toAuthUser(user),
    basicDetails: toBasicDetails(user),
    email_verified: !!user.email_verified_at,
    github_connected: !!github?.access_token_enc,
    github_username: github?.username ?? null,
  };
};

/* ─── Single-use email links ───────────────────────────────── */

const issueEmailToken = async (userId, purpose, ttlMs) => {
  const token = randomToken();
  await query("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, purpose) VALUES ($1, $2, $3, $4)", [
    sha256(token),
    userId,
    new Date(Date.now() + ttlMs),
    purpose,
  ]);
  return token;
};

/** Marks the token used and returns its user id, or null if invalid, expired or used. */
const consumeEmailToken = async (client, token, purpose) => {
  const { rows } = await client.query(
    `UPDATE password_reset_tokens SET used_at = now()
      WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
      RETURNING user_id`,
    [sha256(token), purpose],
  );
  return rows[0]?.user_id ?? null;
};

const sendVerificationEmail = async user => {
  const token = await issueEmailToken(user.id, "verify_email", VERIFY_TTL_MS);
  const link = `${config.publicUrl}/auth/verify-email?token=${encodeURIComponent(token)}`;
  await sendMail({
    to: user.email,
    subject: "Confirm your DevFlow email",
    text: `Hi ${user.first_name || "there"},\n\nConfirm your email address for DevFlow:\n\n${link}\n\nThe link expires in 24 hours. If you did not create an account, you can ignore this email.`,
  });
};

/* ─── Email + password ─────────────────────────────────────── */

const login = async (req, res) => {
  if (config.demoLogin && req.path === "/post-fake-login") {
    // Showcase: any credentials sign you in as the seeded demo user.
    const demo = await findUserByEmail(process.env.DEMO_USER_EMAIL || "shashank@devflow.demo");
    if (!demo) throw new HttpError(503, "Demo data missing. Run: npm run db:seed-demo");
    await logIn(req, res, demo.id);
    return res.json({ ...toAuthUser(demo), basicDetails: toBasicDetails(demo) });
  }

  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!email || !password) throw badRequest("Email and password are required");
  if (email.length > 254 || password.length > MAX_PASSWORD) throw new HttpError(401, "Invalid email or password");

  // Checked before hashing, so a locked account costs the server almost nothing.
  await assertNotLocked(email);

  const user = await findUserByEmail(email);
  const valid = user?.password_hash ? await verifyPassword(password, user.password_hash) : await burnPasswordCheck(password);
  if (!valid) {
    await recordFailure(email); // Throws 429 once the account is locked.
    // Same answer for "no such account" and "wrong password", so emails cannot be probed.
    throw new HttpError(401, "Invalid email or password");
  }

  await clearFailures(email);
  await logIn(req, res, user.id);
  res.json({ ...toAuthUser(user), basicDetails: toBasicDetails(user) });

  // Old scrypt hashes become Argon2id, without making this sign-in wait for it.
  if (needsRehash(user.password_hash)) {
    hashPassword(password)
      .then(hash => query("UPDATE users SET password_hash = $2 WHERE id = $1 AND password_hash = $3", [user.id, hash, user.password_hash]))
      .catch(err => console.error("Password rehash failed:", err.message));
  }
};

router.post(["/post-jwt-login", "/post-fake-login"], loginLimiter, login);

router.post(["/post-jwt-register", "/post-fake-register"], authLimiter, async (req, res) => {
  const email = readEmail(req.body?.email);
  const password = readNewPassword(req.body?.password);
  const name = text(req.body?.username ?? req.body?.name, "name", { max: 100 }) || email.split("@")[0];
  const { firstName, lastName } = splitName(name);
  let userId;
  try {
    userId = await createPasswordUser({ email, firstName, lastName, passwordHash: await hashPassword(password) });
  } catch (err) {
    if (err instanceof AuthError && err.code === "email_taken") {
      throw new HttpError(409, "An account with this email already exists");
    }
    throw err;
  }
  sendVerificationEmail({ id: userId, email, first_name: firstName }).catch(err =>
    console.error("Verification email failed:", err.message),
  );
  res.status(201).json({ ok: true, message: "Registration successful. Check your email to confirm it, then sign in." });
});

/** The link in the confirmation email. Verifies, then sends the browser to the app. */
router.get("/auth/verify-email", authLimiter, async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const userId = token
    ? await tx(async client => {
        const id = await consumeEmailToken(client, token, "verify_email");
        if (id) await client.query("UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1", [id]);
        return id;
      })
    : null;
  const target = req.userId ? "/dashboard" : "/auth-login";
  res.redirect(`${config.frontendUrl}${target}?${userId ? "verified=1" : "error=verify_link_invalid"}`);
});

router.post("/auth/resend-verification", authLimiter, requireUser, loadUser, async (req, res) => {
  if (req.user.email_verified_at) return res.json({ ok: true, message: "Your email is already confirmed." });
  if (req.user.email.endsWith(".invalid")) throw badRequest("This account has no email address to confirm");
  await sendVerificationEmail(req.user);
  res.json({ ok: true, message: "We sent you a new confirmation link." });
});

router.post(["/jwt-forget-pwd", "/fake-forget-pwd"], authLimiter, async (req, res) => {
  const email = readEmail(req.body?.email);
  const user = await findUserByEmail(email);
  if (user && !user.email.endsWith(".invalid")) {
    const token = await issueEmailToken(user.id, "reset", RESET_TTL_MS);
    const link = `${config.frontendUrl}/auth-reset-password?token=${encodeURIComponent(token)}`;
    await sendMail({
      to: user.email,
      subject: "Reset your DevFlow password",
      text: `Hi ${user.first_name || "there"},\n\nUse this link to choose a new password. It expires in 1 hour.\n\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
    });
  }
  // Same answer whether or not the account exists.
  res.json("If an account exists for that email, a reset link is on its way.");
});

router.post("/auth/reset-password", authLimiter, async (req, res) => {
  const token = text(req.body?.token, "token", { max: 200, required: true });
  const password = readNewPassword(req.body?.password);
  const passwordHash = await hashPassword(password);

  const userId = await tx(async client => {
    const id = await consumeEmailToken(client, token, "reset");
    if (!id) throw badRequest("This reset link is invalid or has expired");
    // Opening the emailed link also proves the email belongs to them.
    await client.query(
      "UPDATE users SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, now()), updated_at = now() WHERE id = $1",
      [id, passwordHash],
    );
    await client.query("DELETE FROM password_reset_tokens WHERE user_id = $1 AND purpose = 'reset' AND used_at IS NULL", [id]);
    return id;
  });
  await revokeUserSessions(userId);
  const user = await one("SELECT email FROM users WHERE id = $1", [userId]);
  if (user) await clearFailures(user.email);
  res.json({ ok: true, message: "Password updated. You can sign in now." });
});

router.put("/user-change-password", authLimiter, requireUser, async (req, res) => {
  const password = readNewPassword(req.body?.password);
  const row = await one("SELECT password_hash FROM users WHERE id = $1", [req.userId]);
  // Accounts created with Google/GitHub have no password yet and may set one.
  if (row.password_hash && !(await verifyPassword(String(req.body?.oldPassword || ""), row.password_hash))) {
    throw badRequest("Your current password is not correct");
  }
  await query("UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1", [req.userId, await hashPassword(password)]);
  await revokeUserSessions(req.userId, req.auth.sessionId);
  res.json("Password changed");
});

/* ─── Devices (active sessions) ────────────────────────────── */

router.get("/api/auth/sessions", requireUser, async (req, res) => {
  const sessions = await listSessions(req.userId);
  res.json({
    sessions: sessions.map(s => ({
      id: s.id,
      current: s.id === req.auth.sessionId,
      created_at: new Date(s.created_at).toISOString(),
      last_seen_at: new Date(s.last_seen_at).toISOString(),
      expires_at: new Date(s.expires_at).toISOString(),
      ip: s.ip,
      user_agent: s.user_agent,
    })),
  });
});

router.delete("/api/auth/sessions/:id", requireUser, async (req, res) => {
  const id = idParam(req.params.id, "id");
  if (!(await revokeSession(id, req.userId))) throw notFound("session_not_found");
  if (id === req.auth.sessionId) await logOut(req, res);
  res.json({ ok: true });
});

/** "Sign out everywhere else". */
router.post("/api/auth/sessions/revoke-others", requireUser, async (req, res) => {
  const count = await revokeUserSessions(req.userId, req.auth.sessionId);
  res.json({ ok: true, signed_out: count });
});

/* ─── OAuth helpers ────────────────────────────────────────── */

const loginError = (res, code) => res.redirect(`${config.frontendUrl}/auth-login?error=${encodeURIComponent(code)}`);

const fetchJson = async (url, options = {}) => {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(10_000) });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${url} answered ${res.status}: ${JSON.stringify(body)?.slice(0, 200)}`);
  return body;
};

const finishOAuth = async (req, res, provider, profile, connectUserId) => {
  let userId;
  try {
    userId = await signInWithProvider({ provider, ...profile, currentUserId: connectUserId });
  } catch (err) {
    if (err instanceof AuthError) return loginError(res, err.code);
    throw err;
  }
  if (connectUserId) return res.redirect(`${config.frontendUrl}/dashboard?${provider}=connected`);
  if (profile.email) await clearFailures(profile.email);
  await logIn(req, res, userId);
  res.redirect(`${config.frontendUrl}/login/callback`);
};

/* ─── Google ───────────────────────────────────────────────── */

const googleRedirectUri = () => `${config.publicUrl}/auth/google/callback.php`;

router.get(["/auth/google/index.php", "/auth/google"], authLimiter, (req, res) => {
  if (!googleEnabled()) return loginError(res, "google_not_configured");
  const state = issueOAuthState(res, "google");
  res.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: config.google.clientId,
      redirect_uri: googleRedirectUri(),
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
    })}`,
  );
});

router.get("/auth/google/callback.php", authLimiter, async (req, res) => {
  if (req.query.error) return loginError(res, `google_${req.query.error}`);
  if (!consumeOAuthState(req, res, "google")) return loginError(res, "google_invalid_state");
  if (!req.query.code) return loginError(res, "google_no_code");

  let profile;
  try {
    const token = await fetchJson("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(req.query.code),
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: googleRedirectUri(),
        grant_type: "authorization_code",
      }),
    });
    profile = await fetchJson("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
  } catch (err) {
    console.error("Google sign-in failed:", err.message);
    return loginError(res, "google_failed");
  }
  await finishOAuth(
    req,
    res,
    "google",
    {
      providerUserId: String(profile.sub),
      email: profile.email,
      emailVerified: profile.email_verified === true,
      name: profile.name || `${profile.given_name || ""} ${profile.family_name || ""}`,
      avatar: profile.picture,
    },
    null, // Google is only used to sign in, not to "connect".
  );
});

/* ─── GitHub (sign in, or connect to an existing account) ──── */

const githubRedirectUri = () => `${config.publicUrl}/auth/github/callback.php`;
const GITHUB_HEADERS = { Accept: "application/vnd.github+json", "User-Agent": "DevFlow" };

router.get(["/auth/github/index.php", "/auth/github"], authLimiter, (req, res) => {
  if (!githubEnabled()) return loginError(res, "github_not_configured");
  // Signed in already: this links GitHub to the current account.
  const state = issueOAuthState(res, "github", req.userId ?? null);
  res.redirect(
    `https://github.com/login/oauth/authorize?${new URLSearchParams({
      client_id: config.github.clientId,
      redirect_uri: githubRedirectUri(),
      scope: "repo read:user user:email",
      state,
      allow_signup: "true",
    })}`,
  );
});

router.get("/auth/github/callback.php", authLimiter, async (req, res) => {
  if (req.query.error) return loginError(res, `github_${req.query.error}`);
  const pending = consumeOAuthState(req, res, "github");
  if (!pending) return loginError(res, "github_invalid_state");
  if (!req.query.code) return loginError(res, "github_no_code");
  // Connect only if the same person is still signed in on this browser.
  const connectUserId = pending.connectUserId && pending.connectUserId === req.userId ? req.userId : null;

  let accessToken;
  let ghUser;
  let primary;
  try {
    const token = await fetchJson("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: config.github.clientId,
        client_secret: config.github.clientSecret,
        code: String(req.query.code),
        redirect_uri: githubRedirectUri(),
      }),
    });
    accessToken = token.access_token;
    if (!accessToken) throw new Error(`no access token: ${token.error || "unknown"}`);
    const auth = { ...GITHUB_HEADERS, Authorization: `Bearer ${accessToken}` };
    ghUser = await fetchJson("https://api.github.com/user", { headers: auth });
    const emails = await fetchJson("https://api.github.com/user/emails", { headers: auth }).catch(() => []);
    primary = Array.isArray(emails) ? emails.find(e => e.primary && e.verified) : null;
  } catch (err) {
    console.error("GitHub sign-in failed:", err.message);
    return loginError(res, "github_failed");
  }
  await finishOAuth(
    req,
    res,
    "github",
    {
      providerUserId: String(ghUser.id),
      email: primary?.email || null,
      emailVerified: !!primary,
      name: ghUser.name || ghUser.login,
      avatar: ghUser.avatar_url,
      username: ghUser.login,
      accessToken,
    },
    connectUserId,
  );
});

/* ─── Session ──────────────────────────────────────────────── */

router.get("/auth/me.php", requireUser, loadUser, async (req, res) => {
  res.json(await sessionPayload(req.user));
});

router.all("/auth/logout.php", async (req, res) => {
  await logOut(req, res);
  if (req.method === "GET" && req.accepts(["json", "html"]) === "html") {
    return res.redirect(`${config.frontendUrl}/auth-login`);
  }
  res.json({ ok: true });
});

export default router;
