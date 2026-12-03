/**
 * MongoDB showcase (signed in). Postgres stays the source of truth; these read the
 * document copy in MongoDB and the demo-only collections.
 */
import { Router } from "express";
import { HttpError } from "../lib/http.js";
import { mongoEnabled } from "../lib/mongo.js";
import {
  mongoBookmarksFor,
  mongoProjectsFor,
  mongoTaskSummary,
  syncStatus,
  syncToMongo,
} from "../lib/mongoSync.js";
import { DEMO_COLLECTIONS, clearDemo, demoCounts, demoInsights, listDemo, seedDemo } from "../lib/mongoDemo.js";

const router = Router();
const base = "/api/showcase/mongo";

router.use(base, (_req, _res, next) => next(mongoEnabled() ? undefined : new HttpError(503, "mongo_not_configured")));

/* ─── Postgres -> MongoDB copy ─────────────────────────────── */

router.get(`${base}/status`, async (_req, res) => res.json(await syncStatus()));

router.post(`${base}/sync`, async (_req, res) => {
  const result = await syncToMongo();
  res.status(result.ok ? 200 : 502).json(result);
});

router.get(`${base}/projects`, async (req, res) =>
  res.json({ source: "mongodb", projects: await mongoProjectsFor(req.userId) }),
);

router.get(`${base}/task-summary`, async (req, res) =>
  res.json({ source: "mongodb", columns: await mongoTaskSummary(req.userId) }),
);

router.get(`${base}/bookmarks`, async (req, res) =>
  res.json({ source: "mongodb", bookmarks: await mongoBookmarksFor(req.userId) }),
);

/* ─── Demo-only collections ────────────────────────────────── */

router.get(`${base}/demo`, async (_req, res) => res.json({ source: "mongodb", collections: await demoCounts() }));

router.post(`${base}/demo/seed`, async (_req, res) => res.json({ ok: true, seeded: await seedDemo() }));

router.delete(`${base}/demo`, async (_req, res) => res.json({ ok: true, removed: await clearDemo() }));

router.get(`${base}/demo/insights`, async (_req, res) => res.json({ source: "mongodb", ...(await demoInsights()) }));

router.get(`${base}/demo/:collection`, async (req, res) => {
  const { collection } = req.params;
  if (!DEMO_COLLECTIONS.includes(collection)) throw new HttpError(404, "unknown_collection");
  res.json({ source: "mongodb", collection, documents: await listDemo(collection, Number(req.query.limit || 50)) });
});

export default router;
