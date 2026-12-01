// /api/entries
//   GET    list every transaction (plus the saved names)
//   POST   add one transaction, or an array of them
//   PUT    replace all transactions with the array sent (used by "Restore backup" and Undo)
//   DELETE delete every transaction
import { json, readJson, clean, toClient, HttpError, MAX_ROWS, SELECT_ALL, INSERT_MANY } from "../../../lib/entries.js";

export async function onRequestGet({ env }) {
  const [list, names] = await env.DB.batch([
    env.DB.prepare(SELECT_ALL),
    env.DB.prepare("SELECT value FROM settings WHERE key = 'names'")
  ]);
  let savedNames = null;
  try { savedNames = names.results.length ? JSON.parse(names.results[0].value) : null; } catch (e) {}
  return json({ entries: list.results.map(toClient), names: savedNames });
}

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  const many = Array.isArray(body);
  const rows = (many ? body : [body]).map(r => clean(r, { keepId: true }));
  if (rows.length > MAX_ROWS) throw new HttpError(400, `Too many transactions at once (max ${MAX_ROWS})`);
  if (rows.length) await env.DB.prepare(INSERT_MANY).bind(JSON.stringify(rows)).run();
  return json(many ? rows.map(toClient) : toClient(rows[0]), 201);
}

export async function onRequestPut({ request, env }) {
  const body = await readJson(request);
  if (!Array.isArray(body)) throw new HttpError(400, "Send an array of transactions");
  const rows = body.map(r => clean(r, { keepId: true }));
  if (rows.length > MAX_ROWS) throw new HttpError(400, `Too many transactions at once (max ${MAX_ROWS})`);
  const steps = [env.DB.prepare("DELETE FROM entries")];
  if (rows.length) steps.push(env.DB.prepare(INSERT_MANY).bind(JSON.stringify(rows)));
  await env.DB.batch(steps); // one transaction: all or nothing
  return json({ ok: true, count: rows.length });
}

export async function onRequestDelete({ env }) {
  await env.DB.prepare("DELETE FROM entries").run();
  return json({ ok: true });
}
