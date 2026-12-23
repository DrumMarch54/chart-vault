// The picture on a vault chart (owner 2026-12-23: Look Up showed a picture, "when I saved it into the vault, there is
// no more picture ... on some charts there is no picture"). Three places, in this order:
//   1. the seed (server/chart-photos.json, photos.js): the people researched by a Claude session;
//   2. the picture Look Up found, kept with the person by Save to Vault (`linkPhoto`, table person_photos);
//   3. a search the first time the chart is opened: the same free Wikidata + Commons search as Look Up
//      (lookup-photos.js) and the same rule (exactly one person with the name born that day, else no picture).
//      Still none: the Look Up search that found this person (same name, same date) lends its picture, or its
//      pages are asked for a web picture (web-photos.js, owner 2026-12-23 "Add web pictures").
//      "None" is remembered for 30 days; a search that could not be made is not remembered at all.
// One person = one name under the picture, so the picture belongs to that name and every chart of theirs shows it.
// A chart the owner tagged friend, family or me is never searched: a private person's name is not sent anywhere.
import { keyOf } from './people.js';
import { photoFor, foundPhoto } from './photos.js';
import { addLookupPhotos } from './lookup-photos.js';
import { addWebPhotos } from './web-photos.js';

const PRIVATE_TAGS = new Set(['friend', 'friends', 'family', 'me']);
const AGAIN_MS = 30 * 24 * 3600 * 1000;
const idIn = (photo) => ((photo && /\/api\/photos\/([\w-]+)\.jpg$/.exec(photo.url)) || [])[1] || null;
const keep = (db, key, photoId, source) => db.prepare(`INSERT INTO person_photos (key, photo_id, source) VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET photo_id = excluded.photo_id, source = excluded.source, checked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`).run(key, photoId, source);

// Save to Vault from Look Up: the picture shown on the card stays with the person. Only a photo this server found.
export function linkPhoto(db, dir, imageId, photoId) {
  const row = db.prepare('SELECT title FROM images WHERE id = ?').get(imageId);
  const key = keyOf(row && row.title);
  if (!key || !foundPhoto(dir, photoId)) return false;
  keep(db, key, photoId, 'lookup');
  return true;
}

// The kept picture for a name, no search. null = none kept.
export function linkedPhoto(db, dir, title) {
  const row = db.prepare('SELECT photo_id FROM person_photos WHERE key = ?').get(keyOf(title));
  return (row && row.photo_id && foundPhoto(dir, row.photo_id)) || null;
}

const inflight = new Map();
// `img` = getImage's answer, `person` = personFor's (or null). Throws only when the search could not be made.
// The newest kept Look Up result for this person: the same name (under the picture, or the birth name) and the same day.
function lookedUp(db, key, name, date) {
  const rows = db.prepare("SELECT result FROM lookups WHERE lower(names) LIKE '%' || ? || '%' ORDER BY id DESC LIMIT 20").all(key.toLowerCase());
  for (const r of rows) {
    let people = []; try { people = JSON.parse(r.result).people || []; } catch { /* a broken row is skipped */ }
    const hit = people.find((p) => (p.kind || 'person') === 'person' && (keyOf(p.known_as) === key || (name && keyOf(p.birth_name) === keyOf(name)))
      && (p.birth_date === date || (p.dates || []).some((d) => d.date === date)));
    if (hit) return hit;
  }
  return null;
}
export async function chartPhoto(db, dir, img, { person = null, fetchFn = fetch, lookup, now = Date.now() } = {}) {
  if (!img || !img.title || img.title_check) return null;
  const seeded = (!person || person.kind === 'person') && photoFor(img.title);
  if (seeded) return seeded;
  const key = keyOf(img.title);
  const row = db.prepare('SELECT photo_id, source, checked_at FROM person_photos WHERE key = ?').get(key);
  if (row && row.photo_id) { const ph = foundPhoto(dir, row.photo_id); if (ph) return ph; }
  else if (row && row.source === 'search2' && now - Date.parse(row.checked_at) < AGAIN_MS) return null; // 'search' = asked before web pictures existed
  const i = img.inputs;
  if (person && person.kind !== 'person') return null;
  if (!i || !i.day || !i.month || !i.year) return null;
  if ((img.tags || []).some((t) => PRIVATE_TAGS.has(String(t.name).toLowerCase()))) return null;
  if (!inflight.has(key)) {
    inflight.set(key, (async () => {
      const date = `${String(i.year).padStart(4, '0')}-${String(i.month).padStart(2, '0')}-${String(i.day).padStart(2, '0')}`;
      const p = { kind: 'person', known_as: img.title, birth_name: i.name, birth_date: date };
      try {
        await addLookupPhotos(dir, [p], { fetchFn, timeoutMs: 8000, strict: true });
        if (!p.photo) {
          const past = lookedUp(db, key, i.name, date);
          const id = past && idIn(past.photo);
          if (id && foundPhoto(dir, id)) p.photo = foundPhoto(dir, id);
          else if (past) { const q = { ...past, photo: null }; await addWebPhotos(dir, [q], { fetchFn, lookup }); p.photo = q.photo; }
        }
        keep(db, key, idIn(p.photo), 'search2');
        return p.photo || null;
      } finally { inflight.delete(key); }
    })());
  }
  return inflight.get(key);
}

export function chartPhotosReport(db) {
  const g = (sql) => db.prepare(sql).get().c;
  return [`CHART PHOTOS (server/chart-photo.js): kept from Look Up ${g("SELECT count(*) c FROM person_photos WHERE source = 'lookup' AND photo_id IS NOT NULL")}   found by the chart's own search ${g("SELECT count(*) c FROM person_photos WHERE source LIKE 'search%' AND photo_id IS NOT NULL")}   searched, none ${g('SELECT count(*) c FROM person_photos WHERE photo_id IS NULL')}`];
}
