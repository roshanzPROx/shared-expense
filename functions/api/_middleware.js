// Runs before every /api request: error handling, optional passcode, database check.
import { json, SCHEMA, upgradeIfNeeded } from "../../lib/entries.js";

let schemaReady = false;

async function handleErrors(context) {
  try {
    return await context.next();
  } catch (err) {
    const status = err.status || 500;
    return json({ error: status === 500 ? "Server error: " + (err.message || "unknown") : err.message }, status);
  }
}

async function sameText(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b))
  ]);
  return crypto.subtle.timingSafeEqual(x, y);
}

// If APP_PASSCODE is set in Cloudflare (Settings > Variables and Secrets), every request must send it.
async function checkPasscode(context) {
  const required = context.env.APP_PASSCODE;
  if (required) {
    const given = context.request.headers.get("x-passcode") || "";
    if (!(await sameText(given, String(required)))) return json({ error: "Passcode required" }, 401);
  }
  return context.next();
}

// Makes sure the D1 database is connected, and creates the tables the first time.
async function checkDatabase(context) {
  const db = context.env.DB;
  if (!db) {
    return json({ error: "The database isn't connected yet. In Cloudflare, open this Pages project > Settings > Bindings and add a D1 database with the variable name DB, then redeploy." }, 503);
  }
  if (!schemaReady) {
    await db.batch(SCHEMA.map(sql => db.prepare(sql)));
    try { await upgradeIfNeeded(db); }
    catch (e) { await upgradeIfNeeded(db); } // another request may have upgraded at the same moment
    schemaReady = true;
  }
  return context.next();
}

export const onRequest = [handleErrors, checkPasscode, checkDatabase];
