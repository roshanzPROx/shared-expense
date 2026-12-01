// Shared helpers for the API (imported by the files in /functions).

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function readJson(request) {
  try { return await request.json(); }
  catch (e) { throw new HttpError(400, "Request body must be JSON"); }
}

export const MAX_ROWS = 5000;
const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Validates one transaction from the browser and converts the amount to whole paise.
export function clean(input, { keepId = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new HttpError(400, "Each transaction must be an object");
  const { payer, kind } = input;
  if (payer !== "A" && payer !== "B") throw new HttpError(400, "payer must be A or B");
  if (!["half", "full", "custom", "settle"].includes(kind)) throw new HttpError(400, "kind must be half, full, custom or settle");
  const amount_paise = Math.round(Number(input.amount) * 100);
  if (!Number.isFinite(amount_paise) || amount_paise <= 0 || amount_paise > 1e12) throw new HttpError(400, "amount must be a positive number");
  let share_paise = null; // only for "custom": what the other person owes
  if (kind === "custom") {
    share_paise = Math.round(Number(input.share) * 100);
    if (!Number.isFinite(share_paise) || share_paise <= 0 || share_paise > amount_paise)
      throw new HttpError(400, "For a custom split, the share must be more than 0 and not more than the amount");
  }
  const spent_on = String(input.spent_on || "").slice(0, 10);
  if (!DATE_RE.test(spent_on) || isNaN(Date.parse(spent_on))) throw new HttpError(400, "spent_on must be a date like 2026-12-01");
  const note = String(input.note ?? "").trim().slice(0, 200);
  const id = keepId && typeof input.id === "string" && ID_RE.test(input.id) ? input.id : crypto.randomUUID();
  const created_at = typeof input.created_at === "string" && !isNaN(Date.parse(input.created_at))
    ? new Date(input.created_at).toISOString() : new Date().toISOString();
  return { id, created_at, spent_on, payer, kind, amount_paise, share_paise, note };
}

export const toClient = r => ({
  id: r.id, created_at: r.created_at, spent_on: r.spent_on, payer: r.payer,
  kind: r.kind, amount: r.amount_paise / 100, share: r.share_paise == null ? null : r.share_paise / 100, note: r.note
});

const ENTRIES_TABLE = name => `CREATE TABLE IF NOT EXISTS ${name} (
     id TEXT PRIMARY KEY,
     created_at TEXT NOT NULL,
     spent_on TEXT NOT NULL,
     payer TEXT NOT NULL CHECK (payer IN ('A','B')),
     kind TEXT NOT NULL CHECK (kind IN ('half','full','custom','settle')),
     amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
     share_paise INTEGER,
     note TEXT NOT NULL DEFAULT ''
   )`;
const INDEX = `CREATE INDEX IF NOT EXISTS entries_by_date ON entries (spent_on DESC, created_at DESC)`;

export const SCHEMA = [
  ENTRIES_TABLE("entries"),
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  // Screenshots, stored as compressed JPEG data URLs. "data" is last so listing ids never reads the image itself.
  `CREATE TABLE IF NOT EXISTS attachments (
     id TEXT PRIMARY KEY,
     entry_id TEXT NOT NULL,
     created_at TEXT NOT NULL,
     size INTEGER NOT NULL,
     orphaned_at TEXT,
     data TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS attachments_by_entry ON attachments (entry_id)`
];

// Keeps screenshots tidy after transactions are deleted or brought back with Undo:
// screenshots of a deleted transaction are kept for a day (so Undo can bring them back), then removed.
export function tidyAttachments(db) {
  const now = new Date().toISOString();
  const dayAgo = new Date(Date.now() - 864e5).toISOString();
  return [
    db.prepare("UPDATE attachments SET orphaned_at = ?1 WHERE orphaned_at IS NULL AND entry_id NOT IN (SELECT id FROM entries)").bind(now),
    db.prepare("UPDATE attachments SET orphaned_at = NULL WHERE orphaned_at IS NOT NULL AND entry_id IN (SELECT id FROM entries)"),
    db.prepare("DELETE FROM attachments WHERE orphaned_at IS NOT NULL AND orphaned_at < ?1").bind(dayAgo)
  ];
}

// Databases created by the first version have no share_paise column and don't allow "custom".
// This copies them into the new layout once, in a single all-or-nothing batch.
export async function upgradeIfNeeded(db) {
  const { results } = await db.prepare("PRAGMA table_info(entries)").all();
  if (results.some(c => c.name === "share_paise")) { await db.prepare(INDEX).run(); return; }
  await db.batch([
    db.prepare("DROP TABLE IF EXISTS entries_v2"),
    db.prepare(ENTRIES_TABLE("entries_v2")),
    db.prepare(`INSERT INTO entries_v2 (id, created_at, spent_on, payer, kind, amount_paise, share_paise, note)
                SELECT id, created_at, spent_on, payer, kind, amount_paise, NULL, note FROM entries`),
    db.prepare("DROP TABLE entries"),
    db.prepare("ALTER TABLE entries_v2 RENAME TO entries"),
    db.prepare(INDEX)
  ]);
}

export const SELECT_ALL =
  "SELECT id, created_at, spent_on, payer, kind, amount_paise, share_paise, note FROM entries ORDER BY spent_on DESC, created_at DESC";

// Inserts any number of rows with ONE query (the rows travel as a single JSON value),
// which keeps us well inside D1's free-plan limit on queries per request.
export const INSERT_MANY = `
  INSERT OR REPLACE INTO entries (id, created_at, spent_on, payer, kind, amount_paise, share_paise, note)
  SELECT json_extract(value, '$.id'), json_extract(value, '$.created_at'), json_extract(value, '$.spent_on'),
         json_extract(value, '$.payer'), json_extract(value, '$.kind'), json_extract(value, '$.amount_paise'),
         json_extract(value, '$.share_paise'), json_extract(value, '$.note')
  FROM json_each(?1)`;
