// Who a chart is: the name shown under its thumbnail and at the top of the viewer.
// Kept on the image row (title, title_source, title_check), never as a tag: tags stay exactly as the
// owner wrote them and are for searching; the name is for reading at a glance. "First Last", a stage
// name when that is how the person is known, "Name · Group" when the group is what they are known for.
//
// Seed: server/chart-titles.json, one entry per filename, decided once from the owner's tags, the
// name typed into the paid tool, and what a chat knew. Merge-only at startup: a chart that already
// has a name (an owner edit above all) is never touched. check = the owner should confirm it.
import fs from 'node:fs';

export const MAX_TITLE = 80;

export function loadTitleSeed() {
  try { return JSON.parse(fs.readFileSync(new URL('./chart-titles.json', import.meta.url), 'utf8')); } catch { return []; }
}

export function seedTitles(db, seed) {
  const find = db.prepare('SELECT id, title FROM images WHERE filename = ?');
  const put = db.prepare('UPDATE images SET title = ?, title_source = ?, title_check = ? WHERE id = ?');
  let added = 0, skipped = 0, unknown = 0;
  db.transaction(() => {
    for (const s of seed) {
      const row = find.get(s.filename);
      if (!row) { unknown++; continue; }
      if (row.title !== null) { skipped++; continue; }
      put.run(clean(s.title), s.source || 'known', s.check ? 1 : 0, row.id);
      added++;
    }
  })();
  return { added, skipped, unknown };
}

// "First Last" from a typed full name: the first word and the last word; a lone word stays as it is.
// A trailing "Jr.", "Sr.", "II", "III" belongs to the last name and is kept with it.
export function shortName(full) {
  const words = clean(full).split(' ').filter(Boolean);
  if (words.length <= 2) return words.join(' ');
  const suffix = /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(words[words.length - 1]) ? words.pop() : null;
  const last = words.length > 1 ? words[words.length - 1] : '';
  return [words[0], last, suffix].filter(Boolean).join(' ');
}

