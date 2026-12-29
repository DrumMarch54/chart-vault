// "Look Up Someone" (owner's ask 2026-11-01): the owner says a name ("Fifty Cent") or describes someone
// ("the rapper who got shot nine times"); Claude Haiku 5.5 searches the web for the person's birth name and
// birth date and hands back up to three people. Businesses and organizations too (owner 2026-11-14): the
// registered name and the date of incorporation (the course, Module 12), every other name and date the
// sources give laid out for the owner to pick. The screen draws each one's chart with a Save to Vault
// button: nothing is saved until the owner taps it. Free first: a name already in the vault is shown
// without spending. Every call goes through server/ai.js (the one paid door): the cap, the spend and the
// record. A source is only shown when it came back from the search itself (never a made-up link).
import { callModel, AiError, AiStopped, estimate, WEB_SEARCH_USD } from './ai.js';
import { listImages } from './queries.js';

const MAX_QUERY = 200;
const MAX_CALLS = 6; // a pause_turn resume is a call too, and so is the second dig
// Searches in the first pass (owner 2026-11-22: dig past Wikipedia when it has to). Each search hands back about 25,000
// tokens and Haiku costs five times as much for a prompt over 100,000, so each pass stays near that line; the second
// dig starts a fresh conversation for the same reason (Kurt Caz, 2026-12-22: 12 cents with the first pass carried along).
const MAX_SEARCHES = 5;

const DIG_SEARCHES = 4; // the second dig, only when the first answer lacks a full date or a person's birth name (owner 2026-12-21)
const DIG_BEFORE = 45; // seconds: past this no second dig starts, the phone's connection would be cut
const PAGES = 3, PAGE_TOKENS = 6000; // whole pages opened per call: free besides their tokens

