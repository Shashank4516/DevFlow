/**
 * Local showcase: the API with demo sign-in and auto-replying teammates, plus the React
 * app in showcase mode. Loads the demo data the first time. Stop both with Ctrl+C.
 *
 *   npm run showcase
 *
 * Needs a local Postgres (DATABASE_URL, default postgres://localhost:5432/devflow_dev).
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT, config } from "../src/config.js";

if (config.isProduction) {
  console.error("The showcase is for local use only.");
  process.exit(1);
}

const adminDir = path.resolve(ROOT, "..", "Admin");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
if (!fs.existsSync(path.join(adminDir, "node_modules"))) {
  console.error(`Install the React app first:  cd ${adminDir} && npm install`);
  process.exit(1);
}

// The showcase always runs in demo mode, whatever server/.env says (that file is for `npm run dev`).
const env = { ...process.env, DEMO_LOGIN: "true", SIMULATE_TEAM: "true" };

// Migrate, and load the demo data if it is not there yet.
const check = spawnSync(
  process.execPath,
  [
    "--input-type=module",
    "-e",
    `import { migrate } from "./src/migrate.js"; import { one, pool } from "./src/db.js";
     await migrate({ log: () => {} });
     const row = await one("SELECT 1 FROM users WHERE email = 'shashank@devflow.demo'");
     await pool.end();
     process.exit(row ? 0 : 3);`,
  ],
  { cwd: ROOT, env, stdio: ["ignore", "inherit", "inherit"] },
);
if (check.status === 3) {
  spawnSync(process.execPath, ["scripts/seed-demo.js"], { cwd: ROOT, env, stdio: "inherit" });
} else if (check.status !== 0) {
  console.error(`\nCould not reach Postgres at ${config.databaseUrl}. Is it running?`);
  process.exit(1);
}

const children = [
  spawn(process.execPath, ["src/index.js"], { cwd: ROOT, env, stdio: "inherit" }),
  spawn(npm, ["run", "showcase"], { cwd: adminDir, stdio: "inherit", shell: process.platform === "win32" }),
];

const stopAll = () => children.forEach(child => child.exitCode == null && child.kill("SIGINT"));
children.forEach(child =>
  child.on("exit", code => {
    stopAll();
    process.exitCode = code ?? 0;
  }),
);
process.on("SIGINT", stopAll);
process.on("SIGTERM", stopAll);
