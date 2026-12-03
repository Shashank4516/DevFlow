/**
 * Optional MongoDB connection for the Postgres -> MongoDB showcase.
 * Postgres stays the source of truth. Without MONGO_URL nothing here runs.
 */
import { MongoClient } from "mongodb";
import { config } from "../config.js";

let client = null;
let connecting = null;

export const mongoEnabled = () => !!config.mongo.url;

/**
 * The database to use: MONGO_DB_NAME, else the one in MONGO_URL, else the driver
 * default ("test"), which is the database Railway's Data tab shows.
 */
export const getDb = async () => {
  if (!mongoEnabled()) throw new Error("MONGO_URL is not set");
  if (!client) {
    connecting ??= (async () => {
      const created = new MongoClient(config.mongo.url, { serverSelectionTimeoutMS: 10_000 });
      await created.connect();
      client = created;
      console.log(`MongoDB connected (db: ${created.db(config.mongo.dbName || undefined).databaseName})`);
    })().finally(() => {
      connecting = null;
    });
    await connecting;
  }
  return client.db(config.mongo.dbName || undefined);
};

export const closeMongo = async () => {
  const c = client;
  client = null;
  await c?.close().catch(() => {});
};