const SYSTEM = `You find famous or public people, businesses, organizations, products, events and countries for a numerology app. The owner says a name, a nickname, a stage name, a company or brand, or only describes someone or something ("the rapper who got shot nine times"). The words may come from voice-to-text, so a name can be misheard ("fifty cent" = 50 Cent).
Search the web, then call give_answer exactly once.
Decide what is meant: a person (kind "person") or a business, company, brand, charity, club, band, team or other organization (kind "business"), or an event: something that happened on a day, like a bombing, a disaster, a battle, an attack, a launch, a signing, an election, a landing, a concert (kind "event"), or a country, nation or state (kind "country"), or a product: a thing somebody makes, sells or releases, like a drug, a phone, a car, a drink, a game, a film, an album, a book, an app (kind "product").
For a product (owner 2026-12-22: "the first thing you should do is probably related directly to Ozempic"): the product itself is ALWAYS the first result, never its maker in its place. known_as and birth_name = the product's name as sold, without the maker's name ("Ozempic", "Grand Theft Auto IV"); birth_date = the day it was released or first sold to the public; date_what says what the date is ("First sold in the U.S."). In other_dates the other days that count: approved (FDA, EU), announced, released elsewhere, each saying what it is; with no release day found, the first approval or the announcement is birth_date. Other names it is sold under go in other_names. Then its MAKER as a result of its own right after it: kind "business", match "fits", related "Its maker", with the registered name and date of incorporation like any business. One more thing the owner may well want (the drug inside it, the series a game belongs to) may follow, with related saying what it is.
related is empty for what the owner asked for, and a few words for a result that only comes along with it ("Its maker", "Its parent company"). A company with a parent company: the parent may come along the same way, only from what the searches already showed.
For a country (owner 2026-12-20: "find the official registered name of the country and the official date it was registered or started ... all the dates, every date that might be relevant"): known_as = the short name ("Japan"); birth_name = its OFFICIAL full name in English as the government or the UN writes it ("United States of America", "Federal Republic of Germany"; some, like Japan, are officially just the short name); other_names = the official name in its own language written in Latin letters ("Nihon-koku", "Bundesrepublik Deutschland"), earlier official names with their years ("Empire of Japan 1868-1947"), and the common short name. birth_date = the date most sources call the country's founding or independence; date_what says what it is. In other_dates EVERY other date that may be its birth: the legendary or traditional founding (National Foundation Day), independence declared, independence recognized, unification, the current constitution signed and the day it took effect, the current state or republic proclaimed, a treaty that made it, admission to the United Nations, each saying what it is. A year-only date (an ancient founding) goes in as YYYY. Look at the government's own site, the CIA World Factbook, the UN, encyclopedias. A country is a result like a person: it goes in people, never only in note.
For an event (owner 2026-12-08: "I should definitely be allowed to look up events"): known_as and birth_name = the event's name as the sources usually write it ("Atomic bombing of Hiroshima"), birth_date = the day it happened (the day it began when it lasted several days; the local date where it happened), date_what says what the date is ("Bomb dropped", "Began"). Other names it goes by in other_names, other dates sources give in other_dates. Several events asked about together ("Hiroshima and Nagasaki") = one result each, all with match "fits". An event is a result like a person: it goes in people, never only in note.
known_as is the bare name only ("Odell Beckham Jr."), never with a nickname, a job or a note in brackets after it: that goes in who.
For a person: the name they are known by, their FULL BIRTH NAME (every first, middle and last name given at birth, spelled as the sources spell it; not a later married or legal change name; keep a suffix like Jr. or III only if sources include it in the birth name), and their birth date.
A woman who has been married (owner 2026-12-19: "I'm always going to want to see her birth name and her updated name after she got married"): ALWAYS search how her name changed. Give her full birth name in birth_name, and in name_changes her FULL legal name after each marriage, each with the year and the husband. Find out and confirm HOW it changed, because it differs: many keep the maiden last name as a new middle name and take the husband's last name (Hillary Diane Rodham -> Hillary Rodham Clinton, Michelle LaVaughn Robinson -> Michelle LaVaughn Robinson Obama), some keep their middle name and swap the last name, some hyphenate, some keep their name. Look for an official bio, a government or court record, a marriage record, an encyclopedia's "née", an obituary. Never guess the middle part: if no source gives the full married name, give what the sources write and say in how that the full married name was not found. In name_story one short plain line: "Married Barack Obama in 1992. Kept Robinson as a middle name, took Obama as her last name." She kept her name: name_changes empty and name_story says so. Anyone else who legally changed their name: the same. Nobody's name changed: both empty.
For a business or organization: the name the public knows (the brand), its REGISTERED NAME exactly as the official business register writes it, legal ending included ("Apple Inc.", "Beiersdorf AG"), and its DATE OF INCORPORATION or registration as the register gives it (that is its birth date). Look for the official register first (a US Secretary of State registry, Companies House, OpenCorporates, a national company register, SEC filings), then the company's own site and encyclopedias. An organization that was never registered: its founding date.
Full transparency (owner 2026-11-14): the owner picks, so never hide a doubt. For a business always give BOTH dates when the sources have them: the founding date and the date of incorporation or registration, each saying what it is. Say where the registered name and date are recorded (register, state or country) in register, and what the main date is in date_what. A founding date known only to the year or month still goes in other_dates as YYYY or YYYY-MM.
Lay out every real alternative, because the owner picks the right one: in other_names, the brand name if it differs, earlier registered names (say the years), and the parent or another entity of the same name; in other_dates, the founding date when it differs from the incorporation date, a re-incorporation, a date under an earlier name, or a date another source gives, each saying what it is. For a person: other spellings of the birth name, a stage or pen name, and other birth dates the sources give. Never a fan nickname ("T-Swizzle", "Van the Man"): the owner picks a name for a chart from this list. Only names the person really had, used or was billed under, or a real different spelling: never a label writers add to tell two people apart ("Henry Ford I", because his grandson is Henry Ford II), even when an encyclopedia lists it under other names. Never a death date in other_dates. Nothing goes in them that no source says.
Dig for the FULL LEGAL BIRTH NAME and the EXACT BIRTH DATE (owner 2026-11-22: "be clever"). Start with encyclopedias and official bios. When the date or the full name is missing there, keep searching other ways:
- the person's own Instagram, Facebook, X/Twitter or TikTok: search their name or handle with "birthday", "bday", "b-day", "born on", "happy birthday"; posts of their own birthday, and friends', family's or fans' "happy birthday" posts, give the day; an age said in a dated post gives the year;
- their Instagram name: when any search result shows the person's own Instagram account, put its name in instagram ("stevewilldoit"). The app then opens that account and reads the birthday wishes on it and on the posts that tag them, which a web search cannot see (owner 2026-12-24). Look for it whenever the birth date is missing or has no year; never guess one (the app searches Instagram itself when you give none).
- death and grave records for anyone who has died: Find a Grave, obituaries, funeral home pages, death indexes;
- genealogy and public records: FamilySearch, Ancestry, court and arrest records, news of a trial (they often give the full name and age), marriage records, school or sports rosters, IMDb, official team or league pages, a music label's bio;
- profile sites: Famous Birthdays, IMDb, Wikitubia and other fan wikis, Playboard, The Famous People, local news profiles;
- open the page: a search result shows only a scrap of a page. When a page looks like it is about the right person (a Famous Birthdays or wiki page, a bio, a court or police report), open it with web_fetch and read the date there.
Do not stop after two or three searches while the birth date is missing or has no year: change the words each time (real name, handle, home town, job, "age", "arrested", "turned 30").
A birthday with NO YEAR is a real find (owner 2026-12-21: "if it doesn't have their year, then you still need to show the information"): put it in birth_date as MM-DD ("03-31"), say "Birthday, year not given" in date_what, and keep looking for the year. Never leave it only in note. A birth year alone, or two possible years worked out from an age, goes in other_dates as YYYY, saying how. A date from a weak site goes in other_dates too, saying the site is weak: the owner decides.
- for the full name: court records, obituaries of a parent (they list children), news reports, IMDb's "born as".
A day and month from a birthday post plus a year from an age is fine; say in the date's "what" exactly how it was put together. Put every date and name you found in the lists with WHERE it was found, so the owner can confirm it; the source URL must be a page the search returned.
Prefer reliable sources (official registers, encyclopedias, official biographies, major news). If sources disagree, give the most supported one as the main answer, the rest in other_names or other_dates, and say so in note.
Be discerning (owner 2026-11-22): many people share a name. Every detail the owner adds after the name ("shooter", "the rapper", "from Texas", "died in 2019") says WHO is meant. Check each result against every detail said and set match: "fits" = the name and every detail said fit, confirmed by a source; "maybe" = it could be them but the words do not settle it (no detail given and several notable people share the name, or a detail is not confirmed); "same_name" = shares the name but does NOT fit a detail said (the owner said shooter, this one is a football player). In match_why say in a few words which detail fits or does not. Never blend two people: a name and a date in one result come from the same person in the sources.
Give one result when the words clearly mean one. Give up to five when several share the name: the ones that fit first, then the maybes, then same-name others last (they are shown folded away, so still list them). If nothing fits, give an empty list and say why in note.
Never guess a name or date that no source gives; leave it empty instead.
Anyone in the news counts, including people known for a crime or a tragedy: the app only draws a chart from a name and a date.
Every person, business, event or country you name goes in people, never only in note. An empty list means nothing fits at all.
Write in plain American English, short.`;

