// Life events across the whole vault (owner 2026-12-10: "search the vault ... for events in people's life ... see what
// they were in in the yearly rows for the destiny rhythms during a particular event"; 2026-12-25: "Do it" to counting
// what people were in when they went to prison, founded something, died). Free: no AI, no outside call.
//
// - The events are the researched ones on each person's record (server/people.js, `events[]` and `died`); nothing is
//   guessed here. An event known only to the year has a destiny period and no year row; known to the month, no row either
//   (several rows touch a month); known to the day, the one row that holds the day.
// - The period and the rows are the Year Rows popup's own (public/numeroscope.js `periodsThrough`, `yearRows`), drawn
//   from the person's BIRTH-NAME chart (the longest name that is not a one-word study name).
// - Died is exact, never a word match: the person's own date of death ("his mother died" is not their death).
//   Every other kind is the words of the event, so a kind is a help for searching, not a fact about the person.
// - "By chance" (the yardstick beside every count): had each event fallen in ANY year of that same person's life so
//   far, how many would land in a period of this number; had it fallen on ANY day of that same year, how many would
//   land on a row with this number. A person born in a 9 year is in a 9 period all their life: without the yardstick
//   that would read as a finding.
import { Numeroscope } from './positions.js';
import { mergeEvents, ownEventsByKey } from './person-events.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STUDY = /^\S+\s+\d+$/; // "MrBeast 16": one name studied with a number, never the birth name

// What kind of moment, by the event's own words. Died is not here: it comes from the date of death.
export const EVENT_KINDS = [
  { key: 'prison', label: 'Arrest, Charge or Prison', re: /\b(prison|jail|sentenced|convicted|conviction|imprison\w*|incarcerat\w*|arrest\w*|indicted|indictment|charged with|pleaded guilty|pled guilty|found guilty)\b/i },
  { key: 'founded', label: 'Founded or Launched', re: /\b(co-?found\w*|found(?:ed|s|ing)|launch(?:ed|es)|started (?:a|an|his|her|the|their) (?!\w* ?(?:prison|sentence|term|trial))|opened (?:a|an|his|her|the|their) (?!investigation|inquiry|probe|case)|established (?:a|an|his|her|the|their) |incorporated|set up)\b/i },
  { key: 'died', label: 'Died' },
  { key: 'office', label: 'Elected or Took Office', re: /\b(elected|re-?elected|inaugurated|took office|sworn in|appointed|became (?:president|prime minister|chancellor|governor|senator|mayor|king|queen|pope|ceo|chairman))\b/i },
  { key: 'award', label: 'Award or Title Won', re: /\b(won|wins|award\w*|oscar|grammy|emmy|nobel|pulitzer|champion\w*|gold medal|world title)\b/i },
  { key: 'work', label: 'Released a Work', re: /\b(released|debut\w*|published|premiered?|premieres)\b/i },
  { key: 'scandal', label: 'Scandal, Ban or Lawsuit', re: /\b(scandal|accused|allegation\w*|lawsuit|sued|banned|ban|fired|resigned|controvers\w*|impeach\w*|cancel+ed|deplatformed|suspended)\b/i },
  { key: 'money', label: 'Sale, Deal or Bankruptcy', re: /\b(billion\w*|sold|acquired|acquisition|ipo|went public|bankrupt\w*|bought)\b/i },
  { key: 'family', label: 'Marriage, Divorce or a Child', re: /\b(married|marries|wedding|divorc\w*|separated|gave birth|birth of|became a (?:father|mother))\b/i },
  { key: 'health', label: 'Illness, Injury or Accident', re: /\b(diagnosed|cancer|overdose\w*|accident|injur\w*|stroke|hospital\w*|rehab|crash\w*|survived)\b/i },
];
const KIND = Object.fromEntries(EVENT_KINDS.map((k) => [k.key, k]));

const shown = (v, plain) => (v ? (plain && v.sum < 10 ? String(v.sum) : v.text) : '');
// One name for a number however a row writes it (9 on a plain row, 9/9 on a sum row): what the counts go by.
const keyOf = (v) => (v ? (v.sum < 10 ? String(v.sum) : v.text) : '');
const parts = (date, year) => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(date || ''); return m ? { y: +m[1], m: +m[2], d: m[3] ? +m[3] : null } : { y: year || null, m: null, d: null }; };
const whenOf = (t) => (t.d ? `${MON[t.m - 1]} ${t.d}, ${t.y}` : t.m ? `${MON[t.m - 1]} ${t.y}` : String(t.y));
const inRow = (x, t) => (t.m > x.month || (t.m === x.month && t.d >= x.day)) && (t.m < x.until.month || (t.m === x.until.month && t.d <= x.until.day));
const dayOfYear = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000);
const add = (map, key, n) => map.set(key, (map.get(key) || 0) + n);

