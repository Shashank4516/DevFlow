/**
 * File uploads for chat attachments and profile photos.
 *
 * Files are stored in Postgres (`uploads` table) so they survive redeploys: Railway
 * wipes the container's disk on every deploy. The type is detected from the file's
 * first bytes, not trusted from the browser, and only a fixed list of types is allowed.
 */
import { Router } from "express";
import multer from "multer";
import { config } from "../config.js";
import { one } from "../db.js";
import { HttpError, badRequest, notFound } from "../lib/http.js";
import { requireUser } from "../middleware.js";

const router = Router();

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.uploadMaxBytes, files: 2 },
  defParamCharset: "utf8", // Browsers send file names as UTF-8; multer's default (latin1) garbles "résumé.pdf".
});

/* ─── Type detection ───────────────────────────────────────── */

const startsWith = (buf, bytes, offset = 0) => bytes.every((b, i) => buf[offset + i] === b);
const ascii = (buf, offset, s) => buf.toString("latin1", offset, offset + s.length) === s;

const OFFICE_ZIP = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** Returns the real MIME type of an allowed file, or null. */
export const detectMime = (buf, declared = "", filename = "") => {
  const ext = filename.toLowerCase().split(".").pop();
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (ascii(buf, 0, "GIF87a") || ascii(buf, 0, "GIF89a")) return "image/gif";
  if (ascii(buf, 0, "RIFF") && ascii(buf, 8, "WEBP")) return "image/webp";
  if (ascii(buf, 0, "RIFF") && ascii(buf, 8, "WAVE")) return "audio/wav";
  if (ascii(buf, 0, "%PDF-")) return "application/pdf";
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04]) || startsWith(buf, [0x50, 0x4b, 0x05, 0x06])) {
    return OFFICE_ZIP[ext] || "application/zip";
  }
  if (startsWith(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return ext === "xls" ? "application/vnd.ms-excel" : "application/msword";
  }
  if (startsWith(buf, [0x1a, 0x45, 0xdf, 0xa3])) return declared.startsWith("video/") ? "video/webm" : "audio/webm";
  if (ascii(buf, 0, "OggS")) return "audio/ogg";
  if (ascii(buf, 0, "ID3") || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return "audio/mpeg";
  if (ascii(buf, 4, "ftyp")) return declared.startsWith("audio/") ? "audio/mp4" : "video/mp4";
  // Plain text has no signature: accept it only when declared as text and free of binary bytes.
  if (declared === "text/plain" && !buf.subarray(0, 8192).includes(0)) return "text/plain";
  return null;
};

const kindOf = (mime, requested) => {
  if (["image", "file", "voice"].includes(requested)) return requested;
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "voice";
  return "file";
};

const cleanName = name =>
  String(name || "attachment")
    .replace(/[\\/\r\n"]/g, "_")
    .slice(0, 200) || "attachment";

/** Saves one multer file. Returns `{ id, path, mime, name, size }`. */
export const storeUpload = async (file, ownerId) => {
  if (!file?.buffer?.length) throw badRequest("file_required");
  const mime = detectMime(file.buffer, file.mimetype, file.originalname);
  if (!mime) throw new HttpError(415, "file_type_not_allowed");
  const name = cleanName(file.originalname);
  const row = await one(
    `INSERT INTO uploads (owner_id, filename, mime_type, size_bytes, data)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [ownerId, name, mime, file.size, file.buffer],
  );
  return { id: row.id, path: `/uploads/${row.id}`, mime, name, size: file.size };
};

export const imageUpload = memoryUpload;

/* ─── Routes ───────────────────────────────────────────────── */

router.post("/api/messages/upload.php", requireUser, memoryUpload.single("file"), async (req, res) => {
  const stored = await storeUpload(req.file, req.userId);
  res.json({
    attachment: {
      url: `${config.publicUrl}${stored.path}`,
      type: kindOf(stored.mime, req.body?.kind),
      name: stored.name,
      size: stored.size,
      mimeType: stored.mime,
      duration: req.body?.duration && Number.isFinite(Number(req.body.duration)) ? Number(req.body.duration) : null,
    },
  });
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Public by unguessable id, like most chat apps' attachment links, so <img> tags work across origins.
router.get("/uploads/:id", async (req, res) => {
  if (!UUID.test(req.params.id)) throw notFound();
  const file = await one("SELECT filename, mime_type, size_bytes, data FROM uploads WHERE id = $1", [req.params.id]);
  if (!file) throw notFound();
  const inline = /^(image|audio|video)\//.test(file.mime_type) || file.mime_type === "application/pdf";
  const asciiName = file.filename.replace(/[^\x20-\x7e]/g, "_");
  res.set({
    "Content-Type": file.mime_type,
    "Content-Length": String(file.size_bytes),
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    "Cache-Control": "private, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  res.end(file.data);
});

export default router;