const ANSWER_TOOL = {
  name: 'give_answer',
  description: 'The people, businesses, products, events or countries found, best match first (at most six, each with at most four sources). Call exactly once, after searching.',
  strict: true,
  input_schema: {
    type: 'object', additionalProperties: false, required: ['people', 'note'], // people first: with note first the model wrote "placeholder" in it (2026-12-21)
    properties: {
      people: { type: 'array', items: {
        type: 'object', additionalProperties: false,
        required: ['kind', 'related', 'match', 'match_why', 'known_as', 'birth_name', 'name_source', 'birth_date', 'date_what', 'date_source', 'register', 'other_names', 'other_dates', 'name_changes', 'name_story', 'who', 'instagram', 'sure', 'note', 'sources'],
        properties: {
          kind: { type: 'string', enum: ['person', 'business', 'product', 'event', 'country'], description: 'person; product for a thing made, sold or released; business for any business, company, brand or organization; event for something that happened on a day; country for a country, nation or state.' },
          related: { type: 'string', description: 'Empty for what the owner asked for. A few words for a result that only comes along with it, like "Its maker".' },
          match: { type: 'string', enum: ['fits', 'maybe', 'same_name'], description: 'fits = the name and every detail the owner said fit; maybe = could be, the words do not settle it; same_name = same name but a detail said does not fit.' },
          match_why: { type: 'string', description: 'A few words: which detail the owner said fits or does not, like "Is the Aurora theater shooter" or "A football player, not a shooter".' },
          known_as: { type: 'string', description: 'The name the public knows, like "50 Cent" or "Nivea".' },
          birth_name: { type: 'string', description: 'A person: full birth name, every given name, like "Curtis James Jackson III". A business: the registered name exactly as the register writes it, legal ending included, like "Apple Inc.". Empty if no source gives it.' },
          birth_date: { type: 'string', description: 'YYYY-MM-DD. A person: the birth date, or MM-DD when only the day and month are known ("03-31"). A business: the date of incorporation or registration. Empty only if no source gives a day.' },
          name_source: { type: 'string', description: 'The URL (from the search results) that gives birth_name. Empty if none.' },
          date_source: { type: 'string', description: 'The URL (from the search results) that gives birth_date. Empty if none.' },
          date_what: { type: 'string', description: 'A few words: what birth_date is and how it was found, like "Incorporated in California", "Born" or "Find a Grave memorial". Empty if no date.' },
          register: { type: 'string', description: 'A business: where the registered name and date are recorded, like "California Secretary of State" or "Companies House (UK)". Empty if not found or a person.' },
          other_names: { type: 'array', description: 'Other names the owner may mean (brand name, earlier registered names, other spellings). Empty if none.', items: {
            type: 'object', additionalProperties: false, required: ['name', 'what', 'source'],
            properties: { name: { type: 'string' }, source: { type: 'string', description: 'The URL (from the search results) that gives it. Empty if none.' }, what: { type: 'string', description: 'A few words: what this name is, like "Brand name" or "Registered name 1977-2007".' } } } },
          other_dates: { type: 'array', description: 'Other dates the owner may mean (founding date, earlier incorporation, a date another source gives). Empty if none.', items: {
            type: 'object', additionalProperties: false, required: ['date', 'what', 'source'],
            properties: { source: { type: 'string', description: 'The URL (from the search results) that gives it. Empty if none.' }, date: { type: 'string', description: 'YYYY-MM-DD, or YYYY-MM or YYYY when only that much is known, or MM-DD for a birthday with no year' }, what: { type: 'string', description: 'A few words: what this date is and how it was found, like "Founded as a partnership" or "Day from a 2019 Instagram birthday post, year from his age in it".' } } } },
          name_changes: { type: 'array', description: 'A person: each later full legal name, above all a married woman\'s name after each marriage, in order. Empty if the name never changed.', items: {
            type: 'object', additionalProperties: false, required: ['name', 'what', 'how', 'source'],
            properties: { name: { type: 'string', description: 'The full legal name after the change, like "Michelle LaVaughn Robinson Obama".' }, what: { type: 'string', description: 'A few words, like "Married name (1992, to Barack Obama)".' }, how: { type: 'string', description: 'How it changed, confirmed by a source, like "Kept Robinson as a middle name, took Obama as her last name".' }, source: { type: 'string', description: 'The URL (from the search results) that gives it. Empty if none.' } } } },
          name_story: { type: 'string', description: 'A person whose name changed or who married: one short plain line on what happened, like "Married Barack Obama in 1992. Kept Robinson as a middle name, took Obama as her last name." Empty otherwise.' },
          who: { type: 'string', description: 'A few words: what they are known for, like "American rapper from Queens" or "American maker of phones and computers".' },
          instagram: { type: 'string', description: 'A person: the name of their own Instagram account when a search result showed it, without the @, like "stevewilldoit". Empty if none was shown or it is not surely theirs.' },
          sure: { type: 'boolean', description: 'true when the sources agree on both the name and the date and there is no other name or date to choose from.' },
          note: { type: 'string', description: 'What disagrees or is uncertain for this result. Empty if nothing.' },
          sources: { type: 'array', items: { type: 'string' }, description: 'The URLs from the search results that give the name or the date.' },
        },
      } },
      note: { type: 'string', description: 'One short sentence for the owner: doubts, disagreements between sources, or why nobody was found. Empty if nothing to say.' },
    },
  },
};

