import { one, query, tx } from "../db.js";
import { encrypt } from "./crypto.js";
import { fileUrl } from "./files.js";
import { revokeUserSessions } from "./sessions.js";

export const USER_COLUMNS = `
  u.id, u.email, u.first_name, u.last_name, u.profile_image, u.cover_image, u.title,
  u.description, u.location, u.profile_tag, u.last_seen_at, u.email_verified_at,
  u.password_hash IS NOT NULL AS has_password`;

export const fullName = u => `${u.first_name || ""} ${u.last_name || ""}`.trim();

export const initials = u =>
  ((u.first_name || "").charAt(0) + (u.last_name || "").charAt(0)).toUpperCase() || "?";

/** Splits "Ada Lovelace King" into first "Ada" and last "Lovelace King". */
export const splitName = name => {
  const [first = "", ...rest] = String(name || "").trim().split(/\s+/);
  return { firstName: first, lastName: rest.join(" ") };
};

/* ─── Shapes the React app expects ─────────────────────────── */

/** Stored by the app as `authUser` in localStorage. */
export const toAuthUser = u => ({
  id: u.id,
  uid: String(u.id),
  email: u.email,
  displayName: fullName(u),
  firstName: u.first_name,
  lastName: u.last_name,
  profileImage: fileUrl(u.profile_image) || "",
  photoURL: fileUrl(u.profile_image) || "",
});

/** The profile card and settings form. */
export const toBasicDetails = u => ({
  firstName: u.first_name,
  lastName: u.last_name,
  fullName: fullName(u),
  title: u.title || "",
  description: u.description || "",
  email: u.email,
  location: u.location || "",
  avatar: fileUrl(u.profile_image) || "",
  profile: fileUrl(u.profile_image) || "",
  coverImage: fileUrl(u.cover_image) || "",
  profileTag: u.profile_tag || "",
  emailVerified: !!u.email_verified_at,
});

/** What other people see about a user: never their email or private settings. */
export const toPublicUser = u => ({
  id: u.id,
  firstName: u.first_name,
  lastName: u.last_name,
  profileImage: fileUrl(u.profile_image) || null,
});

/* ─── Lookups ──────────────────────────────────────────────── */

export const findUserById = id => one(`SELECT ${USER_COLUMNS} FROM users u WHERE u.id = $1`, [id]);

export const findUserByEmail = email =>
  one(`SELECT ${USER_COLUMNS}, u.password_hash FROM users u WHERE lower(u.email) = lower($1)`, [email]);

/* ─── Profile tags (Discord style: slug#1234) ──────────────── */

const tagSlug = name => {
  const slug = String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20);
  return slug || "user";
};

/** Assigns a unique profile tag if the user has none. Safe to call repeatedly. */
export const ensureProfileTag = async (client, userId, name) => {
  const slug = tagSlug(name);
  for (let attempt = 0; attempt < 50; attempt++) {
    const tag = `${slug}#${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
    const res = await client.query(
      `UPDATE users SET profile_tag = $2
         WHERE id = $1 AND profile_tag IS NULL
           AND NOT EXISTS (SELECT 1 FROM users WHERE profile_tag = $2)
       RETURNING profile_tag`,
      [userId, tag],
    );
    if (res.rowCount) return;
    const existing = await client.query("SELECT profile_tag FROM users WHERE id = $1", [userId]);
    if (existing.rows[0]?.profile_tag) return;
  }
  throw new Error("Could not allocate a profile tag");
};

/* ─── Creating users ───────────────────────────────────────── */

export class AuthError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export const createPasswordUser = ({ email, firstName, lastName, passwordHash }) =>
  tx(async client => {
    const { rows } = await client.query(
      `INSERT INTO users (email, first_name, last_name, password_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [email, firstName, lastName, passwordHash],
    );
    if (!rows[0]) throw new AuthError("email_taken", 409);
    await ensureProfileTag(client, rows[0].id, `${firstName}${lastName}`);
    return rows[0].id;
  });

/**
 * Signs in (or connects) a Google / GitHub account. Rules:
 *  1. `currentUserId` set: link the identity to that user (the "Connect GitHub" button).
 *  2. Identity already linked: that user.
 *  3. A user with the same email exists and the provider verified the email: link to them.
 *  4. Otherwise create a new user.
 * Returns the user id.
 */