// The chart a person's rows are drawn from: a full date and a name, the birth name (longest, not a study name) first.
function mainChart(charts) {
  const ok = charts.filter((c) => c.day && c.month && c.year >= 1000 && String(c.name || '').trim());
  const words = (c) => String(c.name).trim().split(/\s+/).length;
  return ok.sort((a, b) => (STUDY.test(a.name.trim()) - STUDY.test(b.name.trim())) || words(b) - words(a) || a.image_id - b.image_id)[0] || null;
}

// Every event of every person who has a chart, each with what the person was in. Kept until a person or a chart changes.
let kept = null;
export function allEvents(db, { now = new Date() } = {}) {
  const sig = JSON.stringify(db.prepare("SELECT (SELECT count(*) || ':' || coalesce(max(updated_at), '') FROM people) p, (SELECT count(*) || ':' || coalesce(max(updated_at), '') FROM chart_inputs) c, (SELECT count(*) FROM images WHERE kind = 'chart') i, (SELECT count(*) || ':' || coalesce(max(id), 0) FROM person_events) e").get()) + now.getUTCFullYear();
  if (kept && kept.sig === sig && kept.db === db) return kept.list;
  const charts = db.prepare(`SELECT pc.person_id, i.id AS image_id, ci.day, ci.month, ci.year, ci.name FROM person_charts pc
    JOIN images i ON i.id = pc.image_id JOIN chart_inputs ci ON ci.image_id = i.id`).all();
  const byPerson = new Map();
  for (const c of charts) { if (!byPerson.has(c.person_id)) byPerson.set(c.person_id, []); byPerson.get(c.person_id).push(c); }
  const list = [];
  // The owner's own and the web's events (server/person-events.js) join the researched ones; someone with only those
  // (no researched record) is a person here too, by the name under the picture.
  const extra = ownEventsByKey(db);
  const people = db.prepare('SELECT id, key, record FROM people').all().map((row) => { let rec = null; try { rec = JSON.parse(row.record); } catch { /* skipped */ } return { id: row.id, key: row.key, rec, charts: byPerson.get(row.id) || [] }; });
  const known = new Set(people.map((p) => p.key));
  for (const key of extra.keys()) {
    if (known.has(key)) continue;
    const cs = db.prepare("SELECT i.id AS image_id, i.title, ci.day, ci.month, ci.year, ci.name FROM images i JOIN chart_inputs ci ON ci.image_id = i.id WHERE i.kind = 'chart' AND lower(trim(i.title)) = ?").all(key);
    if (cs.length) people.push({ id: `k:${key}`, key, rec: { kind: 'person', title: cs[0].title, events: [] }, charts: cs });
  }
  for (const row of people) {
    const main = mainChart(row.charts);
    if (!main) continue;
    const rec = row.rec;
    if (!rec || rec.kind !== 'person') continue;
    const input = { day: main.day, month: main.month, year: main.year, name: main.name, augment: true }, by = Number(main.year);
    const died = parts(rec.died), last = died.y || now.getUTCFullYear();
    // The person's life so far, year by year: the share of it spent in each period number (the yardstick).
    const life = new Map(), span = Math.max(1, last - by + 1);
    for (const p of Numeroscope.periodsThrough(by, last)) add(life, p.number, (Math.min(p.end, last) - p.start + 1) / span);
    const events = mergeEvents(rec.events, extra.get(row.key)).map((e) => ({ what: e.what, t: parts(e.date, e.year), died: false }));
    // The death: the event dated to it becomes the death; none such, one is added from the record.
    if (died.y) {
      const same = events.find((e) => e.t.y === died.y && (!e.t.m || e.t.m === died.m) && (!e.t.d || e.t.d === died.d) && /\b(died|dies|death|killed|assassinated|murdered|shot dead|suicide|executed)\b/i.test(e.what));
      if (same) { same.died = true; same.t = died; } else events.push({ what: 'Died', t: died, died: true });
    }
    const rowsOf = new Map();
    for (const e of events) {
      const t = e.t;
      if (!t.y || t.y < by || t.y > now.getUTCFullYear() + 1) continue;
      const ps = Numeroscope.periodsThrough(by, t.y), p = ps[ps.length - 1];
      if (!p) continue;
      if (!rowsOf.has(t.y)) rowsOf.set(t.y, Numeroscope.yearRows(input, t.y));
      const yr = rowsOf.get(t.y);
      const x = t.d && yr ? yr.rows.find((r) => inRow(r, t)) : null;
      const cells = (r) => { const plain = r.source !== 'sum'; return { source: r.source, human: [shown(r.main, plain), shown(r.aura), shown(r.shadow, plain)], psychic: [shown(r.psyche.main, plain), shown(r.psyche.aura), shown(r.psyche.shadow, plain)] }; };
      // The yardstick for the row: every row of that year, weighted by its days.
      let chance = null;
      if (x) {
        chance = { human: new Map(), psychic: new Map() };
        const total = dayOfYear(t.y, 12, 31) + 1;
        for (const r of yr.rows) { const days = (dayOfYear(t.y, r.until.month, r.until.day) - dayOfYear(t.y, r.month, r.day) + 1) / total; if (r.main) add(chance.human, keyOf(r.main), days); if (r.psyche.main) add(chance.psychic, keyOf(r.psyche.main), days); }
      }
      const age = t.y - by - (t.m && (t.m < main.month || (t.m === main.month && (t.d || 31) < main.day)) ? 1 : 0);
      const kinds = e.died ? ['died'] : EVENT_KINDS.filter((k) => k.re && k.re.test(e.what)).map((k) => k.key);
      list.push({
        person_id: row.id, title: rec.title, image_id: main.image_id, inputs: { day: main.day, month: main.month, year: main.year, name: main.name },
        what: e.what, when: whenOf(t), year: t.y, date: t.d ? `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}` : t.m ? `${t.y}-${String(t.m).padStart(2, '0')}` : null,
        known: t.d ? 'day' : t.m ? 'month' : 'year', age: Math.max(0, age), kinds,
        period: { number: p.number, planet: p.planet, start: p.start, end: p.end, words: yr ? yr.formula.words : '' },
        row: x ? { label: `${MON[x.month - 1]} ${x.day} – ${MON[x.until.month - 1]} ${x.until.day}`, ...cells(x) } : null,
        _life: life, _chance: chance, _key: x ? { human: keyOf(x.main), psychic: keyOf(x.psyche.main) } : null,
      });
    }
  }
  list.sort((a, b) => (b.date || String(b.year)).localeCompare(a.date || String(a.year)) || a.title.localeCompare(b.title));
  kept = { sig, db, list };
  return list;
}

