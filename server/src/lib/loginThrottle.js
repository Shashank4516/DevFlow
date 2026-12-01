/**
 * Per-account brute-force protection, shared by every server through Postgres.
 *
 * The per-IP rate limit stops one machine; this stops many machines guessing one account.
 * It is keyed by the email that was typed, whether or not that account exists, so a lockout
 * never reveals which emails are registered. Only failures are written.
 */
import { config } from "../config.js";
import { one, query } from "../db.js";
import { HttpError } from "./http.js";

const { maxFailures, lockMinutes } = config.loginLock;
const WINDOW_MINUTES = lockMinutes;

const key = email => String(email).trim().toLowerCase().slice(0, 254);

const lockedError = until => {
  const minutes = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000));
  return new HttpError(429, `Too many failed sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`, {
    retry_after_seconds: minutes * 60,
  });
};

/** Throws 429 while the email is locked. Call before checking the password. */
export const assertNotLocked = async email => {
  const row = await one("SELECT locked_until FROM auth_login_failures WHERE email = $1 AND locked_until > now()", [key(email)]);
  if (row) throw lockedError(row.locked_until);
};

/** Records a failed attempt; locks the email after `maxFailures` within the window. */
export const recordFailure = async email => {
  const row = await one(
    `INSERT INTO auth_login_failures (email, failures, window_started) VALUES ($1, 1, now())
     ON CONFLICT (email) DO UPDATE SET
       failures = CASE WHEN auth_login_failures.window_started < now() - make_interval(mins => $2)
                       THEN 1 ELSE auth_login_failures.failures + 1 END,
       window_started = CASE WHEN auth_login_failures.window_started < now() - make_interval(mins => $2)
                             THEN now() ELSE auth_login_failures.window_started END
     RETURNING failures`,
    [key(email), WINDOW_MINUTES],
  );
  if (row.failures >= maxFailures) {
    const locked = await one(
      `UPDATE auth_login_failures SET locked_until = now() + make_interval(mins => $2), failures = 0, window_started = now()
        WHERE email = $1 RETURNING locked_until`,
      [key(email), lockMinutes],
    );
    throw lockedError(locked.locked_until);
  }
};

export const clearFailures = email => query("DELETE FROM auth_login_failures WHERE email = $1", [key(email)]);
