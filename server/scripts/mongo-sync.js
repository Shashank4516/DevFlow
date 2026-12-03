/**
 * Copy the showcase tables from Postgres into MongoDB, then exit.
 *
 *   npm run mongo:sync              copy projects and bookmarks
 *   npm run mongo:sync -- --demo    also write the demo-only collections
 *
 * Needs DATABASE_URL and MONGO_URL. On Railway, MongoDB is reachable only on the private
 * network, so run it there:  railway ssh --service api  then  npm run mongo:sync -- --demo
 */
import { pool } from "../src/db.js";
import { closeMongo, mongoEnabled } from "../src/lib/mongo.js";
import { syncToMongo } from "../src/lib/mongoSync.js";
import { seedDemo } from "../src/lib/mongoDemo.js";

if (!mongoEnabled()) {
  console.error("MONGO_URL is not set.");
  process.exit(1);
}

const result = await syncToMongo();
console.log(JSON.stringify(result, null, 2));
if (result.ok && process.argv.includes("--demo")) {
  console.log(JSON.stringify({ demo_seeded: await seedDemo() }, null, 2));
}
await closeMongo();
await pool.end();
process.exit(result.ok ? 0 : 1);
