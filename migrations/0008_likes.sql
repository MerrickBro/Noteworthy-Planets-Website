-- --== Likes ==--
CREATE TABLE IF NOT EXISTS likes (
    user_id TEXT NOT NULL,
    planet_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, planet_id)
);

CREATE INDEX IF NOT EXISTS likes_planet ON likes (planet_id);
