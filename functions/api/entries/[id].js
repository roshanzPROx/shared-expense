// /api/entries/:id
//   PATCH  edit one transaction
//   DELETE delete one transaction
import { json, readJson, clean, toClient, HttpError, tidyAttachments } from "../../../lib/entries.js";

export async function onRequestPatch({ request, env, params }) {
  const row = clean(await readJson(request));
  const res = await env.DB.prepare(
    "UPDATE entries SET spent_on = ?1, payer = ?2, kind = ?3, amount_paise = ?4, share_paise = ?5, note = ?6 WHERE id = ?7"
  ).bind(row.spent_on, row.payer, row.kind, row.amount_paise, row.share_paise, row.note, params.id).run();
  if (!res.meta.changes) throw new HttpError(404, "That transaction no longer exists. Pull down to refresh.");
  const saved = await env.DB.prepare(
    "SELECT id, created_at, spent_on, payer, kind, amount_paise, share_paise, note FROM entries WHERE id = ?1"
  ).bind(params.id).first();
  return json(toClient(saved));
}

export async function onRequestDelete({ env, params }) {
  await env.DB.batch([env.DB.prepare("DELETE FROM entries WHERE id = ?1").bind(params.id), ...tidyAttachments(env.DB)]);
  return json({ ok: true });
}
