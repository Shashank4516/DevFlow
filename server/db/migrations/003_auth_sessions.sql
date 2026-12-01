-- Faster, safer sign-in sessions (see src/lib/sessions.js).
--
-- The express-session table stored the user id inside JSON, wrote to the row on every
-- request, and could only find a user's sessions by scanning every row. Its sessions are
-- dropped: everyone signs in once more after this migration.

DROP TABLE IF EXISTS sessions;

CREATE TABLE auth_sessions (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- sha256 of the cookie token. The token itself is never stored, so a database leak
  -- cannot be replayed as live sessions.
  token_hash           TEXT        NOT NULL UNIQUE,
  user_id              BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at           TIMESTAMPTZ NOT NULL,   -- idle limit, extended while the session is used
  absolute_expires_at  TIMESTAMPTZ NOT NULL,   -- hard limit, never extended
  ip                   TEXT,
  user_agent           TEXT
);
CREATE INDEX auth_sessions_user_idx ON auth_sessions (user_id);
CREATE INDEX auth_sessions_expires_idx ON auth_sessions (expires_at);

-- Failed sign-ins per email address, shared by every server instance. Keyed by the email
-- typed (whether or not an account exists), so the lockout reveals nothing.
CREATE TABLE auth_login_failures (
  email            TEXT        PRIMARY KEY,
  failures         INTEGER     NOT NULL DEFAULT 0,
  window_started   TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until     TIMESTAMPTZ
);

-- Email verification.
ALTER TABLE users ADD COLUMN email_verified_at TIMESTAMPTZ;
-- Accounts created by Google/GitHub with a real (provider-verified) email count as verified.
UPDATE users u SET email_verified_at = u.created_at
 WHERE u.email NOT LIKE '%.invalid'
   AND EXISTS (SELECT 1 FROM user_identities i WHERE i.user_id = u.id);

-- One table for single-use email links: password reset and email verification.
ALTER TABLE password_reset_tokens ADD COLUMN purpose TEXT NOT NULL DEFAULT 'reset'
  CHECK (purpose IN ('reset', 'verify_email'));
CREATE INDEX password_reset_tokens_expires_idx ON password_reset_tokens (expires_at);
