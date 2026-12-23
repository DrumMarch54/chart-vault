// A picture for each Look Up result (owner 2026-12-10: "whenever I use the lookup feature, it shows me an image of
// the person"). Free: Wikidata finds who it is, the picture is their own file on Wikimedia Commons (free licences),
// fetched and kept by server/photos.js exactly like the chart photos. Nothing about the owner is sent: only the
// public names the web search returned.
//
// A wrong face is worse than none (the same rule as tools/people/photos.mjs): a result gets a picture ONLY when
// exactly one Wikidata item with its name was born (a business: founded; an event: happened) on its date. A date
// known only to the year needs the exact name too. A person: their photo (P18). A business: its logo (P154), else
// its picture. An event: its picture. No match, no picture, and the card simply has none.
import { registerPhoto } from './photos.js';

const UA = 'chart-vault-photos/1.0 (personal numerology app; one lookup per result)';
const API = 'https://www.wikidata.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const CALLS = [];
const note = (entry) => { CALLS.push({ at: new Date().toISOString(), ...entry }); if (CALLS.length > 20) CALLS.shift(); };

export const norm = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const vals = (e, p) => ((e.claims && e.claims[p]) || []).filter((c) => c.rank !== 'deprecated' && c.mainsnak && c.mainsnak.datavalue)
  .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred')).map((c) => c.mainsnak.datavalue.value);
const DATE_PROPS = { person: ['P569'], business: ['P571', 'P1619', 'P580'], event: ['P585', 'P580', 'P571'], country: ['P571'], product: ['P577', 'P5204', 'P729', 'P571', 'P580'] };
const IMAGE_PROPS = { person: ['P18'], business: ['P154', 'P18'], event: ['P18'], country: ['P41', 'P18'], product: ['P18', 'P154'] };

// The names to search and the dates to match, from one Look Up result.
export function wanted(p) {
  const names = [...new Set([p.known_as, p.birth_name, ...(p.names || []).map((n) => n.chart)].map((n) => String(n || '').trim()).filter(Boolean))].slice(0, 3);
  const days = [...new Set([p.birth_date, ...(p.dates || []).filter((d) => !d.partial).map((d) => d.date)].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '')))];
  const years = [...new Set((p.dates || []).filter((d) => d.partial && !d.no_year).map((d) => d.date.slice(0, 4)))];
  return { names, days, years };
}

// Which of the Wikidata items read is the one: exactly one, or none. Pure, so the tests drive it.
export function pickItem(kind, entities, { names, days, years }) {
  const human = (e) => vals(e, 'P31').some((v) => v.id === 'Q5');
  const when = (e) => DATE_PROPS[kind].flatMap((p) => vals(e, p)).filter((v) => v && v.time)
    .map((v) => ({ day: v.precision >= 11 ? v.time.slice(1, 11) : null, year: v.time.slice(1, 5) }));
  const labels = (e) => [e.labels && e.labels.en && e.labels.en.value, ...((e.aliases && e.aliases.en) || []).map((a) => a.value)].filter(Boolean).map(norm);
  const exact = (e) => names.some((n) => labels(e).includes(norm(n)));
  const hits = entities.filter((e) => (kind === 'person' ? human(e) : !human(e))).filter((e) => {
    const w = when(e);
    if (days.length && w.some((b) => b.day && days.includes(b.day))) return true;
    const ys = years.length ? years : days.map((d) => d.slice(0, 4));
    return exact(e) && w.some((b) => ys.includes(b.year)) && !(days.length && w.some((b) => b.day)); // a full date on both sides must agree
  });
  if (hits.length !== 1) return null;
  const e = hits[0];
  const file = IMAGE_PROPS[kind].map((p) => vals(e, p)[0]).find(Boolean);
  return file ? { qid: e.id, file } : null;
}

