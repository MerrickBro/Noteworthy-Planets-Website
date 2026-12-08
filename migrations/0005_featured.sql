-- --== Planet Of The Week ==--
CREATE TABLE IF NOT EXISTS featured (
    week TEXT PRIMARY KEY,
    planet_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
