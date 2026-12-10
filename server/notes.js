// The owner's notes on a person (owner 2026-12-10: "notes on a particular person's chart"). One note per person:
// every chart with the same name under the picture (images.title, the same match as personCharts) shows and edits
// the same note. Not searchable on purpose (owner: "being able to find it in the search feature nah").
// A chart with no name keeps its own note under "#<id>". Renaming the last chart of a name carries its note along.

export const MAX_NOTE = 5000;

const keyOf = (img) => (img.title && img.title.trim() ? img.title.trim().toLowerCase() : `#${img.id}`);

export function noteFor(db, img) {
  const row = db.prepare('SELECT text, updated_at FROM person_notes WHERE key = ?').get(keyOf(img));
  return row ? { text: row.text, updated_at: row.updated_at } : { text: '', updated_at: null };
}

// Empty text removes the note.
export function setNote(db, img, text) {
  const t = String(text ?? '').replace(/\r\n?/g, '\n').trim();
  if (t.length > MAX_NOTE) throw new Error(`That note is too long (${MAX_NOTE} letters at most).`);
  const key = keyOf(img);
  if (!t) { db.prepare('DELETE FROM person_notes WHERE key = ?').run(key); return { text: '', updated_at: null }; }
  db.prepare(`INSERT INTO person_notes (key, text, updated_at) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    ON CONFLICT(key) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at`).run(key, t);
  return noteFor(db, img);
}

// Called after a chart's name changed from `before` (the image as it was). When no chart keeps the old name, its note
// moves to the new name, unless the new name already has a note of its own (then nothing is overwritten).
export function carryNote(db, before, after) {
  const from = keyOf(before), to = keyOf(after);
  if (from === to) return;
  const note = db.prepare('SELECT 1 FROM person_notes WHERE key = ?').get(from);
  if (!note) return;
  const stillThere = before.title && before.title.trim()
    ? db.prepare("SELECT 1 FROM images WHERE kind = 'chart' AND lower(trim(title)) = ?").get(from) : null;
  if (stillThere) return;
  if (db.prepare('SELECT 1 FROM person_notes WHERE key = ?').get(to)) return;
  db.prepare('UPDATE person_notes SET key = ? WHERE key = ?').run(to, from);
}

export const noteCount = (db) => db.prepare('SELECT count(*) AS n FROM person_notes').get().n;