const clean = (s, n = 200) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// An Instagram account's name from what was given: "@Name", "name" or its profile address. '' when it is not one.
export const handleOf = (s) => {
  const t = String(s ?? '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '').toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(t) && !/^(p|reel|reels|explore|stories|tv)$/.test(t) ? t : '';
};
const validDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return '';
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && y >= 1000 ? m[0] : '';
};
// A birthday with no year, "MM-DD" (owner 2026-12-21). 2000 is a leap year, so February 29 passes.
const dayOnly = (s) => (/^\d{2}-\d{2}$/.test(String(s || '')) && validDate(`2000-${s}`) ? String(s) : '');
// A note that says nothing ("placeholder", "x", "Hmm", "no-op", a scrap of the form itself: 15 of the first 100 searches).
const noteOf = (s) => { const n = clean(s, 300); return n.split(' ').length < 3 || /<\/?parameter|^[\[{"]/.test(n) ? '' : n; };
// The person the owner most likely means, and how much of their birth date an answer has: 2 full, 1 part, 0 none.
const KINDS = ['business', 'product', 'event', 'country']; // anything else is a person
const mainPerson = (a) => { const l = (Array.isArray(a && a.people) ? a.people : []).filter((p) => p && !clean(p.related)); return l.find((p) => p.match === 'fits') || l.find((p) => p.match !== 'same_name'); };
function dateScore(a) {
  const p = mainPerson(a);
  if (!p) return -1;
  const all = [p.birth_date, ...(Array.isArray(p.other_dates) ? p.other_dates : []).map((d) => d && d.date)].filter(Boolean);
  return all.some(validDate) ? 2 : all.length ? 1 : 0;
}
// What the main result still lacks, in words for the second dig; '' when nothing.
function missing(a) {
  const p = mainPerson(a);
  if (!p) return '';
  const person = !KINDS.includes(p.kind);
  return [dateScore(a) < 2 ? (person ? 'full birth date' : 'full date') : '', person && !clean(p.birth_name) ? 'full birth name' : ''].filter(Boolean).join(' and ');
}
const answerScore = (a) => { const p = mainPerson(a); return p ? dateScore(a) * 2 + (clean(p.birth_name) ? 1 : 0) : -1; };
// The course (Module 12, "Business creation"): the legal ending (LLC, Inc., Corp., ...) is not counted.
// Only clear legal endings come off; "Company" and "Co." stay (they can be part of the name), the box is editable.
const LEGAL_END = /[\s,]+(inc\.?|incorporated|l\.?l\.?c\.?|corp\.?|corporation|ltd\.?|limited|l\.?l\.?p\.?|l\.?p\.?|plc|p\.?b\.?c\.?|gmbh|ag|a\/s|aps|ab|asa|oy|s\.?a\.?s?\.?|s\.?p\.?a\.?|s\.?r\.?l\.?|n\.?v\.?|b\.?v\.?|pty\.?|k\.?k\.?)$/i;
export function chartName(name, kind) {
  let n = clean(name, 160);
  if (kind !== 'business') return n;
  for (let i = 0; i < 3; i++) { const m = n.replace(LEGAL_END, '').replace(/[\s,]+$/, ''); if (m === n || !m) break; n = m; }
  return n;
}
const letters = (s) => (String(s).match(/\p{L}/gu) || []).length;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

// Every URL the web search returned or the AI opened, with its page title: the only sources a card may show.
function searchResults(content, into) {
  for (const b of content || []) {
    if (b.type === 'web_fetch_tool_result' && b.content && b.content.url && !into.has(b.content.url)) into.set(b.content.url, clean(b.content.content && b.content.content.title, 120));
    if (b.type !== 'web_search_tool_result' || !Array.isArray(b.content)) continue;
    for (const r of b.content) if (r && r.type === 'web_search_result' && r.url && !into.has(r.url)) into.set(r.url, clean(r.title, 120));
  }
}
function searchErrors(content) {
  return (content || []).filter((b) => b.type === 'web_search_tool_result' && b.content && !Array.isArray(b.content)).map((b) => b.content.error_code || 'error');
}

// Charts already in the vault for this person: born the same day (any name), or the same name (word-start).
function inVault(db, person) {
  const ids = new Set();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(person.birth_date);
  if (m) for (const r of db.prepare('SELECT image_id FROM chart_inputs WHERE day = ? AND month = ? AND year = ? LIMIT 20').all(+m[3], +m[2], +m[1])) ids.add(r.image_id);
  for (const n of [person.known_as, person.birth_name]) if (n && n.length >= 3) for (const r of listImages(db, { name: n, limit: 10 }).items) ids.add(r.id);
  return ids.size ? listImages(db, { ids: [...ids].slice(0, 20), limit: 20 }).items : [];
}

// The vault first, for free: charts whose name starts with the words said.
export function vaultMatches(db, query) {
  const q = clean(query, MAX_QUERY);
  if (q.length < 3) return [];
  return listImages(db, { name: q, limit: 12 }).items;
}

export async function lookupPerson(db, query) {
  const q = clean(query, MAX_QUERY);
  if (!q) throw new AiError('Type a name first.');
  let messages = [{ role: 'user', content: q }];
  const found = new Map();
  let usd = 0, seconds = 0, calls = 0, searches = 0, pages = 0, answer = null, nudged = false, first = null;
  const errors = [];
  const est = estimate('lookup', { inputChars: 60000, outputTokens: 1500 }) + MAX_SEARCHES * WEB_SEARCH_USD;
  while (calls < MAX_CALLS && !answer) {
    calls++;
    let r;
    try {
      r = await callModel('lookup', {
        // the second dig thinks harder: more ways of searching (it only runs when something is missing)
        max_tokens: 8000, output_config: { effort: first ? 'high' : 'medium' }, system: `${SYSTEM}\nToday is ${new Date().toISOString().slice(0, 10)}.`,
        tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: first ? DIG_SEARCHES : MAX_SEARCHES }, { type: 'web_fetch_20250910', name: 'web_fetch', max_uses: PAGES, max_content_tokens: PAGE_TOKENS }, ANSWER_TOOL],
        messages,
      }, { estimateUsd: calls === 1 || first ? est : 0, stopUsd: est, what: `lookup "${q.slice(0, 40)}" call ${calls}` });
    } catch (err) {
      if (err instanceof AiStopped) { err.usd += usd; throw err; } // Stop means stop, a half answer included
      if (first) break; // the second dig failed (or the cap said no): the first answer still stands
      throw err;
    }
    usd += r.usd; seconds += r.seconds;
    const msg = r.message;
    searches += (msg.usage && msg.usage.server_tool_use && msg.usage.server_tool_use.web_search_requests) || 0;
    pages += (msg.usage && msg.usage.server_tool_use && msg.usage.server_tool_use.web_fetch_requests) || 0;
    searchResults(msg.content, found);
    errors.push(...searchErrors(msg.content));
    if (msg.stop_reason === 'refusal') { if (first) break; throw new AiError('The AI declined this search.'); }
    const use = (msg.content || []).find((b) => b.type === 'tool_use' && b.name === 'give_answer');
    if (use) {
      answer = use.input || {};
      // The person named in the note but the list left empty (2026-11-09, "James Holmes shooter"): ask once more.
      const empty = !Array.isArray(answer.people) || !answer.people.length;
      if (empty && !first && (!noteOf(answer.note) || /\b(1[0-9]|20)\d\d\b/.test(String(answer.note))) && !nudged && calls < MAX_CALLS) {
        nudged = true; answer = null;
        messages.push({ role: 'assistant', content: msg.content });
        messages.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: use.id, content: 'people is empty, but nothing says that nobody fits. Call give_answer again with everyone (or every business, event or country) you found in people. If truly nothing fits, say why in note.', is_error: true }] });
        continue;
      }
      // No full date, or a person without a birth name: dig once more before giving up (owner 2026-12-21: "it's like
      // literally the first link"). The better of the two answers is kept, so the second dig can only add.
      const who = mainPerson(answer), lacks = missing(answer);
      if (!first && lacks && seconds < DIG_BEFORE && calls < MAX_CALLS) {
        first = answer; answer = null; nudged = false;
        // A fresh conversation: what was found, not the pages it was found on (they would be paid for twice).
        messages = [{ role: 'user', content: `${q}\n\nA first search already found this:\n${JSON.stringify(first)}\n\nNot finished: ${clean(who.known_as || who.birth_name, 120)} has no ${lacks} yet. Search again in ways not tried above, and open the pages that look right with web_fetch. Then call give_answer once with everything, what is above included. A day and month without a year goes in birth_date as MM-DD.` }];
        continue;
      }
      break;
    }
    messages.push({ role: 'assistant', content: msg.content });
    if (msg.stop_reason === 'pause_turn') continue; // the server resumes its own search turn
    // It answered in words instead of the tool: ask once for the tool, then give up.
    if (nudged) break;
    nudged = true;
    messages.push({ role: 'user', content: 'Now call give_answer with what you found.' });
  }
  if (first && (!answer || answerScore(answer) < answerScore(first))) answer = first;
  if (!answer) throw new AiError(errors.length ? `The web search failed (${[...new Set(errors)].join(', ')}). Try again in a minute.` : 'No answer came back. Try saying it another way.');
  const RANK = { fits: 0, maybe: 1, same_name: 3 }, rank = (p) => (p.related && p.match !== 'same_name' ? 2 : RANK[p.match]); // the maker comes after what was asked
  const people = (Array.isArray(answer.people) ? answer.people : []).slice(0, 6).map((p) => {
    const kind = KINDS.includes(p.kind) ? p.kind : 'person';
    const person = {
      kind, related: clean(p.related, 60), match: RANK[p.match] !== undefined ? p.match : 'fits', match_why: clean(p.match_why, 160), known_as: (kind === 'person' && clean(p.known_as, 120).replace(/\s*\([^()]*\)$/, '')) || clean(p.known_as, 120), birth_name: clean(p.birth_name, 160), birth_date: validDate(p.birth_date),
      who: clean(p.who, 160), name_story: kind === 'person' ? clean(p.name_story, 240) : '', sure: !!p.sure, note: noteOf(p.note), register: kind === 'business' ? clean(p.register, 120) : '',
      sources: (Array.isArray(p.sources) ? p.sources : []).filter((u) => found.has(u)).slice(0, 4).map((url) => ({ url, site: hostOf(url), title: found.get(url) })),
    };
    if (kind === 'person' && handleOf(p.instagram)) person.ig = handleOf(p.instagram);
    // Every name and date to choose from, the main answer first (owner 2026-11-14: "lay everything out and I
    // will click what's correct"). `chart` is what the chart is drawn from: a business without its legal ending.
    // A business name with a legal ending is offered both ways (owner 2026-11-14: "tell me, and let me see it
    // with and without it"): without first (the course leaves it out), then with. `ending` names what comes off.
    const names = [], dates = [];
    const siteOf = (u) => (u && found.has(u) ? { url: u, site: hostOf(u) } : null); // where it was found: only a page the search returned
    const same = (x, y) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') === y.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); // "Apple, Inc" = "Apple Inc."
    const pushName = (o) => { if (!o.from) delete o.from; if (o.chart && !names.some((x) => same(x.chart, o.chart))) names.push({ ...o, long: kind === 'business' && letters(o.chart) > 34 }); };
    const addName = (name, what, src) => {
      const n = clean(name, 160), c = chartName(n, kind), w = clean(what, 80), from = siteOf(src);
      if (c === n) return pushName({ name: n, chart: n, what: w, ending: '', from });
      const ending = n.slice(c.length).replace(/^[\s,]+/, '');
      pushName({ name: n, chart: c, what: w, ending, with: false, from });
      pushName({ name: n, chart: n, what: w, ending, with: true, from });
    };
    // A date known only to the year or month is shown too (it cannot be drawn): `partial`.
    const addDate = (date, what, src) => {
      const raw = clean(date, 10), d = validDate(raw), part = !d && /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(raw) ? raw : !d ? dayOnly(raw) : '';
      const key = d || part;
      if (key && !dates.some((x) => x.date === key)) dates.push({ date: key, what: clean(what, 120), ...(part ? { partial: true } : {}), ...(dayOnly(part) ? { no_year: true } : {}), ...(siteOf(src) ? { from: siteOf(src) } : {}) });
    };
    addName(person.birth_name, kind === 'business' ? 'Registered name' : kind === 'product' ? 'Product name' : kind === 'event' ? 'Event name' : kind === 'country' ? 'Official name' : 'Birth name', p.name_source);
    // Married and other later legal names (owner 2026-12-19), right after the birth name, each saying how it changed.
    person.name_changes = [];
    if (kind === 'person') for (const o of Array.isArray(p.name_changes) ? p.name_changes.slice(0, 4) : []) {
      const n = clean(o && o.name, 160);
      if (!n) continue;
      const c = { name: n, what: clean(o.what, 80) || 'Later name', how: clean(o.how, 160) };
      if (siteOf(o.source)) c.from = siteOf(o.source);
      person.name_changes.push(c);
      addName(n, c.how ? `${c.what}: ${c.how}` : c.what, o.source);
    }
    if (person.name_changes.length && person.known_as) addName(person.known_as, 'The name she goes by', ''); // its own chart too, like a known name
    for (const o of Array.isArray(p.other_names) ? p.other_names.slice(0, kind === 'country' ? 8 : 5) : []) addName(o && o.name, o && o.what, o && o.source);
    addDate(p.birth_date, clean(p.date_what, 120) || (kind === 'business' ? 'Registered (incorporated)' : kind === 'product' ? 'Released' : kind === 'event' ? 'Happened' : kind === 'country' ? 'Founded' : 'Birth date'), p.date_source);
    for (const o of Array.isArray(p.other_dates) ? p.other_dates.slice(0, kind === 'country' ? 12 : 5) : []) addDate(o && o.date, o && o.what, o && o.source);
    person.names = names; person.dates = dates;
    // The date left out of birth_date but given in the list ("Odell Beckham": the card said "date not found" above the date).
    const given = !!person.birth_date;
    if (!given) person.birth_date = (dates.find((d) => !d.partial) || {}).date || '';
    const drawable = dates.filter((d) => !d.partial).length, realNames = names.filter((n) => !n.with).length;
    if (!given || person.match !== 'fits' || !person.sources.length || realNames > 1 || drawable > 1 || dates.length > drawable) person.sure = false; // more than one to choose from = check it
    person.vault = inVault(db, person).map((i) => ({ id: i.id, title: i.title || i.filename, has_file: !!i.has_file }));
    return person;
  }).filter((p) => p.known_as || p.birth_name)
    .map((p, i) => [p, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([p]) => p); // fits first, same-name others last
  people.forEach(realChoices);
  return { v: ANSWER_V, query: q, people, note: noteOf(answer.note), usd: Math.round(usd * 10000) / 10000, seconds, calls, searches, pages };
}

