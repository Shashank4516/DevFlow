import crypto from "node:crypto";
import { promisify } from "node:util";
import { config } from "../config.js";
import { HttpError } from "./http.js";

const scrypt = promisify(crypto.scrypt);

/*
 * Argon2 engines, best first:
 *  1. the `argon2` package (reference C code on the libuv pool): scales with threads,
 *     ~300 hashes/s on 8 threads;
 *  2. Node's built-in crypto.argon2 (24.7+): same results, but runs one hash at a time
 *     (~75/s), so only a fallback if the native package cannot load on a platform.
 * Both read and write the standard PHC string, so hashes work with either.
 */
const argon2Package = await import("argon2").then(m => m.default ?? m).catch(() => null);
const builtinArgon2 = crypto.argon2 ? promisify(crypto.argon2) : null;
const argon2 = argon2Package || builtinArgon2;

/* ─── Passwords ────────────────────────────────────────────── */

// Argon2id with the OWASP-recommended minimum: 19 MiB, 2 passes, 1 lane (~15-20 ms).
// Stored in the standard PHC string format, so any Argon2 library can verify it:
//   $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>
export const ARGON2 = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 };

// Hashes made before Argon2 (scrypt N=2^15): still accepted, and upgraded at the next sign-in.
const LEGACY_SCRYPT_MAXMEM = 64 * 1024 * 1024;

if (!argon2Package) {
  console.warn(
    builtinArgon2
      ? "The argon2 package could not load: using Node's built-in Argon2, which hashes one password at a time."
      : "No Argon2 available (needs the argon2 package or Node 24.7+): new passwords use scrypt.",
  );
}

const b64 = buf => buf.toString("base64").replace(/=+$/, "");

/*
 * Hashing runs on libuv's small thread pool. A queue caps how many hashes run at once, so a
 * login burst cannot starve DNS lookups and file reads that share the pool, and it sheds load
 * with a 503 instead of letting every request slow down.
 */
let active = 0;
const waiting = [];
const MAX_WAITING = config.hashConcurrency * 50;
const MAX_WAIT_MS = 10_000;
const busy = () => new HttpError(503, "The server is busy. Please try again in a moment.");

const withHashSlot = async fn => {
  if (active >= config.hashConcurrency) {
    if (waiting.length >= MAX_WAITING) throw busy();
    await new Promise((resolve, reject) => {
      const entry = { resolve };
      entry.timer = setTimeout(() => {
        waiting.splice(waiting.indexOf(entry), 1);
        reject(busy());
      }, MAX_WAIT_MS);
      waiting.push(entry);
    });
  }
  active += 1;
  try {
    return await fn();
  } finally {
    active -= 1;
    const next = waiting.shift();
    if (next) {
      clearTimeout(next.timer);
      next.resolve();
    }
  }
};

export const hashStats = () => ({ active, waiting: waiting.length, limit: config.hashConcurrency });

/** Raw Argon2id tag with Node's built-in implementation (fallback engine). */
const builtinArgon2Hash = (password, salt, params) =>
  builtinArgon2("argon2id", {
    message: Buffer.from(password, "utf8"),
    nonce: salt,
    memory: params.memory,
    passes: params.passes,
    parallelism: params.parallelism,
    tagLength: params.tagLength,
  });

export const hashPassword = password =>
  withHashSlot(async () => {
    if (argon2Package) {
      return argon2Package.hash(password, {
        type: argon2Package.argon2id,
        memoryCost: ARGON2.memory,
        timeCost: ARGON2.passes,
        parallelism: ARGON2.parallelism,
        hashLength: ARGON2.tagLength,
      });
    }
    const salt = crypto.randomBytes(16);
    if (builtinArgon2) {
      const hash = await builtinArgon2Hash(password, salt, ARGON2);
      return `$argon2id$v=19$m=${ARGON2.memory},t=${ARGON2.passes},p=${ARGON2.parallelism}$${b64(salt)}$${b64(hash)}`;
    }
    const hash = await scrypt(password, salt, 64, { N: 2 ** 15, r: 8, p: 1, maxmem: LEGACY_SCRYPT_MAXMEM });
    return ["scrypt", 2 ** 15, 8, 1, salt.toString("base64"), hash.toString("base64")].join("$");
  });

const ARGON2_PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

const parseArgon2 = stored => {
  const m = ARGON2_PHC.exec(stored);
  if (!m) return null;
  return {
    params: { memory: Number(m[1]), passes: Number(m[2]), parallelism: Number(m[3]) },
    salt: Buffer.from(m[4], "base64"),
    hash: Buffer.from(m[5], "base64"),
  };
};

export const verifyPassword = (password, stored) =>
  withHashSlot(async () => {
    if (!stored || typeof password !== "string") return false;
    if (stored.startsWith("$argon2id$")) {
      const parsed = parseArgon2(stored);
      if (!parsed) return false;
      if (argon2Package) return argon2Package.verify(stored, password); // Constant-time inside.
      if (!builtinArgon2) return false;
      const actual = await builtinArgon2Hash(password, parsed.salt, { ...parsed.params, tagLength: parsed.hash.length });
      return crypto.timingSafeEqual(actual, parsed.hash);
    }
    const [scheme, N, r, p, saltB64, hashB64] = stored.split("$");
    if (scheme !== "scrypt") return false;
    const expected = Buffer.from(hashB64, "base64");
    const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length, {
      N: Number(N),
      r: Number(r),
      p: Number(p),
      maxmem: LEGACY_SCRYPT_MAXMEM,
    });
    return crypto.timingSafeEqual(actual, expected);
  });

/** True when a stored hash uses an older algorithm or weaker settings than today's. */
export const needsRehash = stored => {
  if (!argon2) return false;
  const parsed = stored?.startsWith("$argon2id$") ? parseArgon2(stored) : null;
  if (!parsed) return true;
  return parsed.params.memory < ARGON2.memory || parsed.params.passes < ARGON2.passes || parsed.hash.length < ARGON2.tagLength;
};

// Compared against when an email is unknown, so a missing account takes as long as a wrong password.
let dummyHash;
export const burnPasswordCheck = async password => {
  dummyHash ??= await hashPassword("not-a-real-password");
  await verifyPassword(password, dummyHash);
  return false;
};

/* ─── Random tokens ────────────────────────────────────────── */

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");

export const sha256 = value => crypto.createHash("sha256").update(value).digest("hex");

export const safeEqual = (a, b) => {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};

/** HMAC-SHA256 with the session secret, base64url. Used to sign short-lived cookies. */
export const hmac = value => crypto.createHmac("sha256", config.sessionSecret).update(value).digest("base64url");

/* ─── Encrypting stored secrets (GitHub tokens) ────────────── */

const encryptionKey = (() => {
  const raw = config.tokenEncryptionKey.trim();
  const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (key.length !== 32) {
    console.error("TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes (64 hex characters).");
    process.exit(1);
  }
  return key;
})();

/** AES-256-GCM. Output: "v1.iv.tag.ciphertext", all base64url. */
export const encrypt = plaintext => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey, iv);
  const body = Buffer.concat([cipher.update(String(plaintext), "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), body].map(p => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
};

export const decrypt = payload => {
  if (!payload) return null;
  const [version, iv, tag, body] = payload.split(".");
  if (version !== "v1") return null;
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null; // Wrong key or tampered value: treat as "not connected".
  }
};
