import { config } from "../config.js";

/**
 * Files on this server are stored as paths ("/uploads/<uuid>", or "/static/..." for the demo
 * avatars) and sent to the app as full URLs.
 */
export const fileUrl = value =>
  typeof value === "string" && (value.startsWith("/uploads/") || value.startsWith("/static/"))
    ? `${config.publicUrl}${value}`
    : value;

/** The reverse: accepts a full URL of this server and returns the stored path. */
export const filePath = value => {
  if (typeof value !== "string") return value;
  return value.startsWith(`${config.publicUrl}/uploads/`) ? value.slice(config.publicUrl.length) : value;
};
