// /api/names
//   PUT  save the two display names so both phones show the same ones
import { json, readJson, HttpError } from "../../lib/entries.js";

export async function onRequestPut({ request, env }) {
  const body = await readJson(request);
  const A = String(body?.A ?? "").trim().slice(0, 20);
  const B = String(body?.B ?? "").trim().slice(0, 20);
  if (!A || !B) throw new HttpError(400, "Both names are needed");
  await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('names', ?1)")
    .bind(JSON.stringify({ A, B })).run();
  return json({ A, B });
}
