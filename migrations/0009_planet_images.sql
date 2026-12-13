-- --== Planet Images ==--
CREATE TABLE IF NOT EXISTS planet_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    planet_id INTEGER,
    user_id TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    bytes BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS planet_images_planet ON planet_images (planet_id);
CREATE INDEX IF NOT EXISTS planet_images_user ON planet_images (user_id, created_at);

CREATE TRIGGER IF NOT EXISTS planet_images_cleanup AFTER DELETE ON planets
BEGIN
    DELETE FROM planet_images WHERE planet_id = OLD.id;
END;
