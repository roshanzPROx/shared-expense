// /api/attachments/:id
//   GET     the screenshot (as a data URL)
//   DELETE  remove the screenshot
import { json, HttpError } from "../../../lib/entries.js";

export async function onRequestGet({ env, params }) {
  const row = await env.DB.prepare("SELECT data FROM attachments WHERE id = ?1").bind(params.id).first();
  if (!row) throw new HttpError(404, "Screenshot not found");
  return new Response(row.data, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "private, max-age=31536000, immutable" }
  });
}

export async function onRequestDelete({ env, params }) {
  await env.DB.prepare("DELETE FROM attachments WHERE id = ?1").bind(params.id).run();
  return json({ ok: true });
}
