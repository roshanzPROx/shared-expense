// /api/attachments?entry=<transaction id>
//   POST  attach one screenshot. The body is the image as a data URL (the app shrinks it first).
import { json, HttpError } from "../../../lib/entries.js";

const MAX_CHARS = 1_400_000;   // D1 allows up to 2 MB per row; the app aims for well under 1 MB
const PER_TRANSACTION = 4;
const IMAGE_PREFIX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]/;

export async function onRequestPost({ request, env }) {
  const entryId = new URL(request.url).searchParams.get("entry") || "";
  const data = await request.text();
  if (!IMAGE_PREFIX.test(data.slice(0, 40))) throw new HttpError(400, "Only JPEG, PNG or WebP images can be attached");
  if (data.length > MAX_CHARS) throw new HttpError(413, "That image is too large");
  const [entry, count] = await env.DB.batch([
    env.DB.prepare("SELECT 1 AS ok FROM entries WHERE id = ?1").bind(entryId),
    env.DB.prepare("SELECT COUNT(*) AS n FROM attachments WHERE entry_id = ?1 AND orphaned_at IS NULL").bind(entryId)
  ]);
  if (!entry.results.length) throw new HttpError(404, "That transaction no longer exists");
  if (count.results[0].n >= PER_TRANSACTION) throw new HttpError(400, `You can attach up to ${PER_TRANSACTION} screenshots to one transaction`);
  const id = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO attachments (id, entry_id, created_at, size, orphaned_at, data) VALUES (?1, ?2, ?3, ?4, NULL, ?5)"
  ).bind(id, entryId, new Date().toISOString(), data.length, data).run();
  return json({ id, size: data.length }, 201);
}
