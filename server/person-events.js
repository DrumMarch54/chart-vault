// A person's life events from three places, as ONE list (owner 2026-12-10: "Yeah all of it sounds good", 2026-12-25 "Do it."):
//   record  the researched ones on the person's record (server/chart-people.json, never changed here)
//   owner   added by hand in the Year Rows popup
//   web     found by Find Life Events on the Web: ONE paid search for ONE person, through ai.js like every paid call
// The person is the name under the picture (people.key), so every chart of the person shows the same events.
//
// - A date is never guessed: a web event is kept only with a page the search itself returned that the AI says states it.
// - A web find for a private person is refused: only someone the vault has a researched record for (a public figure).
// - A row with the same year and words as a researched event only gives that event its day; nothing researched is
//   ever reworded or removed. The owner's own and the web's events can be removed (hold), the researched ones cannot.
import { callModel, AiError, estimate, WEB_SEARCH_USD } from './ai.js';
import { keyOf } from './people.js';
import { COMMIT } from './build.js';

const SEARCHES = 2, MAX_NEW = 10, MAX_CALLS = 3;
const DATE = /^(\d{4})(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?)?$/;
const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const sortKey = (e) => `${e.date || e.year}`.padEnd(10, '-0');
const round = (n) => Math.round(n * 10000) / 10000;

// "2019-08-03", "2019-08" or "2019" (or the three parts) -> { year, date } ; throws with the reason for the screen.
export function cleanWhen({ date = '', year = '', month = '', day = '' } = {}, { now = new Date() } = {}) {
  const typed = clean(date, 12) || [year, month && String(month).padStart(2, '0'), month && day && String(day).padStart(2, '0')].filter(Boolean).join('-');
  const m = DATE.exec(typed);
  if (!m) throw new AiError('Give the year, or the month and year, or the whole date.');
  const y = Number(m[1]);
  if (y < 1000 || y > now.getUTCFullYear() + 1) throw new AiError(`The year ${y} cannot be right.`);
  if (m[3] && new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[3]))).getUTCDate() !== Number(m[3])) throw new AiError(`${m[2]}/${m[3]}/${y} is not a real day.`);
  return { year: y, date: m[2] ? typed : null };
}

const record = (db, key) => { const row = db.prepare('SELECT record FROM people WHERE key = ?').get(key); try { return row ? JSON.parse(row.record) : null; } catch { return null; } };
const own = (db, key) => db.prepare('SELECT id, year, date, what, source, url, created_at FROM person_events WHERE key = ? ORDER BY id').all(key);

// The one list. Each: { year, what, date?, source: 'record' | 'owner' | 'web', id? (removable), url?, day_from? }.
export function mergeEvents(recordEvents, rows) {
  const out = (recordEvents || []).map((e) => ({ year: e.year, what: e.what, ...(e.date ? { date: e.date } : {}), source: 'record' }));
  for (const r of rows || []) {
    const same = out.find((e) => e.source === 'record' && e.year === r.year && e.what === r.what);
    if (same) { if (r.date && (!same.date || same.date.length < r.date.length)) { same.date = r.date; same.day_from = r.source; same.day_id = r.id; if (r.url) same.url = r.url; } continue; }
    out.push({ year: r.year, what: r.what, ...(r.date ? { date: r.date } : {}), source: r.source, id: r.id, ...(r.url ? { url: r.url } : {}) });
  }
  return out.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}
export function eventsFor(db, title) {
  const key = keyOf(title), rec = key ? record(db, key) : null;
  return { key, known: !!(rec && rec.kind === 'person'), events: key ? mergeEvents(rec ? rec.events : [], own(db, key)) : [], find_usd: round(estimate('lookup', { inputChars: 24000, outputTokens: 1200 }) + SEARCHES * WEB_SEARCH_USD) };
}
// Every key that has rows here, for the vault-wide search (server/events.js).
export const ownEventsByKey = (db) => { const m = new Map(); for (const r of db.prepare('SELECT key, id, year, date, what, source, url FROM person_events ORDER BY id').all()) { if (!m.has(r.key)) m.set(r.key, []); m.get(r.key).push(r); } return m; };

export function addEvent(db, title, input, { source = 'owner', url = null, now = new Date() } = {}) {
  const key = keyOf(title);
  if (!key) throw new AiError('This chart has no name under its picture yet, so an event has no person to belong to. Swipe up, tap More, then Edit Name and Date.');
  const what = clean(input && input.what, 200);
  if (what.length < 3) throw new AiError('Say what happened, in a few words.');
  const { year, date } = cleanWhen(input, { now });
  const twin = db.prepare('SELECT id FROM person_events WHERE key = ? AND year = ? AND what = ? AND coalesce(date, \'\') = ?').get(key, year, what, date || '');
  if (twin) return { id: twin.id, existing: true };
  const id = db.prepare('INSERT INTO person_events (key, year, date, what, source, url, build) VALUES (?, ?, ?, ?, ?, ?, ?)').run(key, year, date, what, source, url, COMMIT).lastInsertRowid;
  return { id: Number(id), existing: false };
}
export function removeEvent(db, id) {
  const row = db.prepare('SELECT id, key, year, date, what, source FROM person_events WHERE id = ?').get(id);
  if (!row) return null;
  db.prepare('DELETE FROM person_events WHERE id = ?').run(id);
  return row;
}

