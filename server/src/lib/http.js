/** Throw from a route to answer with `{ error: code }` and the given status. */
export class HttpError extends Error {
  constructor(status, code, details) {
    super(code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = code => new HttpError(400, code);
export const forbidden = (code = "forbidden") => new HttpError(403, code);
export const notFound = (code = "not_found") => new HttpError(404, code);

/* ─── Reading input ────────────────────────────────────────── */

/** A positive integer id, or throws 400 with `${name}_required`. */
export const idParam = (value, name) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw badRequest(`${name}_required`);
  return n;
};

/** A trimmed string no longer than `max`. `required` makes an empty value a 400. */
export const text = (value, name, { max = 2000, required = false } = {}) => {
  const s = typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
  if (required && !s) throw badRequest(`${name}_required`);
  if (s.length > max) throw badRequest(`${name}_too_long`);
  return s;
};
