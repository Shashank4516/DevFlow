import cors from "cors";
import helmet from "helmet";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { config } from "./config.js";
import { HttpError } from "./lib/http.js";
import { findUserById } from "./lib/users.js";
import {
  SESSION_COOKIE,
  clearSessionCookie,
  createSession,
  parseCookies,
  refreshCookie,
  resolveSession,
  revokeSession,
  touchSession,
} from "./lib/sessions.js";

/* ─── Origins ──────────────────────────────────────────────── */

const LOOPBACK = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export const isAllowedOrigin = origin =>
  config.allowedOrigins.includes(origin) || (config.allowLoopbackOrigins && LOOPBACK.test(origin));

export const corsMiddleware = cors({
  origin: (origin, cb) => cb(null, !origin || isAllowedOrigin(origin)),
  credentials: true,
  maxAge: 600,
});

/**
 * CSRF protection. Session cookies are sent cross-site (SameSite=None in production), so
 * every request that changes data must come from an allowed origin. Browsers always send
 * `Origin` on cross-site POST/PUT/DELETE. Requests without it (curl, server-to-server) carry
 * no browser cookies of a victim, so they are let through.
 */
export const originGuard = (req, _res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin && !isAllowedOrigin(origin)) return next(new HttpError(403, "origin_not_allowed"));
  next();
};

export const securityHeaders = helmet({
  // Images and uploads are loaded by the React app from another origin.
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
});

/* ─── Rate limits ──────────────────────────────────────────── */

const limitHandler = (_req, res) => res.status(429).json({ error: "too_many_requests" });

const limiter = options =>
  rateLimit({ standardHeaders: "draft-8", legacyHeaders: false, handler: limitHandler, ...options });

/** Sign-up, password reset, OAuth start: 20 per 15 minutes per IP. */
export const authLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: config.isTest ? 1000 : 20 });

/**
 * Sign-in: 30 failed attempts per 15 minutes per IP. Successful sign-ins do not count, so a
 * whole office behind one IP is not locked out. Per-account limits: lib/loginThrottle.js.
 */
export const loginLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: config.isTest ? 1000 : 30,
  skipSuccessfulRequests: true,
});

/** Flood guard before any session lookup: 3000 requests per minute per IP. */
export const ipLimiter = limiter({ windowMs: 60 * 1000, limit: config.isTest ? 1_000_000 : 3000 });

/**
 * Everyday limit, per signed-in user (per IP when signed out), so people sharing an IP do not
 * share one budget. An open chat polls about once a second; 600 a minute leaves plenty of room.
 */
export const apiLimiter = limiter({
  windowMs: 60 * 1000,
  limit: config.isTest ? 100_000 : 600,
  keyGenerator: req => (req.userId ? `user:${req.userId}` : `ip:${ipKeyGenerator(req.ip)}`),
});

/* ─── Sessions ─────────────────────────────────────────────── */

/**
 * Reads the session cookie, if any. Sets `req.userId`, `req.auth` and `req.getUser()` for a
 * valid session. Most requests are answered from the in-memory session cache, without a
 * database query; the user row is only loaded by routes that call `req.getUser()`.
 */
export const authenticate = async (req, res, next) => {
  req.getUser = async () => {
    if (!req.userId) return null;
    req.user ??= await findUserById(req.userId);
    return req.user;
  };
  const token = parseCookies(req.get("cookie"))[SESSION_COOKIE];
  if (!token) return next();
  const session = await resolveSession(token);
  if (!session) {
    clearSessionCookie(res); // Expired or revoked: stop the browser sending it.
    return next();
  }
  req.auth = { sessionId: session.sessionId, hash: session.hash };
  req.userId = session.userId;
  const extendedTo = touchSession(session, req);
  if (extendedTo) refreshCookie(res, token, extendedTo);
  next();
};

/** Starts a fresh session for `userId`, ending the one this browser had (no session fixation). */
export const logIn = async (req, res, userId) => {
  if (req.auth?.sessionId) await revokeSession(req.auth.sessionId);
  const session = await createSession(req, res, userId);
  req.auth = { sessionId: session.sessionId, hash: session.hash };
  req.userId = userId;
  req.user = undefined;
};

export const logOut = async (req, res) => {
  if (req.auth?.sessionId) await revokeSession(req.auth.sessionId);
  req.auth = undefined;
  req.userId = undefined;
  clearSessionCookie(res);
};

/* ─── Signed-in guard ──────────────────────────────────────── */

/** Answers 401 unless the request has a valid session. */
export const requireUser = (req, _res, next) => {
  if (!req.userId) return next(new HttpError(401, "not_authenticated"));
  next();
};

/** For routes that need the profile: loads `req.user`, or 401 if the account is gone. */
export const loadUser = async (req, res, next) => {
  const user = await req.getUser();
  if (!user) {
    await logOut(req, res);
    return next(new HttpError(401, "not_authenticated"));
  }
  next();
};