// Past searches (owner 2026-11-16): every web answer is kept, so it can be opened again without paying.
// `names` is what the list shows: who came back. The vault matches are worked out again when one is opened,
// so a chart saved since then shows up.
export function storeLookup(db, r, build) {
  const names = r.people.map((p) => p.known_as || p.birth_name).filter(Boolean).join(', ');
  return db.prepare('INSERT INTO lookups (query, result, names, usd, build) VALUES (?, ?, ?, ?, ?)').run(r.query, JSON.stringify(r), names, r.usd || 0, build || null).lastInsertRowid;
}
export function pastLookups(db, limit = 1000) { // 100 hid the oldest once there were 105 (2026-12-22)
  return db.prepare('SELECT id, query, names, usd, created_at FROM lookups ORDER BY id DESC LIMIT ?').all(limit);
}
// The same words searched before (owner 2026-12-22: 5 of the first 100 searches were paid twice): the newest kept answer,
// free. Only answers made since the audit (`v`), and only when somebody was found; "Search Again" always pays for a new one.
const ANSWER_V = 2;
export function savedLookup(db, query) {
  const row = db.prepare('SELECT id, result FROM lookups WHERE lower(query) = lower(?) ORDER BY id DESC LIMIT 1').get(clean(query, MAX_QUERY));
  if (!row) return null;
  const r = JSON.parse(row.result);
  return r.v >= ANSWER_V && (r.people || []).length ? pastLookup(db, row.id) : null;
}
// Not a choice for a chart (owner 2026-12-23): "Henry Ford I", a label Wikipedia lists only to tell him from his grandson
// Henry Ford II, beside "Henry Ford" itself; and the day a person died. A ruler ("Elizabeth I") has no such twin and stays.
export function realChoices(p) {
  if (p.kind && p.kind !== 'person') return p;
  const has = new Set((p.names || []).map((n) => String(n.chart).toLowerCase()));
  const label = (n) => { const m = /^(.+\S)\s+I$/.exec(n.chart); return !!m && has.has(m[1].toLowerCase()); };
  if (p.names) p.names = p.names.filter((n, i) => i === 0 || !label(n));
  if (p.dates) p.dates = p.dates.filter((d) => d.date === p.birth_date || !/^(died|death|date of death|day (he|she|they) died)\b/i.test(d.what || ''));
  return p;
}
export function pastLookup(db, id) {
  const row = db.prepare('SELECT * FROM lookups WHERE id = ?').get(id);
  if (!row) return null;
  const r = JSON.parse(row.result);
  r.note = noteOf(r.note); // an older search kept "placeholder" as its note
  for (const p of r.people || []) realChoices(p).vault = inVault(db, p).map((i) => ({ id: i.id, title: i.title || i.filename, has_file: !!i.has_file }));
  return { ...r, id: row.id, past: { at: row.created_at, build: row.build } };
}
// Rewrites a kept search's answer (its pictures added); what was searched, who came back and the cost stay.
export function keepLookupResult(db, id, r) {
  const { id: _id, past: _past, ...rest } = r;
  const people = (rest.people || []).map(({ vault: _v, ...p }) => p);
  db.prepare('UPDATE lookups SET result = ? WHERE id = ?').run(JSON.stringify({ ...rest, people }), id);
}
// Ask a Question (owner 2026-12-13, "a question about the date ... type it in the text box and then it goes and searches
// the web"): under a kept search's results, a question about what came back. The AI is handed everything that search
// found (names, dates, where each was found, the earlier questions and answers) and searches the web only when that
// does not settle it. Each answer is kept with the search (`asks` in its result), so opening it again shows them free.
// A source is shown only if a search in this answer returned it, or the kept search already listed it.
const MAX_QUESTION = 300, ASK_SEARCHES = 4, ASK_KEEP = 20;
const ASK_SYSTEM = `You answer the owner's question about a web search they just ran in a numerology app. The app looked up a person, business, event or country to find the birth name (or registered or official name) and the birth date (or the day it was founded or happened); what it found is given below. The owner is not a programmer and may use voice-to-text, so a word can be misheard.
Answer the question directly, first, in plain American English: two to five short sentences, no headings, no lists unless they ask for one.
Use what the search found first. Search the web when the question needs something it does not settle (a date the sources disagree on, a detail about the person, whether a name is right). Check carefully: when the owner doubts a name or a date, look for the most reliable sources (official records, encyclopedias, the person's own pages, major news) and say which agree.
Never make up a name, a date or a source. If you cannot find it, say so plainly.
Do not interpret numbers or give numerology meanings: only facts.`;
function lookupContext(r) {
  const lines = [`What the owner searched: "${r.query}"`];
  if (r.note) lines.push(`Note: ${r.note}`);
  (r.people || []).forEach((p, i) => {
    lines.push(`Result ${i + 1}${p.match === 'same_name' ? ' (same name, probably someone else)' : p.match === 'maybe' ? ' (maybe)' : ''}: ${p.known_as || '?'} (${p.related ? `${p.related}, ` : ''}${p.kind || 'person'}${p.who ? `, ${p.who}` : ''})`);
    lines.push(`  ${p.kind === 'business' ? 'Registered name' : p.kind === 'product' ? 'Product name' : p.kind === 'event' ? 'Event name' : p.kind === 'country' ? 'Official name' : 'Birth name'}: ${p.birth_name || 'not found'} · Date: ${p.birth_date || 'not found'}${p.register ? ` · Recorded in ${p.register}` : ''}`);
    if (p.name_story) lines.push(`  Names: ${p.name_story}`);
    for (const n of p.names || []) if (!n.with) lines.push(`  Name option: ${n.chart} (${n.what}${n.from ? `, found on ${n.from.site}` : ''})`);
    for (const d of p.dates || []) lines.push(`  Date option: ${d.date}${d.no_year ? ' (month-day, no year)' : ''} (${d.what}${d.from ? `, found on ${d.from.site}` : ''})`);
    if (p.note) lines.push(`  Doubt: ${p.note}`);
    if (p.sources && p.sources.length) lines.push(`  Sources: ${p.sources.map((s) => s.url).join(' , ')}`);
  });
  return lines.join('\n');
}
export async function askLookup(db, id, question) {
  const row = db.prepare('SELECT result FROM lookups WHERE id = ?').get(id);
  if (!row) throw new AiError('That past search is gone.');
  const q = clean(question, MAX_QUESTION);
  if (!q) throw new AiError('Type a question first.');
  const r = JSON.parse(row.result);
  const asks = Array.isArray(r.asks) ? r.asks : [];
  // The kept search's own sources may be shown too: the search returned them.
  const found = new Map();
  for (const p of r.people || []) for (const s of p.sources || []) found.set(s.url, s.title || '');
  const messages = [];
  asks.slice(-6).forEach((a, i) => { messages.push({ role: 'user', content: i ? a.q : `${lookupContext(r)}\n\nQuestion: ${a.q}` }); messages.push({ role: 'assistant', content: a.a }); });
  messages.push({ role: 'user', content: messages.length ? q : `${lookupContext(r)}\n\nQuestion: ${q}` });
  let usd = 0, seconds = 0, calls = 0, searches = 0, text = '';
  const cited = new Set();
  const est = estimate('lookup', { inputChars: 30000, outputTokens: 600 }) + ASK_SEARCHES * WEB_SEARCH_USD;
  while (calls < MAX_CALLS) {
    calls++;
    const res = await callModel('lookup', {
      max_tokens: 2000, output_config: { effort: 'medium' }, system: ASK_SYSTEM,
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: ASK_SEARCHES }, { type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 3, max_content_tokens: PAGE_TOKENS }], messages,
    }, { estimateUsd: calls === 1 ? est : 0, stopUsd: est, what: `lookup question "${q.slice(0, 40)}" call ${calls}` });
    usd += res.usd; seconds += res.seconds;
    const msg = res.message;
    searches += msg.usage?.server_tool_use?.web_search_requests || 0;
    searchResults(msg.content, found);
    if (msg.stop_reason === 'refusal') throw new AiError('The AI declined this question.');
    for (const b of msg.content || []) if (b.type === 'text') {
      text += b.text;
      for (const c of b.citations || []) if (c.url) cited.add(c.url);
    }
    if (msg.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: msg.content }); // the server resumes its own search turn
    text = '';
  }
  const a = String(text).replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000);
  if (!a) throw new AiError('No answer came back. Try asking it another way.');
  const sources = [...cited].filter((u) => found.has(u)).slice(0, 4).map((url) => ({ url, site: hostOf(url), title: found.get(url) }));
  const entry = { q, a, sources, usd: Math.round(usd * 10000) / 10000, searches, seconds, at: new Date().toISOString() };
  r.asks = [...asks, entry].slice(-ASK_KEEP);
  db.prepare('UPDATE lookups SET result = ?, usd = COALESCE(usd, 0) + ? WHERE id = ?').run(JSON.stringify(r), entry.usd, id);
  rememberLookup({ query: r.query, question: q, answer: a, searches, usd: entry.usd });
  return entry;
}
export function deleteLookup(db, id) { return db.prepare('DELETE FROM lookups WHERE id = ?').run(id).changes > 0; }