export const signInWithProvider = async ({
  provider,
  providerUserId,
  email,
  emailVerified,
  name,
  avatar,
  username = null,
  accessToken = null,
  currentUserId = null,
}) => {
  const result = await tx(async client => {
    const tokenEnc = accessToken ? encrypt(accessToken) : null;
    const linked = (
      await client.query("SELECT user_id FROM user_identities WHERE provider = $1 AND provider_user_id = $2", [
        provider,
        providerUserId,
      ])
    ).rows[0];

    let userId;
    let wipedPassword = false;
    if (currentUserId) {
      if (linked && linked.user_id !== currentUserId) throw new AuthError(`${provider}_account_in_use`, 409);
      userId = currentUserId;
    } else if (linked) {
      userId = linked.user_id;
    } else if (email && emailVerified) {
      const existing = (
        await client.query(
          "SELECT id, email_verified_at, password_hash IS NOT NULL AS has_password FROM users WHERE lower(email) = lower($1) FOR UPDATE",
          [email],
        )
      ).rows[0];
      if (existing && !existing.email_verified_at && existing.has_password) {
        // Account pre-hijacking guard: anyone can register a password account for an email
        // they do not own. Google/GitHub just proved who owns it, so a password set before the
        // email was verified is not trusted: it is removed and that account's sessions end.
        // The owner can set a new password with "Forgot password".
        await client.query("UPDATE users SET password_hash = NULL, updated_at = now() WHERE id = $1", [existing.id]);
        wipedPassword = true;
      }
      userId = existing?.id;
    }

    if (userId && email && emailVerified) {
      // The provider verified this email for this person: mark it verified if it is theirs.
      await client.query(
        "UPDATE users SET email_verified_at = now() WHERE id = $1 AND email_verified_at IS NULL AND lower(email) = lower($2)",
        [userId, email],
      );
    }

    if (!userId) {
      const { firstName, lastName } = splitName(name || username || "");
      const placeholderEmail = `${provider}-${providerUserId}@users.devflow.invalid`;
      const realEmail = email && emailVerified;
      const { rows } = await client.query(
        `INSERT INTO users (email, first_name, last_name, profile_image, email_verified_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT DO NOTHING
         RETURNING id`,
        [realEmail ? email : placeholderEmail, firstName, lastName, avatar || null, realEmail ? new Date() : null],
      );
      if (!rows[0]) throw new AuthError("email_taken", 409); // Unverified email that someone else owns.
      userId = rows[0].id;
      await ensureProfileTag(client, userId, name || username);
    } else if (avatar) {
      // Use the provider photo only if the user has not picked one.
      await client.query("UPDATE users SET profile_image = $2 WHERE id = $1 AND profile_image IS NULL", [userId, avatar]);
    }

    await client.query(
      `INSERT INTO user_identities (user_id, provider, provider_user_id, username, access_token_enc)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, provider) DO UPDATE SET
         provider_user_id = EXCLUDED.provider_user_id,
         username         = EXCLUDED.username,
         access_token_enc = COALESCE(EXCLUDED.access_token_enc, user_identities.access_token_enc),
         updated_at       = now()`,
      [userId, provider, providerUserId, username, tokenEnc],
    );
    return { userId, wipedPassword };
  });
  // After commit, so no server can re-read the old sessions from the database meanwhile.
  if (result.wipedPassword) await revokeUserSessions(result.userId);
  return result.userId;
};

/* ─── Settings ─────────────────────────────────────────────── */

export const DEFAULT_SETTINGS = {
  status: "Active",
  theme: { image: "bgimg-radio5" },
  privacy: {
    displayprofilePhoto: "selected",
    displayLastSeen: true,
    displayStatus: "everyone",
    readReceipts: true,
    displayGroups: "everyone",
  },
  security: { securityNotification: false },
};

export const getSettings = async userId => {
  const row = await one("SELECT settings FROM user_settings WHERE user_id = $1", [userId]);
  return { ...DEFAULT_SETTINGS, ...(row?.settings || {}) };
};

export const githubIdentity = userId =>
  one("SELECT username, access_token_enc FROM user_identities WHERE user_id = $1 AND provider = 'github'", [userId]);

export const touchLastSeen = userId => query("UPDATE users SET last_seen_at = now() WHERE id = $1", [userId]);
