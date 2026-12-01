/**
 * OAuth `state` lives in a short-lived signed cookie instead of a database session, so
 * opening the Google/GitHub sign-in page creates no database row (bots cannot fill a table).
 *
 * SameSite=Lax: the browser still sends it when Google/GitHub redirect back (a top-level
 * GET), but not on cross-site sub-requests.
 */
import { config } from "../config.js";
import { hmac, randomToken, safeEqual } from "./crypto.js";
import { parseCookies } from "./sessions.js";

const COOKIE = "devflow_oauth";
const MAX_AGE_MS = 10 * 60 * 1000;
// The path the browser sees: "/auth", or "/backend/auth" behind the Vercel proxy.
const authPath = `${new URL(config.publicUrl).pathname.replace(/\/$/, "")}/auth`;
const options = {
  httpOnly: true,
  secure: config.isProduction || config.cookieSameSite === "none",
  sameSite: "lax",
  path: authPath,
};

/** Starts an attempt. `connectUserId`: the signed-in user linking GitHub to their account. */
export const issueOAuthState = (res, provider, connectUserId = null) => {
  const state = randomToken(24);
  const payload = Buffer.from(JSON.stringify({ p: provider, s: state, u: connectUserId, t: Date.now() })).toString("base64url");
  res.cookie(COOKIE, `${payload}.${hmac(payload)}`, { ...options, maxAge: MAX_AGE_MS });
  return state;
};

/** Checks the callback's `state` against the cookie and clears it. Returns `{ connectUserId }` or null. */
export const consumeOAuthState = (req, res, provider) => {
  const raw = parseCookies(req.get("cookie"))[COOKIE];
  res.clearCookie(COOKIE, options);
  if (!raw || typeof req.query.state !== "string") return null;
  const [payload, signature] = raw.split(".");
  if (!payload || !signature || !safeEqual(signature, hmac(payload))) return null;
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (data.p !== provider || Date.now() - data.t > MAX_AGE_MS || !safeEqual(data.s, req.query.state)) return null;
  return { connectUserId: data.u ?? null };
};