// The last lookups this process ran, for the snapshot: what was said, who came back, the cost.
const RECENT = [];
export function rememberLookup(entry) { RECENT.push({ at: new Date().toISOString(), ...entry }); if (RECENT.length > 20) RECENT.shift(); }
export function lookupReport(db) {
  const bad = (e) => (e.stopped ? 'STOPPED by the owner' : `FAILED ${e.error}`);
  const kept = db ? db.prepare('SELECT count(*) n, max(created_at) last FROM lookups').get() : null;
  const lines = [`LOOK UP SOMEONE: last ${RECENT.length} this process${kept ? ` · ${kept.n} past searches kept (Past Searches on the Look Up screen)${kept.last ? `, newest ${kept.last}` : ''}` : ''}`];
  for (const e of RECENT.slice().reverse()) if (e.question) lines.push(`  ${e.at} "${e.query}" QUESTION "${e.question}" → ${e.error || e.stopped ? bad(e) : `${e.answer.slice(0, 160)} · ${e.searches} searches · $${e.usd}`}`); else lines.push(`  ${e.at} "${e.query}" → ${e.error || e.stopped ? bad(e) : `${e.people.map((p) => `${KINDS.includes(p.kind) ? `[${p.kind}] ` : ''}${p.related ? `(${p.related}) ` : ''}${p.known_as || '?'} = ${p.birth_name || '(no birth name)'} ${p.birth_date || '(no date)'}${p.sure ? '' : ' UNSURE'}${p.match && p.match !== 'fits' ? ` · ${p.match === 'same_name' ? 'OTHER PERSON, same name' : 'maybe'}${p.match_why ? ` (${p.match_why})` : ''}` : ''}${p.register ? ` · register: ${p.register}` : ''}${p.name_story ? ` · NAMES: ${p.name_story}` : ''}${(p.names || []).length > 1 ? ` · names: ${p.names.map((n) => `${n.chart} (${n.what}${n.ending ? `, ${n.with ? 'with' : 'without'} ${n.ending}` : ''})`).join(', ')}` : ''}${p.ig ? ` · instagram @${p.ig}` : ''}${(p.dates || []).length > 1 ? ` · dates: ${p.dates.map((d) => `${d.date} (${d.what}${d.no_year ? ', no year' : d.partial ? ', not a full date' : ''})`).join(', ')}` : ''}`).join('; ') || 'nobody'}${e.note ? ` · note: ${e.note}` : ''} · ${e.searches} searches${e.pages ? `, ${e.pages} pages opened` : ''} · $${e.usd}`}`);
  if (!RECENT.length) lines.push('  none');
  return lines;
}
export const LOOKUP_TOOLS = [ANSWER_TOOL];
