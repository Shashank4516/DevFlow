/**
 * Builds the Express app. `index.js` starts it; tests import it directly.
 */
import path from "node:path";
import express from "express";
import multer from "multer";
import { ROOT, config } from "./config.js";
import { pool } from "./db.js";
import { HttpError } from "./lib/http.js";
import {
  apiLimiter,
  corsMiddleware,
  originGuard,
  requireUser,
  securityHeaders,
  authenticate,
  ipLimiter,
} from "./middleware.js";
import authRoutes from "./routes/auth.js";
import uploadRoutes from "./routes/uploads.js";
import friendRoutes from "./routes/friends.js";
import messageRoutes from "./routes/messages.js";
import channelRoutes from "./routes/channels.js";
import projectRoutes from "./routes/projects.js";
import githubRoutes, { webhookRouter } from "./routes/github.js";
import accountRoutes from "./routes/account.js";
import mongoShowcaseRoutes from "./routes/mongoShowcase.js";
import { presenceStreamHandler } from "./lib/presence.js";

export const createApp = () => {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);

  app.use(securityHeaders);
  app.use(corsMiddleware);

  // GitHub webhooks need the raw body to check the signature, so they come before the JSON parser.
  app.use(webhookRouter);

  // Profile photos may arrive as base64 data URLs (up to 3 MB of image); everything else is small.
  const smallJson = express.json({ limit: "1mb" });
  const photoJson = express.json({ limit: "6mb" });
  app.use((req, res, next) => (req.path === "/api/profile/update.php" ? photoJson : smallJson)(req, res, next));
  app.use(originGuard);

  if (config.logRequests) {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on("finish", () => {
        if (req.path === "/api/presence/ping.php" || req.path === "/health") return;
        console.log(`${req.method.padEnd(6)} ${res.statusCode} ${req.originalUrl.split("?")[0]} ${Date.now() - start}ms`);
      });
      next();
    });
  }

  /* ─── Public ─────────────────────────────────────────────── */

  app.get("/health", async (req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ ok: true, database: "up", ip: req.ip });
    } catch {
      res.status(503).json({ ok: false, database: "down" });
    }
  });
  app.get(["/", "/api/dashboard/ping.php"], (_req, res) => res.json({ ok: true, name: "DevFlow API" }));

  // Sample avatars used by the demo seed data.
  app.use("/static/images", express.static(path.resolve(ROOT, "..", "Admin", "src", "assets", "images"), { maxAge: "7d" }));

  app.use(ipLimiter);
  app.use(authenticate); // Session from the cookie; usually answered from memory.
  app.use(apiLimiter);
  app.use(uploadRoutes); // GET /uploads/:id is public (ids are unguessable UUIDs); POST needs a session.
  app.use(authRoutes);

  /* ─── Signed in ──────────────────────────────────────────── */

  app.use(requireUser);
  app.get("/api/events/stream", presenceStreamHandler); // Live updates (Server-Sent Events).
  app.use(friendRoutes);
  app.use(messageRoutes);
  app.use(channelRoutes);
  app.use(projectRoutes);
  app.use(githubRoutes);
  app.use(accountRoutes);
  app.use(mongoShowcaseRoutes);

  app.use((_req, _res, next) => next(new HttpError(404, "not_found")));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, ...(err.details || {}) });
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "file_too_large" : "invalid_upload" });
    }
    if (err?.type === "entity.too.large") return res.status(413).json({ error: "payload_too_large" });
    if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "invalid_json" });
    // Postgres: invalid input for a typed column (e.g. a non-numeric id).
    if (err?.code === "22P02") return res.status(400).json({ error: "invalid_input" });
    console.error(`${req.method} ${req.originalUrl}:`, err);
    res.status(500).json({ error: "server_error" });
  });

  return app;
};
