-- --== Reports ==--
CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    planet_id INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    closed_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS reports_once ON reports (planet_id, user_id);
CREATE INDEX IF NOT EXISTS reports_status ON reports (status, created_at);

-- --== Admins ==--
CREATE TABLE IF NOT EXISTS admins (
    user_id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
