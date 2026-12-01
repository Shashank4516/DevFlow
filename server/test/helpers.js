/**
 * Test helpers: a fresh database for each test file and a tiny HTTP client that keeps
 * cookies, like a browser tab.
 */
import { createApp } from "../src/app.js";
import { pool } from "../src/db.js";
import { migrate } from "../src/migrate.js";

export const resetDatabase = async () => {
  const { rows } = await pool.query("SELECT current_database() AS name");
  if (!rows[0].name.endsWith("_test")) {
    throw new Error(`Refusing to wipe "${rows[0].name}": tests only run on a database whose name ends in _test.`);
  }
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate({ log: () => {} });
};

export const startServer = () =>
  new Promise(resolve => {
    const server = createApp().listen(0, () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });

export const ORIGIN = "http://localhost:3000";

/** A browser-like client: remembers its session cookie and sends an allowed Origin. */
export const client = base => {
  let cookie = "";
  const request = async (method, path, body, headers = {}) => {
    const isForm = body instanceof FormData;
    const res = await fetch(`${base}${path}`, {
      method,
      redirect: "manual",
      headers: {
        Origin: ORIGIN,
        ...(cookie && { Cookie: cookie }),
        ...(body !== undefined && !isForm && { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const type = res.headers.get("content-type") || "";
    const data = type.includes("json") ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
  return {
    get: (path, headers) => request("GET", path, undefined, headers),
    post: (path, body, headers) => request("POST", path, body ?? {}, headers),
    put: (path, body) => request("PUT", path, body ?? {}),
    del: path => request("DELETE", path),
    get cookie() {
      return cookie;
    },
  };
};

/** Registers and signs in a new user. Returns their client and id. */
export const signUp = async (base, name, email, password = "correct-horse-battery") => {
  const c = client(base);
  const reg = await c.post("/post-jwt-register", { email, username: name, password });
  if (reg.status !== 201) throw new Error(`register failed: ${JSON.stringify(reg.data)}`);
  const login = await c.post("/post-jwt-login", { email, password });
  if (login.status !== 200) throw new Error(`login failed: ${JSON.stringify(login.data)}`);
  return { c, id: login.data.id };
};

/** Makes two users friends. */
export const befriend = async (a, b) => {
  const sent = await a.c.post("/api/friends/request.php", { target_user_id: b.id });
  await b.c.post("/api/friends/respond.php", { request_id: sent.data.request_id, action: "accept" });
};

export { pool };