const words = (q) => String(q || '').toLowerCase().match(/[a-z0-9']+/g) || [];
const round = (n) => Math.round(n * 10) / 10;
// Counts with their yardstick, the biggest first: [{ key, count, chance }]. `chance` = how many by chance alone.
function tally(items, keyOf, chanceOf) {
  const count = new Map(), chance = new Map();
  for (const e of items) { const k = keyOf(e); if (!k) continue; add(count, k, 1); for (const [n, share] of chanceOf(e)) add(chance, n, share); }
  return [...count].map(([key, n]) => ({ key, count: n, chance: round(chance.get(key) || 0) })).sort((a, b) => b.count - a.count || String(a.key).localeCompare(String(b.key), 'en', { numeric: true }));
}

// The search: a kind, words (every word must be in the event or the person's name), or both. Nothing asked = everything.
// `period` (a destiny period number) and `num` (a year row number) narrow the LIST only: the counts stay those of the
// whole search, so a tapped line of the patterns still stands among the others.
export function searchEvents(db, { q = '', kind = '', period = '', num = '', limit = 40, offset = 0 } = {}, opts = {}) {
  const all = allEvents(db, opts), ws = words(q), k = KIND[kind] ? kind : '';
  const hit = (e) => (!k || e.kinds.includes(k)) && ws.every((w) => `${e.what} ${e.title}`.toLowerCase().includes(w));
  const found = ws.length || k ? all.filter(hit) : all;
  const rowed = found.filter((e) => e.row);
  const per = Number(period) >= 1 && Number(period) <= 9 ? Number(period) : 0, n = /^\d{1,2}(\/\d)?$/.test(String(num)) ? String(num) : '';
  const items = per ? found.filter((e) => e.period.number === per) : n ? rowed.filter((e) => e._key.human === n) : found;
  const strip = ({ _life, _chance, _key, ...e }) => e;
  return {
    q: ws.join(' '), kind: k, period: per || null, num: per ? '' : n, total: found.length, people: new Set(found.map((e) => e.person_id)).size, with_row: rowed.length,
    all: all.length, kinds: EVENT_KINDS.map((x) => ({ key: x.key, label: x.label, count: all.filter((e) => e.kinds.includes(x.key)).length })),
    patterns: {
      periods: tally(found, (e) => e.period.number, (e) => e._life).map((p) => ({ ...p, planet: Numeroscope.PLANETS[p.key] })),
      human: tally(rowed, (e) => e._key.human, (e) => e._chance.human),
    },
    shown: items.length, items: items.slice(offset, offset + limit).map(strip), more: items.length > offset + limit,
  };
}
