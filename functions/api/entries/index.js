// /api/entries
//   GET    list every transaction (plus the saved names)
//   POST   add one transaction, or an array of them
//   PUT    replace all transactions with the array sent (used by "Restore backup" and Undo)
//   DELETE delete every transaction
import { json, readJson, clean, toClient, HttpError, MAX_ROWS, SELECT_ALL, INSERT_MANY, tidyAttachments } from "../../../lib/entries.js";

export async function onRequestGet({ env }) {
  const [list, names, shots, usage] = await env.DB.batch([
    env.DB.prepare(SELECT_ALL),
    env.DB.prepare("SELECT value FROM settings WHERE key = 'names'"),
    env.DB.prepare("SELECT id, entry_id FROM attachments WHERE orphaned_at IS NULL ORDER BY created_at"),
    env.DB.prepare("SELECT COUNT(*) AS count, COALESCE(SUM(size), 0) AS bytes FROM attachments")
  ]);
  let savedNames = null;
  try { savedNames = names.results.length ? JSON.parse(names.results[0].value) : null; } catch (e) {}
  const byEntry = {};
  for (const a of shots.results) (byEntry[a.entry_id] ||= []).push(a.id);
  const entries = list.results.map(r => ({ ...toClient(r), attachments: byEntry[r.id] || [] }));
  return json({ entries, names: savedNames, storage: usage.results[0] });
}

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  const many = Array.isArray(body);
  const rows = (many ? body : [body]).map(r => clean(r, { keepId: true }));
  if (rows.length > MAX_ROWS) throw new HttpError(400, `Too many transactions at once (max ${MAX_ROWS})`);
  if (rows.length) await env.DB.batch([env.DB.prepare(INSERT_MANY).bind(JSON.stringify(rows)), ...tidyAttachments(env.DB)]);
  return json(many ? rows.map(toClient) : toClient(rows[0]), 201);
}

export async function onRequestPut({ request, env }) {
  const body = await readJson(request);
  if (!Array.isArray(body)) throw new HttpError(400, "Send an array of transactions");
  const rows = body.map(r => clean(r, { keepId: true }));
  if (rows.length > MAX_ROWS) throw new HttpError(400, `Too many transactions at once (max ${MAX_ROWS})`);
  const steps = [env.DB.prepare("DELETE FROM entries")];
  if (rows.length) steps.push(env.DB.prepare(INSERT_MANY).bind(JSON.stringify(rows)));
  await env.DB.batch([...steps, ...tidyAttachments(env.DB)]); // one transaction: all or nothing
  return json({ ok: true, count: rows.length });
}

export async function onRequestDelete({ env }) {
  await env.DB.batch([env.DB.prepare("DELETE FROM entries"), ...tidyAttachments(env.DB)]);
  return json({ ok: true });
}
