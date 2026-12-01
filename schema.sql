-- The app creates these tables by itself on first use.
-- You only need this file if you want to create them by hand
-- (Cloudflare dashboard > D1 > your database > Console).

CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  spent_on TEXT NOT NULL,
  payer TEXT NOT NULL CHECK (payer IN ('A','B')),       -- A = Navin, B = Roshan
  kind TEXT NOT NULL CHECK (kind IN ('half','full','custom','settle')),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0), -- ₹12.50 is stored as 1250
  share_paise INTEGER,                                    -- custom split: what the other person owes
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS entries_by_date ON entries (spent_on DESC, created_at DESC);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