const FIND_SYSTEM = `You research the life of ONE public figure for a private study tool. Search the web, then call give_events once.
Give the turning points of their life that a page you found dates to the DAY (or at least the month): arrests, charges, verdicts, sentences, releases from prison, marriages, divorces, births of children, deaths in the family, founding or selling a company, a first big success, an album, film or book coming out, an award, taking or leaving office, a ban, a firing, an accident, an illness made public, a death.
Rules:
- Only what a page you found states. Never a date from memory, never a guessed day. No page, no event.
- date: "YYYY-MM-DD" when the page gives the day, "YYYY-MM" when only the month.
- what: one plain sentence under 120 characters, past tense, no opinion ("Arrested in Romania on human trafficking charges").
- source: the address of the page that states it, exactly as the search returned it.
- KNOWN EVENTS are listed in the request. For one of those listed WITHOUT its day: give it again with "known" set to its words copied exactly, and the date. Never repeat a known event that already has its day.
- At most ${MAX_NEW} new events, the most important first. Private facts about people who are not public (a child's name, an address, a health detail never made public) are left out.
- If this is not a public figure, or you cannot tell who is meant, give no events and say so in "note".`;
const FIND_TOOL = { name: 'give_events', description: 'The dated life events found, each with the page that states it.', input_schema: { type: 'object', properties: {
  events: { type: 'array', items: { type: 'object', properties: { date: { type: 'string' }, what: { type: 'string' }, source: { type: 'string' }, known: { type: 'string', description: 'The exact words of a KNOWN event this dates; empty for a new event.' } }, required: ['date', 'what', 'source'] } },
  note: { type: 'string' } }, required: ['events'] } };
function searchResults(content, into) {
  for (const b of content || []) {
    if (b.type === 'web_fetch_tool_result' && b.content && b.content.url) into.add(b.content.url);
    if (b.type !== 'web_search_tool_result' || !Array.isArray(b.content)) continue;
    for (const r of b.content) if (r && r.type === 'web_search_result' && r.url) into.add(r.url);
  }
}

// Find Life Events on the Web: one person, one paid search. Returns what it added; nothing is added without a page.
const finding = new Set();
export async function findEvents(db, title, { log = () => {}, now = new Date() } = {}) {
  const key = keyOf(title), rec = key ? record(db, key) : null;
  if (!rec || rec.kind !== 'person') throw new AiError('The web search is only for a public figure the vault knows (one with an About card). Add this person\'s events by hand.');
  if (finding.has(key)) throw new AiError('Already searching for this person. Give it a moment.');
  finding.add(key);
  try {
    const before = mergeEvents(rec.events, own(db, key));
    const known = before.map((e) => `- ${e.date || e.year}${e.date && e.date.length === 10 ? '' : ' (day not known)'}: ${e.what}`).join('\n') || '(none)';
    const ask = `The person: ${rec.known_as || rec.title}${rec.born ? `, born ${rec.born}` : ''}. ${rec.summary || ''}\n\nKNOWN EVENTS:\n${known}`;
    const messages = [{ role: 'user', content: ask }], found = new Set();
    let usd = 0, seconds = 0, searches = 0, input = null;
    const est = estimate('lookup', { inputChars: 24000, outputTokens: 1200 }) + SEARCHES * WEB_SEARCH_USD;
    for (let calls = 1; calls <= MAX_CALLS; calls++) {
      const res = await callModel('lookup', { max_tokens: 3000, output_config: { effort: 'low' }, system: FIND_SYSTEM,
        tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: SEARCHES }, FIND_TOOL], messages,
      }, { estimateUsd: calls === 1 ? est : 0, what: `life events "${clean(rec.title, 40)}" call ${calls}` });
      usd += res.usd; seconds += res.seconds;
      const msg = res.message;
      searches += msg.usage?.server_tool_use?.web_search_requests || 0;
      searchResults(msg.content, found);
      if (msg.stop_reason === 'refusal') throw new AiError('The AI declined to search for this person.');
      const use = (msg.content || []).find((b) => b.type === 'tool_use' && b.name === 'give_events');
      if (use) { input = use.input || {}; break; }
      if (msg.stop_reason !== 'pause_turn') { messages.push({ role: 'assistant', content: msg.content }, { role: 'user', content: 'Now call give_events with what you found.' }); continue; }
      messages.push({ role: 'assistant', content: msg.content }); // the server resumes its own search turn
    }
    if (!input) throw new AiError(`No answer came back. This try cost $${usd.toFixed(2)}.`);
    let added = 0, dated = 0, dropped = 0;
    for (const e of (Array.isArray(input.events) ? input.events : []).slice(0, MAX_NEW + before.length)) {
      const url = clean(e.source, 500), what = clean(e.what, 200);
      let when; try { when = cleanWhen({ date: clean(e.date, 12) }, { now }); } catch { dropped++; continue; }
      if (!when.date || !found.has(url)) { dropped++; continue; } // no day or month, or a page the search never returned
      const knownAs = clean(e.known, 200), old = knownAs && before.find((x) => x.what === knownAs && x.year === when.year);
      if (old) { if (old.date && old.date.length >= when.date.length) continue; if (!addEvent(db, title, { date: when.date, what: old.what }, { source: 'web', url, now }).existing) dated++; continue; }
      if (knownAs || what.length < 3) { dropped++; continue; } // a "known" event that is not on the list: never a new event under other words
      if (before.some((x) => x.date === when.date && x.date.length === 10)) continue; // that day is already on the list
      if (added >= MAX_NEW) continue;
      if (!addEvent(db, title, { date: when.date, what }, { source: 'web', url, now }).existing) added++;
    }
    log(`life events "${rec.title}": ${added} added, ${dated} given a day, ${dropped} dropped (no page or no date), ${searches} searches, $${round(usd)}`);
    return { added, dated, dropped, usd: round(usd), seconds, searches, note: clean(input.note, 300), ...eventsFor(db, title) };
  } finally { finding.delete(key); }
}
