import "server-only";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { env } from "./env";
import { CALENDAR_DATES, SPECIAL_DATE, zonedLocalToUtc } from "./time";

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS days (
  id          TEXT PRIMARY KEY,
  date        TEXT NOT NULL UNIQUE,
  unlock_at   TEXT NOT NULL,
  title       TEXT,
  is_special  INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS media (
  id            TEXT PRIMARY KEY,
  filename      TEXT NOT NULL,
  original_name TEXT,
  mime          TEXT NOT NULL,
  size          INTEGER NOT NULL,
  kind          TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS blocks (
  id          TEXT PRIMARY KEY,
  day_id      TEXT NOT NULL REFERENCES days(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  type        TEXT NOT NULL,
  title       TEXT,
  body        TEXT,
  url         TEXT,
  caption     TEXT,
  media_id    TEXT REFERENCES media(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS blocks_day ON blocks(day_id, position);
CREATE TABLE IF NOT EXISTS collage_photos (
  id          TEXT PRIMARY KEY,
  media_id    TEXT NOT NULL UNIQUE REFERENCES media(id) ON DELETE CASCADE,
  slot        TEXT NOT NULL,
  offset_x    REAL NOT NULL DEFAULT 0,
  offset_y    REAL NOT NULL DEFAULT 0,
  rotation    REAL NOT NULL DEFAULT 0,
  scale       REAL NOT NULL DEFAULT 1,
  z_index     INTEGER NOT NULL DEFAULT 1,
  caption     TEXT,
  credit      TEXT,
  credit_url  TEXT,
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- La prueba opcional de un día (puzle). Sin foto, la prueba no se aplica.
CREATE TABLE IF NOT EXISTS challenges (
  id              TEXT PRIMARY KEY,
  day_id          TEXT NOT NULL UNIQUE REFERENCES days(id) ON DELETE CASCADE,
  type            TEXT NOT NULL DEFAULT 'puzzle',
  media_id        TEXT REFERENCES media(id) ON DELETE SET NULL,
  grid_size       INTEGER NOT NULL DEFAULT 3,
  time_limit_sec  INTEGER NOT NULL DEFAULT 120,
  max_attempts    INTEGER NOT NULL DEFAULT 3,
  created_at      TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS challenge_attempts (
  id            TEXT PRIMARY KEY,
  challenge_id  TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  started_at    TEXT NOT NULL,
  shuffle       TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('in_progress', 'passed', 'failed')),
  finished_at   TEXT
);
CREATE INDEX IF NOT EXISTS challenge_attempts_ch ON challenge_attempts(challenge_id, started_at);
`;

/** Fotos de ejemplo del collage (Wikimedia Commons). Se cargan una sola vez. */
const STAND_INS = [
  { file: "lluvia-bokeh.jpg", slot: "top-left", rotation: -7, offsetX: 4, offsetY: 0, z: 2, caption: "La primera noche de lluvia", credit: "W.carter (CC0)", url: "https://commons.wikimedia.org/wiki/File:Bokeh_raindrops_on_a_window_1.jpg" },
  { file: "dos-cafes.jpg", slot: "left", rotation: 5, offsetX: 14, offsetY: 2, z: 3, caption: "Dos cafés, siempre", credit: "Shixart1985 (CC BY 2.0)", url: "https://commons.wikimedia.org/wiki/File:Espresso_coffee_pouring_from_retro_espresso_machine.jpg" },
  { file: "bordado.jpg", slot: "bottom-left", rotation: -4, offsetX: 0, offsetY: 4, z: 2, caption: "Hecho a mano", credit: "Rbreidbrown (CC BY-SA 4.0)", url: "https://commons.wikimedia.org/wiki/File:Embroidery_by_Hand_Sample_with_Design_From_Instagram_Influencer.jpg" },
  { file: "callejon.jpg", slot: "top-right", rotation: 6, offsetX: 8, offsetY: 0, z: 2, caption: "Aquel viaje", credit: "Benjamin Smith (CC BY-SA 4.0)", url: "https://commons.wikimedia.org/wiki/File:Ostuni_-_Borgo_Antico_Bistrot_-_2.jpg" },
  { file: "lluvia-noche.jpg", slot: "right", rotation: -5, offsetX: 0, offsetY: 3, z: 3, caption: "Volviendo a casa", credit: "Nadinviki (CC BY-SA 4.0)", url: "https://commons.wikimedia.org/wiki/File:Night_Rain_mode.jpg" },
  { file: "estrellas.jpg", slot: "bottom-right", rotation: 8, offsetX: 10, offsetY: 5, z: 2, caption: "Contando estrellas", credit: "oliwok (CC BY 4.0)", url: "https://commons.wikimedia.org/wiki/File:Milky_way_in_Elbrus.jpg" },
] as const;

function init(): DatabaseSync {
  fs.mkdirSync(path.dirname(env.databasePath), { recursive: true });
  fs.mkdirSync(env.uploadDir, { recursive: true });
  const db = new DatabaseSync(env.databasePath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);

  // Los 19 días existen siempre (idempotente).
  const insertDay = db.prepare(
    "INSERT OR IGNORE INTO days (id, date, unlock_at, title, is_special) VALUES (?, ?, ?, NULL, ?)",
  );
  for (const date of CALENDAR_DATES) {
    insertDay.run(randomUUID(), date, zonedLocalToUtc(`${date}T00:00`, env.timezone).toISOString(), date === SPECIAL_DATE ? 1 : 0);
  }

  // Fotos de ejemplo del collage, solo la primera vez.
  const seeded = db.prepare("SELECT value FROM settings WHERE key = 'collage_seeded'").get();
  if (!seeded) {
    const seedDir = path.join(process.cwd(), "seed", "photos");
    const now = new Date().toISOString();
    for (const s of STAND_INS) {
      const src = path.join(seedDir, s.file);
      if (!fs.existsSync(src)) continue;
      const mediaId = randomUUID();
      const filename = `${mediaId}.jpg`;
      fs.copyFileSync(src, path.join(env.uploadDir, filename));
      db.prepare("INSERT INTO media (id, filename, original_name, mime, size, kind, created_at) VALUES (?, ?, ?, 'image/jpeg', ?, 'image', ?)")
        .run(mediaId, filename, s.file, fs.statSync(src).size, now);
      db.prepare(
        `INSERT INTO collage_photos (id, media_id, slot, offset_x, offset_y, rotation, scale, z_index, caption, credit, credit_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
      ).run(randomUUID(), mediaId, s.slot, s.offsetX, s.offsetY, s.rotation, s.z, s.caption, s.credit, s.url, now);
    }
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('collage_seeded', '1')").run();
  }
  return db;
}

const g = globalThis as unknown as { __crDb?: DatabaseSync };
export function db(): DatabaseSync {
  if (!g.__crDb) g.__crDb = init();
  return g.__crDb;
}

export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN");
  try {
    const r = fn();
    d.exec("COMMIT");
    return r;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}
