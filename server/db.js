import Database from 'better-sqlite3';

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY,
  filename TEXT NOT NULL UNIQUE,          -- the identity of a chart (basename from the tag file)
  stored_path TEXT,                       -- relative path inside the images dir, NULL until uploaded
  thumb_path TEXT,                        -- relative path inside the thumbs dir, NULL until made
  sha256 TEXT,
  size INTEGER,
  width INTEGER,
  height INTEGER,
  taken_at TEXT,                          -- date parsed from Screenshot_YYYYMMDD_HHMMSS names, for "newest first"
  uploaded_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS image_paths (
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  path TEXT NOT NULL,                     -- every phone path the tag file mentioned for this image
  PRIMARY KEY (image_id, path)
);
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,              -- exactly as written, case-sensitive
  kind TEXT NOT NULL,                     -- position | number | name
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS image_tags (
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  source TEXT NOT NULL,                   -- import | app
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (image_id, tag_id)
);
-- Tags the user removed in the app. A later tag-file import must not bring them back.
CREATE TABLE IF NOT EXISTS removed_tags (
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  removed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (image_id, tag_id)
);
CREATE TABLE IF NOT EXISTS imports (
  id INTEGER PRIMARY KEY,
  imported_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  filename TEXT,
  rows INTEGER, images_in_file INTEGER, tags_in_file INTEGER,
  new_images INTEGER, new_tags INTEGER, new_links INTEGER, skipped_removed INTEGER
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE INDEX IF NOT EXISTS idx_image_tags_tag ON image_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_images_uploaded ON images(uploaded_at);
CREATE INDEX IF NOT EXISTS idx_images_taken ON images(taken_at);
`;

// Numbered schema changes, run once each at startup, in order. The number of
// the last one applied is kept in PRAGMA user_version. Never edit or reorder a
// shipped entry; add a new one at the end.
export const MIGRATIONS = [
  // 1: the original schema (CREATE IF NOT EXISTS, so databases made before
  //    migrations existed pass through unchanged)
  (db) => db.exec(SCHEMA),
  // 2: remember which build wrote an import and an upload
  (db) => {
    db.exec('ALTER TABLE imports ADD COLUMN build TEXT');
    db.exec('ALTER TABLE images ADD COLUMN uploaded_build TEXT');
  },
  // 3: a picture is a chart (default) or an archetype pic (a picture that
  //    visually represents a number, from the owner's "15 pics" albums)
  (db) => {
    db.exec("ALTER TABLE images ADD COLUMN kind TEXT NOT NULL DEFAULT 'chart'");
    db.exec('CREATE INDEX IF NOT EXISTS idx_images_kind ON images(kind)');
  },
  // 4: which buttons and screens get used, by NAME and count only (never
  //    what was typed, never a chart or a tag), for "What you use most"
  (db) => db.exec('CREATE TABLE IF NOT EXISTS usage (name TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0, last_at TEXT)'),
  // 5: search by chart position. chart_inputs = the name and birth date typed into the paid tool
  //    for a chart (read off the picture, or fixed by the owner); chart_values = every number of
  //    every position the engine computes from them (server/positions.js).
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS chart_inputs (
      image_id INTEGER PRIMARY KEY REFERENCES images(id) ON DELETE CASCADE,
      day INTEGER, month INTEGER, year INTEGER,
      name TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL,                   -- ocr | read | owner | seed
      build TEXT,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS chart_values (
      image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
      chart TEXT NOT NULL,                    -- essence | name | vocation | personality | outer | inner
      position TEXT NOT NULL,
      n INTEGER NOT NULL DEFAULT 0,           -- which one, when a position repeats (two middle names)
      sum INTEGER NOT NULL,
      ds INTEGER NOT NULL,
      PRIMARY KEY (image_id, chart, position, n)
    );
    CREATE INDEX IF NOT EXISTS idx_chart_values_sum ON chart_values(sum, chart, position);
    CREATE INDEX IF NOT EXISTS idx_chart_values_ds ON chart_values(ds, chart, position);
  `),
  // 6: who a chart is, in the owner's words ("Charlie Sheen", "Kyle Forgeard · NELK"): the label under
  //    the thumbnail and the viewer's title. Separate from the tags, which never change. title_source =
  //    known | typed | tag | owner (how it was decided); title_check = 1 while the owner still has to confirm it.
  (db) => {
    db.exec('ALTER TABLE images ADD COLUMN title TEXT');
    db.exec('ALTER TABLE images ADD COLUMN title_source TEXT');
    db.exec('ALTER TABLE images ADD COLUMN title_check INTEGER NOT NULL DEFAULT 0');
  },
  // 7: AI readings and answers about a chart (server/reading.js). kind = reading (the whole chart) |
  //    answer (one question, kept in `question`). `options` = how the owner asked for it (JSON: length,
  //    focus, note). Each row remembers the model, what it cost and the build that made it, so the same
  //    reading is paid for once and "which build wrote this" is never a guess.
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS readings (
      id INTEGER PRIMARY KEY,
      image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      question TEXT,
      options TEXT,
      text TEXT NOT NULL,
      model TEXT NOT NULL,
      usd REAL NOT NULL DEFAULT 0,
      build TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX IF NOT EXISTS idx_readings_image ON readings(image_id, kind, id);
  `),
  // 8: deleted charts (server/trash.js). A deleted chart's whole record (tags, paths, name, typed inputs,
  //    readings) is kept as JSON so it can be put back exactly; the picture waits in data/trash. The
  //    filename is skipped by imports until the chart is restored. duplicates_kept = groups of look-alike
  //    charts the owner looked at and chose to keep (ids sorted, comma-joined), so they stop being listed.
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS deleted_images (
      id INTEGER PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL,
      title TEXT,
      record TEXT NOT NULL,
      trash_path TEXT,
      thumb_trash_path TEXT,
      reason TEXT,
      build TEXT,
      deleted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS duplicates_kept (
      ids TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `),
  // 9: past Look Up searches (owner 2026-11-16: "pull back up the past things I've searched"). Every paid web
  //    search's whole answer (people, names, dates, sources, cost) as JSON, so opening one again is free.
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS lookups (
      id INTEGER PRIMARY KEY,
      query TEXT NOT NULL,
      result TEXT NOT NULL,
      names TEXT,
      usd REAL,
      build TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `),
  // 10: who each person is (server/people.js, owner 2026-11-20). people = one row per person, the researched
  //     record as JSON, keyed by the chart name in lower case; person_marks = what a person can be searched by
  //     (field, flag, kind, death); person_charts = which chart belongs to which person: a VIEW, joined by the chart's
  //     name, so a renamed chart follows its new name and a chart saved later joins its person by itself.
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS people (
      id INTEGER PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      record TEXT NOT NULL,
      hash TEXT NOT NULL,
      build TEXT,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS person_marks (
      person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (person_id, type, value)
    );
    CREATE INDEX IF NOT EXISTS idx_person_marks_value ON person_marks(type, value);
    CREATE VIEW IF NOT EXISTS person_charts AS
      SELECT i.id AS image_id, p.id AS person_id FROM images i JOIN people p ON p.key = lower(trim(i.title)) WHERE i.kind = 'chart';
  `),
  // 11: Research a Group (server/research.js, owner 2026-11-23). One row per web search for a category: the whole
  //     answer as JSON (the people found, sources, cost), who the owner unticked (off), and the written summary
  //     with the group it was written for. Opening one again is free. Nothing here is a vault chart.
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS research (
      id INTEGER PRIMARY KEY,
      query TEXT NOT NULL,
      category TEXT,
      size INTEGER,
      result TEXT NOT NULL,
      off TEXT,
      summary TEXT,
      usd REAL,
      build TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `),
  // 12: a research's count, kept (owner 2026-12-01: "why does it recount everything whenever I open ... a research
  //     group I already searched?"). The whole answer as JSON with what it was counted from; a restart keeps it.
  (db) => db.exec('ALTER TABLE research ADD COLUMN counted TEXT'),
  // 13: Ask the Vault questions, kept (server/ask.js, owner 2026-12-07: "no way to go back to that question").
  //     A row from the moment the question is sent: running, then done (answer, chart ids) or failed (why).
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS asks (
      id INTEGER PRIMARY KEY,
      question TEXT NOT NULL,
      status TEXT NOT NULL,
      answer TEXT,
      error TEXT,
      ids TEXT,
      usd REAL,
      seconds REAL,
      turns INTEGER,
      build TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `),
  // 14: which strength answered a question (quick / deep / deepest, server/ask.js ASK_LEVELS; owner 2026-12-07).
  (db) => db.exec('ALTER TABLE asks ADD COLUMN level TEXT'),
  // 15: the owner's own notes on a person (owner 2026-12-10), one per person: every chart with the same name under the
  //     picture shares it (`key` = that name, lower-cased; a chart with no name has "#<id>"). server/notes.js.
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS person_notes (
      key TEXT PRIMARY KEY,
      text TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `),
  // 16: a "Both" search on the Find screen (owner 2026-12-21): the vault question and the internet research that answer
  //     one question together. The ask row holds the research's id; a plain vault question has none.
  (db) => db.exec('ALTER TABLE asks ADD COLUMN research_id INTEGER'),
  // 17: the picture on a vault chart's person (owner 2026-12-23: "when I saved it into the vault, there is no more picture").
  //     `key` = the name under the picture, lower-cased; `photo_id` = a photo in data/photos/found.json, or NULL when the
  //     free search found none (asked again after 30 days). server/chart-photo.js.
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS person_photos (
      key TEXT PRIMARY KEY,
      photo_id TEXT,
      source TEXT NOT NULL,
      checked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `),
  // 18: life events the owner added by hand or the web search found for one person (owner 2026-12-25, server/person-events.js).
  //     `key` = the name under the picture, lower-cased (people.key). The researched events stay in the person's record;
  //     a row here with the same year and words as one of those only gives it its day. `url` = the page a web find states it on.
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS person_events (
      id INTEGER PRIMARY KEY,
      key TEXT NOT NULL,
      year INTEGER NOT NULL,
      date TEXT,
      what TEXT NOT NULL,
      source TEXT NOT NULL,
      url TEXT,
      build TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX IF NOT EXISTS idx_person_events_key ON person_events(key);
  `),
];

export function migrate(db) {
  const have = db.pragma('user_version', { simple: true });
  for (let n = have + 1; n <= MIGRATIONS.length; n++) {
    db.transaction(() => { MIGRATIONS[n - 1](db); db.pragma(`user_version = ${n}`); })();
  }
  return { from: have, to: MIGRATIONS.length };
}

export function openDb(file) {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');
  migrate(db);
  return db;
}