export function clean(title) {
  return String(title || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
}

// The owner typed (or fixed) the name: it is theirs now and needs no checking. An empty name is allowed
// (the thumbnail falls back to the first tag) and is still "decided by the owner".
export function setTitle(db, imageId, title) {
  const t = clean(title);
  db.prepare("UPDATE images SET title = ?, title_source = 'owner', title_check = 0 WHERE id = ?").run(t, imageId);
  return t;
}

export function acceptTitle(db, imageId) {
  db.prepare('UPDATE images SET title_check = 0 WHERE id = ?').run(imageId);
}

// Charts whose name still needs the owner's eye: flagged by the seed (a guess, a first name with no
// last name), or empty. Owner-decided names are never listed; keeping the name as it is clears the flag.
export function titlesToCheck(db, limit = 500) {
  const rows = db.prepare(`SELECT i.id, i.filename, i.title, i.title_source, i.title_check, (i.stored_path IS NOT NULL) AS has_file, c.name AS typed, c.day, c.month, c.year
    FROM images i LEFT JOIN chart_inputs c ON c.image_id = i.id
    WHERE i.kind = 'chart' AND COALESCE(i.title_source, '') != 'owner'
      AND (i.title_check = 1 OR i.title IS NULL OR i.title = '')
    ORDER BY (i.title IS NULL OR i.title = '') DESC, i.title_check DESC, (i.taken_at IS NULL), i.taken_at DESC, i.id DESC LIMIT ?`).all(limit);
  const tagsFor = db.prepare(`SELECT t.name FROM image_tags it JOIN tags t ON t.id = it.tag_id WHERE it.image_id = ? AND t.kind = 'name' ORDER BY t.name`);
  for (const r of rows) { r.has_file = !!r.has_file; r.tags = tagsFor.all(r.id).map((t) => t.name); }
  return rows;
}

export function titleStats(db) {
  const g = (sql) => db.prepare(sql).get().c;
  return {
    named: g("SELECT count(*) c FROM images WHERE kind = 'chart' AND title IS NOT NULL AND title != ''"),
    unnamed: g("SELECT count(*) c FROM images WHERE kind = 'chart' AND (title IS NULL OR title = '')"),
    by_owner: g("SELECT count(*) c FROM images WHERE kind = 'chart' AND title_source = 'owner'"),
    to_check: titlesToCheck(db).length,
  };
}

// SQL that narrows images to those whose name has a word STARTING with `word`, any case:
// "john" finds "John Smith", "Elton John" and "Johnny Depp"; "smith" finds "John Smith".
export function nameSql(word, params) {
  const w = clean(word).toLowerCase();
  if (!w) return '';
  // The name under the picture, the same name run together ("theovon" finds Theo Von), or the name typed into the
  // chart ("Kurnatowski" finds Theo Von's birth-name chart, owner 2026-12-08).
  params.push(`% ${escapeLike(w)}%`, `${escapeLike(w.replace(/ /g, ''))}%`, `% ${escapeLike(w)}%`);
  return ` AND ((' ' || lower(i.title)) LIKE ? ESCAPE '\\' OR replace(lower(i.title), ' ', '') LIKE ? ESCAPE '\\'
    OR i.id IN (SELECT image_id FROM chart_inputs WHERE (' ' || lower(name)) LIKE ? ESCAPE '\\'))`;
}

// Name suggestions for the search box: every distinct name with a word starting with what was typed,
// most charts first; plus how many charts match the word itself.
export function suggestNames(db, q, { kind = 'chart', limit = 12 } = {}) {
  const w = clean(q).toLowerCase();
  if (!w) return { word: '', count: 0, names: [] };
  const params = [kind];
  const where = `WHERE i.kind = ? AND i.title IS NOT NULL AND i.title != '' ${nameSql(w, params)}`;
  const count = db.prepare(`SELECT count(*) c FROM images i ${where}`).get(...params).c;
  // One row per person: the count is ALL their charts, not only the ones whose own name matched (owner 2026-12-08).
  const names = db.prepare(`SELECT i.title AS name, (SELECT count(*) FROM images j WHERE j.kind = i.kind AND lower(trim(j.title)) = lower(trim(i.title))) AS count
    FROM images i ${where} GROUP BY lower(trim(i.title)) ORDER BY count DESC, i.title COLLATE NOCASE LIMIT ?`).all(...params, limit);
  return { word: w, count, names };
}

function escapeLike(s) { return s.replace(/[\\%_]/g, (c) => '\\' + c); }

// For the search box (owner 2026-11-28, "just the name"): per tag, how many of its charts are already found by the
// name typed (`named`, the same word-start match as suggestNames) and, when they all share one name, that name
// (`title`): a nickname tag ("Penguinz0") then says whose it is. A tag whose charts are all `named` is shown once.
export function tagCoverage(db, q, tags, { kind = 'chart' } = {}) {
  const w = clean(q).toLowerCase(), out = {};
  for (const name of (tags || []).slice(0, 60)) {
    const rows = db.prepare(`SELECT i.id, i.title FROM images i JOIN image_tags it ON it.image_id = i.id JOIN tags t ON t.id = it.tag_id
      WHERE t.name = ? AND i.kind = ?`).all(String(name), kind);
    if (!rows.length) continue;
    let named = 0;
    if (w) { const params = [String(name), kind]; named = db.prepare(`SELECT count(*) c FROM images i JOIN image_tags it ON it.image_id = i.id JOIN tags t ON t.id = it.tag_id
      WHERE t.name = ? AND i.kind = ? AND i.title IS NOT NULL AND i.title != '' ${nameSql(w, params)}`).get(...params).c; }
    const titles = [...new Set(rows.map((r) => r.title).filter(Boolean))];
    out[name] = { count: rows.length, named, title: titles.length === 1 && rows.every((r) => r.title) ? titles[0] : null };
  }
  return out;
}