async function getJson(url, fetchFn, signal) {
  const res = await fetchFn(url, { headers: { 'User-Agent': UA }, signal });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

// Fills `photo` on every result that has one. Never throws: a failure only means no picture (and is in the snapshot).
export async function addLookupPhotos(dir, people, { fetchFn = fetch, timeoutMs = 12_000, strict = false } = {}) {
  const t0 = Date.now(), signal = AbortSignal.timeout(timeoutMs);
  const want = people.map((p) => ({ p, w: wanted(p) })).filter(({ w }) => w.names.length && (w.days.length || w.years.length));
  let found = 0;
  try {
    // 1. Search each name; 2. read every candidate in one go.
    const ids = new Map();
    await Promise.all(want.map(async (x) => {
      const set = new Set();
      for (const n of x.w.names) {
        const b = await getJson(`${API}?action=wbsearchentities&format=json&language=en&type=item&limit=7&search=${encodeURIComponent(n)}`, fetchFn, signal);
        for (const s of b.search || []) set.add(s.id);
      }
      ids.set(x, [...set]);
    }));
    const all = [...new Set([...ids.values()].flat())].slice(0, 50);
    const ent = all.length ? (await getJson(`${API}?action=wbgetentities&format=json&props=claims|labels|aliases&languages=en&ids=${all.join('|')}`, fetchFn, signal)).entities || {} : {};
    const picks = [];
    for (const x of want) {
      const hit = pickItem(x.p.kind || 'person', ids.get(x).map((id) => ent[id]).filter(Boolean).map((e) => ({ ...e, id: e.id })), x.w);
      if (hit) picks.push({ ...x, ...hit });
    }
    if (!picks.length) { note({ ok: true, what: people.map((p) => p.known_as).join(', '), found: 0, seconds: (Date.now() - t0) / 1000 }); return 0; }
    // 3. Who made each picture and its licence (shown under it); a file with no licence on file is not used.
    const titles = [...new Set(picks.map((x) => 'File:' + x.file.replace(/_/g, ' ')))];
    const b = await getJson(`${COMMONS}?action=query&format=json&prop=imageinfo&iiprop=extmetadata|mime&titles=${encodeURIComponent(titles.join('|'))}`, fetchFn, signal);
    const norms = new Map(((b.query && b.query.normalized) || []).map((n) => [n.to, n.from]));
    const meta = new Map();
    for (const pg of Object.values((b.query && b.query.pages) || {})) {
      const ii = pg.imageinfo && pg.imageinfo[0];
      if (ii) meta.set(norms.get(pg.title) || pg.title, ii);
    }
    for (const x of picks) {
      const ii = meta.get('File:' + x.file.replace(/_/g, ' '));
      const m = (ii && ii.extmetadata) || {};
      const license = stripHtml(m.LicenseShortName && m.LicenseShortName.value);
      if (!license || !/^image\/(jpeg|png|webp|gif|tiff|svg\+xml)$/.test((ii && ii.mime) || '')) continue;
      // A person's photo is never their logo, icon or signature.
      if (x.p.kind === 'person' && /(^|[^a-z])(logo|icon|signature)([^a-z]|$)|\.svg$/i.test(x.file)) continue;
      x.p.photo = registerPhoto(dir, { qid: x.qid, file: x.file, title: x.p.known_as || x.p.birth_name,
        credit: stripHtml(m.Artist && m.Artist.value).slice(0, 100) || null, license, license_url: (m.LicenseUrl && m.LicenseUrl.value) || null });
      found++;
    }
    note({ ok: true, what: people.map((p) => p.known_as).join(', '), found, seconds: (Date.now() - t0) / 1000 });
  } catch (err) {
    note({ ok: false, what: people.map((p) => p.known_as).join(', '), found, seconds: (Date.now() - t0) / 1000, error: String(err.message).slice(0, 160) });
    if (strict) throw err; // the chart's own search must tell "none" from "could not ask" (server/chart-photo.js)
  }
  return found;
}

export function lookupPhotosReport() {
  const lines = [`LOOK UP PHOTOS (server/lookup-photos.js; Wikidata + Commons, free): last ${CALLS.length} this process`];
  for (const c of CALLS.slice().reverse()) lines.push(`  ${c.at} ${c.ok ? 'ok' : 'FAILED'} "${c.what}" → ${c.found} picture${c.found === 1 ? '' : 's'} ${Math.round(c.seconds * 10) / 10}s${c.error ? ` ${c.error}` : ''}`);
  if (!CALLS.length) lines.push('  none');
  return lines;
}
