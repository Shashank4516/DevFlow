/**
 * DevFlow API: Express + PostgreSQL.
 *
 *   npm run migrate   apply database migrations
 *   npm start         start the API
 *
 * Settings are environment variables; see `.env.example` and README.md.
 */
import { config } from "./config.js";
import { pool } from "./db.js";
import { createApp } from "./app.js";
import { migrate } from "./migrate.js";
import { startCleanup, startSessionSync, stopSessionSync } from "./lib/sessions.js";
import { endStreams, startEventSync, stopEventSync } from "./lib/events.js";
import { closeMongo, mongoEnabled } from "./lib/mongo.js";
import { syncToMongo } from "./lib/mongoSync.js";
import { seedDemo } from "./lib/mongoDemo.js";

if (process.env.MIGRATE_ON_START === "true") {
  await migrate();
}

await startSessionSync(); // Instant sign-out across server instances.
await startEventSync(); // Live updates to browsers, across server instances.
startCleanup(); // Expired sessions and email links, hourly.

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`DevFlow API on ${config.publicUrl} (${config.isProduction ? "production" : "development"})`);
  console.log(`Frontend: ${config.frontendUrl}`);
  if (config.demoLogin) console.log("Demo sign-in is ON: any email and password sign in as the demo user.");
});

// MongoDB showcase: runs in the background so a slow or missing MongoDB never blocks startup.
if (mongoEnabled() && (config.mongo.syncOnBoot || config.mongo.seedDemo)) {
  (async () => {
    if (config.mongo.syncOnBoot) {
      const result = await syncToMongo();
      if (result.ok) console.log(`MongoDB sync: ${JSON.stringify(result.collections)}`);
      else console.error(`MongoDB sync failed: ${result.error}`);
    }
    if (config.mongo.seedDemo) console.log(`MongoDB demo seed: ${JSON.stringify(await seedDemo())}`);
  })().catch(err => console.error("MongoDB showcase failed:", err.message));
}

server.on("error", err => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${config.port} is already in use. Stop the other process or set PORT.`);
    process.exit(1);
  }
  throw err;
});

// Railway sends SIGTERM before replacing the container: finish open requests, then close the pool.
let stopping = false;
const shutdown = signal => {
  if (stopping) return;
  stopping = true;
  console.log(`${signal}: shutting down`);
  endStreams(); // Open live streams would otherwise keep server.close() waiting.
  server.close(() =>
    Promise.all([stopSessionSync(), stopEventSync(), closeMongo()])
      .then(() => pool.end())
      .finally(() => process.exit(0)),
  );
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("unhandledRejection", err => {
  console.error("Unhandled rejection:", err);
});
