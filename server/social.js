// Birthday posts on social media (owner 2026-12-24: "go to their Instagram or their Facebook or any social media ... and
// just type in birthday or B day ... until you find someone wishing them a happy birthday"; "I'm never gonna want to go
// hunt down a person's Instagram handle. It's up to you to find that"). A web search cannot see inside these sites, so a
// paid reader (server/ai.js `callReader`, Apify) does what the owner does by hand:
//   1. finds the person's Instagram account (Instagram's own user search; one small AI call picks theirs, or none),
//   2. reads that account's newest posts with their comments, and the newest posts that TAG it,
//   3. searches X for the name beside "birthday",
//   4. only when no full date came of that, searches Facebook's public posts the same way.
// The app keeps only lines that mention a birthday; one small AI call says which are about THIS person's birthday and
// what day that makes. The day a post went up is the evidence; the date is offered with its post, never chosen for the owner.
import { callReader, callModel, estimate, AiError } from './ai.js';
import { handleOf } from './lookup.js';

// Dollars, Apify's prices on the free plan, read off each actor's page 2026-12-24.
const IG = 0.0027, IG_POSTS = 30, IG_TAGGED = 20, IG_FIND = 5;
const X_ROW = 0.0003, X_START = 0.006, X_ROWS = 100; // the X reader takes no fewer than 100
const FB_ROW = 0.006, FB_START = 0.001, FB_ROWS = 6;
const IG_BASIC = 0.0017, BACK_POSTS = 200, DAY = 864e5; // a year back: the newest 200 posts, dates and captions only
const DEEP_POSTS = 2, DEEP_ROWS = 40; // the birthday posts whose every comment is read
const KEEP = 50;
const WORDS = /b-?day|birth ?day|born ?day|\bhbd\b|cumple|another year|around the sun|\bturn(s|ed|ing)? \d{1,2}\b|\bchapter \d{1,2}\b|🎂|🥳/i;
// Under a birthday post these say it too: "HB", "Pepino's 41st", "thought you were in your 20s".
const UNDER = new RegExp(`${WORDS.source}|\\bhb\\b|\\b[1-9]\\d ?(st|nd|rd|th)\\b|\\b[1-9]0'?s\\b|\\byears? old\\b|\\bbig [1-9]\\d\\b`, 'i');
const clean = (s, n = 240) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const msOf = (t) => new Date((typeof t === 'number' ? t * 1000 : t) || NaN).getTime();
const dayOf = (t) => { const ms = msOf(t); return Number.isNaN(ms) ? '' : new Date(ms).toISOString().slice(0, 10); };
// "2026-12-18 02:05 UTC (Dec 17, 6 PM US Pacific)": an evening in America is stamped the next day (Pepino, 2026-12-24).
const PACIFIC = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric' });
const whenOf = (ms) => `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC (${PACIFIC.format(ms).replace(/\s/g, ' ')} US Pacific)`;
const cents = (n) => Math.ceil(n * 100) / 100;
const web = (u, host) => (typeof u === 'string' && new RegExp(`^https://([a-z0-9-]+\\.)?${host}/`).test(u) ? u : '');

// Instagram: captions and the comments under them that mention a birthday, each with the day it was written.
export function birthdayLines(posts, where, handle) {
  const out = [];
  for (const p of posts || []) {
    const day = dayOf(p.timestamp), url = web(p.url, 'instagram\\.com');
    if (!day || !url) continue;
    const by = clean(p.ownerUsername, 40) || '?';
    if (WORDS.test(p.caption || '')) out.push({ site: 'Instagram', day, ms: msOf(p.timestamp), by: `@${by}`, url, kind: where === 'own' ? `caption of @${handle}'s own post` : `caption of a post that tags @${handle}`, text: clean(p.caption) });
    for (const c of Array.isArray(p.latestComments) ? p.latestComments : []) {
      if (!c || !WORDS.test(c.text || '')) continue;
      out.push({ site: 'Instagram', day: dayOf(c.timestamp) || day, ms: msOf(c.timestamp) || msOf(p.timestamp), by: `@${clean(c.ownerUsername, 40) || '?'}`, url, kind: `comment under ${where === 'own' ? `@${handle}'s own post` : `a post by @${by} that tags @${handle}`} of ${day}${p.caption ? ` ("${clean(p.caption, 80)}")` : ''}`, text: clean(c.text) });
    }
  }
  return out;
}
// A post comes with its newest dozen comments only; the first wishes and the age are in the rest (Pepino, 2026-12-24:
// 31 comments, the first wish and "Pepinos 41st!" among the hidden ones). The posts most about a birthday are opened in full.
export function birthdayPosts(posts) {
  const seen = new Map();
  for (const p of posts || []) {
    const url = web(p.url, 'instagram\\.com'), shown = Array.isArray(p.latestComments) ? p.latestComments : [];
    const n = (WORDS.test(p.caption || '') ? 2 : 0) + shown.filter((c) => c && WORDS.test(c.text || '')).length;
    if (url && n && Number(p.commentsCount) > 0) seen.set(url, { url, n: Math.max(n, (seen.get(url) || { n: 0 }).n), post: p });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n).slice(0, DEEP_POSTS);
}
const deepLines = (rows, tops) => (rows || []).flatMap((c) => {
  const top = tops.find((t) => t.url.replace(/\/$/, '') === String(c.postUrl || '').replace(/\/$/, ''));
  if (!top || !UNDER.test(c.text || '') || Number.isNaN(msOf(c.timestamp))) return [];
  const by = clean(top.post.ownerUsername, 40) || '?';
  return [{ site: 'Instagram', day: dayOf(c.timestamp), ms: msOf(c.timestamp), by: `@${clean(c.ownerUsername, 40) || '?'}`, url: top.url, kind: `comment under ${top.n ? 'the birthday' : 'a'} post by @${by} of ${dayOf(top.post.timestamp)}${top.post.caption ? ` ("${clean(top.post.caption, 80)}")` : ''}`, text: clean(c.text) }];
});
const xLines = (rows) => (rows || []).map((t) => ({ site: 'X', day: dayOf(t.created_at), ms: msOf(t.created_at), by: `@${clean(t.handle || (t.user && (t.user.handle || t.user.screen_name)), 40) || '?'}`, url: web(t.tweet_url, '(x|twitter)\\.com'), kind: 'post found by searching X for the name', text: clean(t.text) }))
  .filter((l) => l.day && l.url && WORDS.test(l.text));
const fbLines = (rows) => (rows || []).map((t) => ({ site: 'Facebook', day: dayOf(t.time || t.timestamp), ms: msOf(t.time || t.timestamp), by: clean((t.user && t.user.name) || (t.pageName && t.pageName.name) || t.pageName, 60) || '?', url: web(t.url, 'facebook\\.com'), kind: 'public post found by searching Facebook for the name', text: clean(t.text) }))
  .filter((l) => l.day && l.url && WORDS.test(l.text));

const PICK_SYSTEM = `You pick ONE person's own Instagram account from the accounts that came up, for a numerology app that will read that account for birthday wishes. You are told who the person is. Weigh all of it: the name or stage name, the bio, the followers, and the newest posts (who posts with them, who they mention, where). An account marked "a name found for them" is one an earlier search tied to this person: pick it when it is a real personal account and nothing on it says it is somebody else, even if its bio does not name their friends. For any other account a shared name alone is not enough. Never a fan page, a clips page, a parody or a business. When none fits, give an empty username. In friends, list the accounts shown that belong to people they are known for being with, never their own. Plain American English, short.`;
const PICK_TOOL = { name: 'account', description: 'The person\'s own Instagram account, or none. Call exactly once.', strict: true,
  input_schema: { type: 'object', additionalProperties: false, required: ['username', 'friends', 'why'], properties: {
    username: { type: 'string', description: 'The username exactly as listed, or empty when none is theirs.' },
    friends: { type: 'array', items: { type: 'string' }, description: 'Usernames from the list that belong to their friends or the people they appear with. Empty if none.' },
    why: { type: 'string', description: 'A few words: what fits, or why none does.' } } } };
// Their Instagram account, found the way the owner would (2026-12-24, Pepino: Instagram's own search for "Pepino" showed
// only shops, and the first try gave up). Three ways at once, then one AI call picks from every account that came up:
//   - a web search for the name, what they are known for and "instagram" (the accounts its results link or name),
//   - every one-word name the Look Up already found ("PepinoWillDoIt"), opened as an account,
//   - Instagram's own user search for the name.
const CIRCLE = 2; // how many of their friends' accounts are searched beside their name
const SEEK_SYSTEM = `Find ONE person's own Instagram account for a numerology app. Search the web: their name with what they are known for or who they are with, and the word instagram; try a second way if the first shows nothing. Then call accounts with every Instagram username a result showed that could be theirs, likeliest first (at most five). Only usernames a search result showed: never make one up. None shown: an empty list.`;
const SEEK_TOOL = { name: 'accounts', description: 'Instagram usernames the search results showed. Call exactly once, after searching.', strict: true,
  input_schema: { type: 'object', additionalProperties: false, required: ['usernames'], properties: { usernames: { type: 'array', items: { type: 'string' } } } } };
async function webHandles(about) {
  const res = await callModel('lookup', { max_tokens: 4000, output_config: { effort: 'low' }, system: SEEK_SYSTEM, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2 }, SEEK_TOOL], messages: [{ role: 'user', content: about }] },
    { estimateUsd: estimate('lookup', { inputChars: 40000, outputTokens: 400 }) + 0.02, what: 'lookup social find (web)' });
  const out = [];
  for (const b of res.message.content || []) {
    if (b.type === 'tool_use' && b.name === 'accounts') for (const u of (b.input && b.input.usernames) || []) out.push(handleOf(u));
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) { const m = /^https?:\/\/(www\.)?instagram\.com\/([A-Za-z0-9._]+)\/?(\?|$)/.exec((r && r.url) || ''); if (m) out.push(handleOf(m[2])); }
  }
  return { handles: out.filter(Boolean), usd: res.usd };
}
async function findHandle(p, names, query) {
  const about = `The person: ${names[0]}${p.who ? ` (${p.who})` : ''}.${names.length > 1 ? ` Other names: ${names.slice(1, 6).join(', ')}.` : ''}${p.match_why ? ` ${p.match_why}.` : ''}${query ? ` The owner searched: "${clean(query, 200)}".` : ''}`;
  let usd = 0;
  const named = new Set(names.slice(1).filter((n) => !/\s/.test(n)).map(handleOf).filter(Boolean));
  const newest = (a) => { const l = (a.latestPosts || []).slice(0, 12).map((p) => [p.ownerUsername && handleOf(p.ownerUsername) !== handleOf(a.username) ? `by @${clean(p.ownerUsername, 30)}` : '', clean(p.caption, 70)].filter(Boolean).join(': ')).filter(Boolean).slice(0, 5); return l.length ? ` · newest posts: ${l.map((x) => `"${x}"`).join(', ')}` : ''; };
  const guesses = names.filter((n) => !/\s/.test(n)).map(handleOf).filter(Boolean);
  const [seek, search] = await Promise.allSettled([
    webHandles(about),
    callReader('apify/instagram-scraper', { search: names[0], searchType: 'user', resultsType: 'details', searchLimit: IG_FIND }, { what: `instagram find "${clean(names[0], 40)}"`, maxUsd: cents(IG_FIND * IG), perItem: IG, timeout: 120 }),
  ]);
  if (seek.status === 'fulfilled') { usd += seek.value.usd; guesses.push(...seek.value.handles); }
  const seen = new Map();
  const add = (items) => { for (const a of items || []) { const u = handleOf(a.username); if (u && !seen.has(u)) seen.set(u, a); } };
  if (search.status === 'fulfilled') { usd += search.value.usd; add(search.value.items); }
  const open = [...new Set(guesses)].filter((u) => !seen.has(u)).slice(0, 6);
  let failed = search.status === 'rejected' ? search.reason : null;
  if (open.length) {
    try { const r = await callReader('apify/instagram-scraper', { directUrls: open.map((u) => `https://www.instagram.com/${u}/`), resultsType: 'details', resultsLimit: 1 }, { what: `instagram find ${open.length} accounts`, maxUsd: cents(open.length * IG), perItem: IG, timeout: 120 }); usd += r.usd; add(r.items); }
    catch (err) { if (!(err instanceof AiError)) throw err; failed = failed || err; }
  }
  if (!seen.size) { if (failed) throw failed; return { handle: '', usd, why: 'No Instagram account came up for the name.' }; }
  const list = [...seen].map(([u, a], i) => `${i + 1}. ${u} · name "${clean(a.fullName, 60)}" · ${a.followersCount ?? '?'} followers${a.verified ? ' · verified' : ''}${a.private ? ' · private' : ''} · bio: "${clean(a.biography, 160)}"${named.has(u) ? ' · a name found for them' : ''}${newest(a)}`).join('\n');
  const user = `${about}\n\nInstagram accounts that came up:\n${list}\n\nNow call account.`;
  const res = await callModel('lookup', { max_tokens: 3000, output_config: { effort: 'low' }, system: PICK_SYSTEM, tools: [PICK_TOOL], messages: [{ role: 'user', content: user }] }, { estimateUsd: estimate('lookup', { inputChars: user.length + 1500, outputTokens: 200 }), what: `lookup social find ${clean(names[0], 40)}` });
  const a = ((res.message.content || []).find((b) => b.type === 'tool_use' && b.name === 'account') || {}).input || {};
  const handle = seen.has(handleOf(a.username)) ? handleOf(a.username) : '';
  const friends = (Array.isArray(a.friends) ? a.friends : []).map(handleOf).filter((u) => seen.has(u) && u !== handle).slice(0, CIRCLE);
  return { handle, friends, usd: usd + res.usd, why: clean(a.why, 160) };
}

const SYSTEM = `You read social media posts to find ONE person's birthday for a numerology app. You get the lines that mention a birthday: from that person's own Instagram account and the posts that tag it, and posts found by searching X and Facebook for their name. Each line says when it was written, oldest first, in UTC and in US Pacific time. Use the day it was where they live: for an American an evening post carries the next day's UTC date.
Decide which lines are about THIS person's own birthday: a friend's post or comment wishing them a happy birthday, their own "25 today", comments under their own birthday post. Leave out the rest: their own post wishing somebody else (a friend, their mother, a child) a happy birthday and the comments under it, a brand's or a place's birthday, a line that is not about a birthday.
Lines found by SEARCHING X or Facebook can be about somebody else with the same name, or about a thing with that name: count one only when it clearly means this person (it names who they are with, what they are known for, or their account).
The birthday is the local day the FIRST wishes of that year went up, above all a post by a friend who is with them or tags them. Comments keep coming for a day or two after, so a pile of comments dated the day after a friend's post does not move the date; "belated" means it was earlier. The same day in more than one year, or from more than one person, is strong. One late comment alone is weak: say so.
An age said ("happy 30th", "25 today", "turning 21") gives the birth year: the year of the post minus the age. One comment's age ("Pepino's 41st") is enough to give the year: say in note that one comment gave it. No age said: give the day and month only.
Never guess. When nothing is clearly about their birthday, leave date empty and say why in note. Plain American English, short.`;
const TOOL = {
  name: 'birthday', description: 'What the posts show about this person\'s birthday. Call exactly once.', strict: true,
  input_schema: { type: 'object', additionalProperties: false, required: ['date', 'what', 'line', 'proof_lines', 'ages', 'weak', 'note'], properties: {
    date: { type: 'string', description: 'YYYY-MM-DD when an age gives the year, MM-DD when only the day and month are shown, empty when nothing is clearly their birthday.' },
    what: { type: 'string', description: 'A few words on how it was found, like "Friends\' happy birthday posts on Instagram, June 3 in 2023 and 2024; year from happy 30th in 2024". Empty if no date.' },
    line: { type: 'integer', description: 'The number of the line that shows it best. 0 if no date.' },
    proof_lines: { type: 'array', items: { type: 'integer' }, description: 'The number of EVERY line that is about this person\'s own birthday and fits the date, late wishes too. The owner is shown each one as the proof. Empty if no date.' },
    ages: { type: 'array', description: 'Every line that says this person\'s age or which birthday it is, also one that does not fit the rest. Empty if none.', items: { type: 'object', additionalProperties: false, required: ['line', 'age'], properties: { line: { type: 'integer' }, age: { type: 'integer', description: 'The age they turned: 41 for "41st".' } } } },
    weak: { type: 'boolean', description: 'true when only one line shows it, or the day could be off by one.' },
    note: { type: 'string', description: 'One short sentence for the owner: a doubt, or why no birthday was found. Name the person who wrote it, never a line number. Empty if nothing to say.' },
  } },
};
const fullDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return ''; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 1000 ? s : ''; };
const monthDay = (s) => (/^\d{2}-\d{2}$/.test(s) && fullDate(`2000-${s}`) ? s : '');
// The proof behind a date, counted by the app and never by the AI (owner 2026-12-24: "full transparency of what was done
// and how it was confirmed"). A wish counts for a year when it was written from the evening before (time zones) to eight
// days after that year's birthday; an age counts when the words really hold that number.
const bdayYear = (ms, md) => { const y = new Date(ms).getUTCFullYear(); return [y - 1, y, y + 1].find((n) => { const d = (ms - Date.UTC(n, +md.slice(0, 2) - 1, +md.slice(3))) / DAY; return d >= -0.6 && d <= 8; }) || 0; };
export function proofOf(date, lines, day, ages) {
  const md = date.slice(-5), out = new Map();
  const put = (n) => { const l = lines[Number(n) - 1]; if (!l) return null; if (!out.has(l)) out.set(l, { site: l.site, day: l.day, ms: l.ms, by: l.by, url: l.url, kind: l.kind, text: l.text, year: bdayYear(l.ms, md) }); return out.get(l); };
  for (const n of day || []) { const l = lines[Number(n) - 1]; if (l && bdayYear(l.ms, md)) put(n); }
  for (const g of Array.isArray(ages) ? ages : []) {
    const l = lines[Number(g && g.line) - 1], age = Number(g && g.age);
    if (!l || !(age > 0 && age < 120) || !(new RegExp(`(^|\\D)${age}(\\D|$)`).test(l.text) || (!/\d/.test(l.text) && /teen|twent|thirt|fort(y|ie)|fift|sixt|sevent|eight|ninet/i.test(l.text)))) continue;
    const e = put(g.line), y = new Date(l.ms).getUTCFullYear();
    e.age = age; e.born = (e.year || (l.ms < Date.UTC(y, +md.slice(0, 2) - 1, +md.slice(3)) ? y - 1 : y)) - age;
  }
  return [...out.values()].sort((a, b) => a.ms - b.ms);
}
// How sure: Confirmed = two different years agree, Strong = three people (the day: over two posts), Likely = two people,
// Check It = one person, or ages that disagree. '' = nothing shows it.
export function sureOf(date, proof) {
  const count = (a, f) => new Set(a.map(f)).size;
  const wish = proof.filter((l) => l.year), years = [...new Set(wish.map((l) => l.year))].sort();
  const day = { people: count(wish, (l) => l.by), posts: count(wish, (l) => l.url), years };
  day.level = years.length > 1 && day.people > 1 ? 'Confirmed' : day.people > 2 && day.posts > 1 ? 'Strong' : day.people > 1 ? 'Likely' : 'Check It';
  const born = date.length === 10 ? Number(date.slice(0, 4)) : 0, aged = proof.filter((l) => l.age), yes = aged.filter((l) => l.born === born), no = aged.filter((l) => l.born !== born);
  const year = { people: count(yes, (l) => l.by), years: [...new Set(yes.map((l) => l.born + l.age))].sort(), other: [...new Set(no.map((l) => l.born))].sort() };
  year.level = !born ? '' : no.length || year.people < 2 ? 'Check It' : year.years.length > 1 ? 'Confirmed' : year.people > 2 ? 'Strong' : 'Likely';
  return { day, year };
}
const inOrder = (all, n) => [...new Map(all.map((l) => [`${l.url} ${l.by} ${l.text}`, l])).values()].slice(0, n).sort((a, b) => a.ms - b.ms);
const namesOf = (p) => [...new Set([p.known_as, p.birth_name, ...(p.names || []).map((n) => n.chart)].map((n) => clean(n, 80)).filter(Boolean))];
// What X is searched for: the full name, the name beside each friend's account, their own account (or the one-word names).
function xTermsOf(names, handle, friends) {
  const ones = names.filter((n) => !/\s/.test(n)).map((n) => n.toLowerCase());
  const accounts = handle ? [handle] : [...new Set(ones)].filter((n, i, all) => n !== names[0].toLowerCase() || all.length === 1);
  return [/\s/.test(names[0]) ? `"${names[0]}" (birthday OR bday)` : '', ...friends.map((f) => `"${names[0]}" ${f} (birthday OR bday)`), ...accounts.map((n) => `${n} (birthday OR bday)`)].filter(Boolean).slice(0, 3);
}
const readerRun = (state) => (actor, input, opts) => callReader(actor, input, opts).then((r) => { state.usd += r.usd; return r.items; }, (err) => { if (!(err instanceof AiError)) throw err; state.errors.push(err); return null; });
const comments = (run, tops, handle) => (tops.length ? run('apify/instagram-comment-scraper', { directUrls: tops.map((t) => t.url), resultsLimit: DEEP_ROWS }, { what: `instagram @${handle} birthday comments`, maxUsd: cents(DEEP_POSTS * DEEP_ROWS * IG), perItem: IG }) : null);
const siteOf = (url) => new URL(url).hostname.replace(/^www\./, '');
// Puts what a search found into the kept search as it stands now: a question asked meanwhile is kept.
function keep(db, id, index, check, spent) {
  const r = JSON.parse(db.prepare('SELECT result FROM lookups WHERE id = ?').get(id)?.result || 'null');
  if (!r) throw new AiError('That past search is gone.');
  const p = r.people[index];
  if (check.date) {
    // a later search that corrects the first takes its date away
    const old = p.social;
    const fixed = old && old.date && old.date !== check.date && !(old.date.length === 10 && old.date.endsWith(check.date)); // only losing the year corrects nothing
    if (fixed) p.dates = (p.dates || []).filter((d) => !(d.date === old.date && d.from && d.from.url === old.url));
    if (fixed && p.birth_date === old.date) p.birth_date = '';
    const dates = Array.isArray(p.dates) ? p.dates : (p.dates = []), partial = check.date.length === 5;
    if (!dates.some((d) => d.date === check.date)) {
      const d = { date: check.date, what: `${check.what}${check.weak ? ' (check it: could be a day off)' : ''}`, ...(partial ? { partial: true, no_year: true } : {}), from: { url: check.url, site: siteOf(check.url) } };
      const first = dates[0];
      if (!first || (first.partial && (!partial || !first.no_year))) dates.unshift(d); else dates.push(d);
    }
    if (!p.birth_date && !partial) p.birth_date = check.date;
    p.sure = false;
  }
  if (check.handle) p.ig = check.handle;
  p.social = check;
  db.prepare('UPDATE lookups SET result = ?, usd = COALESCE(usd, 0) + ? WHERE id = ?').run(JSON.stringify({ ...r, usd: Math.round(((r.usd || 0) + spent) * 10000) / 10000 }), spent, id);
  return { person: p, check };
}
const answer = (check, got) => Object.assign(check, { date: got.date, what: got.what || 'Birthday posts on social media', weak: got.weak, note: got.note, url: got.line.url, site: got.line.site, proof: got.proof, sure: sureOf(got.date, got.proof) });

async function judge(p, handle, lines, read) {
  const user = `The person: ${p.known_as || p.birth_name}${p.who ? ` (${p.who})` : ''}${p.birth_name && p.birth_name !== p.known_as ? `, birth name ${p.birth_name}` : ''}${handle ? `, Instagram @${handle}` : ''}.\nRead: ${read}.\n\n${lines.map((l, i) => `${i + 1}. ${whenOf(l.ms)} · ${l.site} · ${l.by} · ${l.kind}: "${l.text}"`).join('\n')}\n\nNow call birthday.`;
  const res = await callModel('lookup', { max_tokens: 8000, output_config: { effort: 'medium' }, system: `${SYSTEM}\nToday is ${new Date().toISOString().slice(0, 10)}.`, tools: [TOOL], messages: [{ role: 'user', content: user }] },
    { estimateUsd: estimate('lookup', { inputChars: user.length + 3000, outputTokens: 400 }), what: `lookup social ${clean(p.known_as || p.birth_name, 40)}` });
  const use = (res.message.content || []).find((b) => b.type === 'tool_use' && b.name === 'birthday');
  if (!use) return { usd: res.usd, date: '', what: '', weak: false, note: `The AI did not finish reading the ${lines.length} lines that mention a birthday. Search again.`, unread: true };
  const a = use.input || {};
  const date = fullDate(clean(a.date, 10)) || monthDay(clean(a.date, 10)), line = lines[Number(a.line) - 1];
  return { usd: res.usd, date: date && line ? date : '', line, proof: date && line ? proofOf(date, lines, [a.line, ...(Array.isArray(a.proof_lines) ? a.proof_lines : [])], a.ages) : [], what: clean(a.what, 200), weak: !!a.weak, note: clean(a.note, 240) };
}

// One person of a kept search (`index` in its people): search social media, add what it shows to their dates.
// Returns { person, check }. The check is kept on the person (`social`) whether or not a birthday was found.
export async function birthdayHunt(db, id, index, typed) {
  const load = () => { const row = db.prepare('SELECT result FROM lookups WHERE id = ?').get(id); if (!row) throw new AiError('That past search is gone.'); return JSON.parse(row.result); };
  const p0 = (load().people || [])[index];
  if (!p0 || (p0.kind && p0.kind !== 'person')) throw new AiError('That is not a person.');
  const names = namesOf(p0);
  if (!names.length) throw new AiError('There is no name to search for.');
  const st = { usd: 0, errors: [] }, run = readerRun(st), errors = st.errors;
  let handle = handleOf(typed) || handleOf(p0.ig), found = false, why = '', friends = (p0.social && p0.social.friends) || [];
  if (!handle) {
    try { const f = await findHandle(p0, names, load().query); st.usd += f.usd; handle = f.handle; found = !!handle; why = f.why; friends = f.friends || []; } catch (err) { if (!(err instanceof AiError)) throw err; errors.push(err); }
  }
  const [own, tagged, x] = await Promise.all([
    handle ? run('apify/instagram-post-scraper', { username: [handle], resultsLimit: IG_POSTS, dataDetailLevel: 'detailedData' }, { what: `instagram @${handle} posts`, maxUsd: cents(IG_POSTS * IG), perItem: IG }) : null,
    handle ? run('apify/instagram-tagged-scraper', { username: [handle], resultsLimit: IG_TAGGED }, { what: `instagram @${handle} tagged`, maxUsd: cents(IG_TAGGED * IG), perItem: IG }) : null,
    run('altimis/scweet', { scrape: 'tweets', search_terms: xTermsOf(names, handle, friends), max_items: X_ROWS, search_sort: 'Top' }, { what: `social x "${clean(names[0], 40)}"`, maxUsd: cents(X_START + X_ROWS * X_ROW), perItem: X_ROW, start: X_START, timeout: 120 }),
  ]);
  if (own === null && tagged === null && x === null && errors.length) throw errors[0]; // no key, the cap, or nothing answered
  const tops = birthdayPosts([...(tagged || []), ...(own || [])]);
  const deep = await comments(run, tops, handle);
  const read = { instagram: own ? own.length : 0, tagged: tagged ? tagged.length : 0, x: x ? x.length : 0, facebook: null, comments: deep ? deep.length : 0, opened: deep ? tops.length : 0 };
  // the proof the owner paid for by going years back is weighed again with the new lines
  const past = p0.social || {}, carry = past.back && past.handle === handle && past.proof ? past.proof : [];
  let lines = inOrder([...carry, ...deepLines(deep, tops), ...birthdayLines(tagged, 'tagged', handle), ...birthdayLines(own, 'own', handle), ...xLines(x)], KEEP + carry.length);
  const said = () => [handle ? `${read.instagram} of their newest Instagram posts and ${read.tagged} posts that tag them` : 'no Instagram account found', `${read.x} X posts with the name beside "birthday"`, read.facebook === null ? '' : `${read.facebook} public Facebook posts`].filter(Boolean).join(', ');
  let got = lines.length ? await judge(p0, handle, lines, said()) : null;
  if (got) st.usd += got.usd;
  // Facebook only when that gave no full date: it costs the most a post and personal walls are mostly closed.
  if (!got || got.date.length !== 10) {
    const fbNames = [names[0], p0.birth_name && clean(p0.birth_name, 80) !== names[0] ? clean(p0.birth_name, 80).split(' ').filter((w, i, a) => i === 0 || i === a.length - 1).join(' ') : ''].filter(Boolean);
    const fb = await run('apify/facebook-search-scraper', { categories: [...new Set(fbNames)].map((n) => `happy birthday ${n}`), searchType: 'posts', resultsLimit: FB_ROWS }, { what: `social facebook "${clean(names[0], 40)}"`, maxUsd: cents(FB_START + 2 * FB_ROWS * FB_ROW), perItem: FB_ROW, start: FB_START });
    read.facebook = fb ? fb.length : 0;
    const more = fbLines(fb);
    if (more.length) { lines = inOrder([...lines, ...more], KEEP + 10); const again = await judge(p0, handle, lines, said()); st.usd += again.usd; if (again.date || !got || got.unread) got = again; }
  }
  const spent = Math.round(st.usd * 10000) / 10000;
  const check = { handle, found, friends, at: new Date().toISOString(), read, pace: paceOf(own), lines: lines.length, date: '', what: '', note: '', url: '', site: '', usd: spent };
  if (got && got.date) answer(check, got);
  else check.note = (got && got.note) || (lines.length ? `${lines.length} lines mention a birthday, none clearly theirs.` : `Read ${said()}: none mentions their birthday.`);
  if (!handle && why) check.account = why;
  if (errors.length) check.failed = [...new Set(errors.map((e) => e.message))].slice(0, 3);
  if (carry.length) check.back = past.back;
  // nothing found this time: what an earlier search proved stays on the card
  if (!check.date && past.date && past.proof) return keep(db, id, index, { ...past, at: check.at, note: check.note, failed: check.failed, usd: Math.round(((past.usd || 0) + spent) * 10000) / 10000 }, spent);
  return keep(db, id, index, check, spent);
}
// Posts a day, off the newest ones read (a pinned old post is left out by taking the middle one's age).
const paceOf = (posts) => { const t = (posts || []).map((p) => msOf(p.timestamp)).filter((n) => !Number.isNaN(n)).sort((a, b) => b - a), m = Math.floor(t.length / 2); return t.length < 6 ? 0 : Math.round((m / Math.max((t[0] - t[m]) / DAY, 0.1)) * 100) / 100; };

// One more year back (owner 2026-12-24: "an extra thing I can do, not automatic ... how certain you are about the date is
// dependent on the level of research you do"): the same day the year before the oldest one that was looked at. The posts
// around that day, every comment under two of them, and X in those days. The date is weighed again with all the proof so far.
export function yearBefore(check, now = Date.now()) {
  const md = check.date.slice(-5), y = new Date(now).getUTCFullYear(), last = Date.UTC(y, +md.slice(0, 2) - 1, +md.slice(3)) <= now ? y : y - 1;
  const seen = [...((check.sure && check.sure.day.years) || []), ...(check.back || []).map((b) => b.year)];
  return (seen.length ? Math.min(...seen) : last) - 1;
}
export async function birthdayYearBack(db, id, index) {
  const row = db.prepare('SELECT result FROM lookups WHERE id = ?').get(id), p = row && (JSON.parse(row.result).people || [])[index], old = p && p.social;
  if (!old || !old.date || !old.proof) throw new AiError('Search social media first.');
  const st = { usd: 0, errors: [] }, run = readerRun(st), names = namesOf(p), handle = old.handle, md = old.date.slice(-5);
  const year = yearBefore(old), at = Date.UTC(year, +md.slice(0, 2) - 1, +md.slice(3)), iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  // An account that posts so much that 200 posts never reach that day is not read for nothing.
  const reach = !!handle && !(old.pace && old.pace * ((Date.now() - at) / DAY) > BACK_POSTS * 1.5);
  const [posts, x] = await Promise.all([
    reach ? run('apify/instagram-post-scraper', { username: [handle], resultsLimit: BACK_POSTS, onlyPostsNewerThan: iso(at - 21 * DAY), dataDetailLevel: 'basicData', skipPinnedPosts: true }, { what: `instagram @${handle} back to ${year}`, maxUsd: cents(BACK_POSTS * IG_BASIC), perItem: IG_BASIC, timeout: 180 }) : null,
    run('altimis/scweet', { scrape: 'tweets', search_terms: xTermsOf(names, handle, old.friends || []), since: iso(at - DAY), until: iso(at + 3 * DAY), max_items: X_ROWS, search_sort: 'Top' }, { what: `social x "${clean(names[0], 40)}" ${year}`, maxUsd: cents(X_START + X_ROWS * X_ROW), perItem: X_ROW, start: X_START, timeout: 120 }),
  ]);
  if (posts === null && x === null) throw st.errors[0];
  // Wishes land on a post of that day, or on the newest one before it.
  const timed = (posts || []).filter((q) => web(q.url, 'instagram\\.com') && !Number.isNaN(msOf(q.timestamp)));
  const near = timed.filter((q) => msOf(q.timestamp) >= at - 0.6 * DAY && msOf(q.timestamp) <= at + 6 * DAY), before = timed.filter((q) => msOf(q.timestamp) < at - 0.6 * DAY && msOf(q.timestamp) >= at - 21 * DAY);
  const said = (q) => (WORDS.test(q.caption || '') ? 1 : 0);
  const tops = [...near.sort((a, b) => said(b) - said(a) || msOf(a.timestamp) - msOf(b.timestamp)), ...before.sort((a, b) => msOf(b.timestamp) - msOf(a.timestamp))].slice(0, DEEP_POSTS).map((q) => ({ url: q.url, n: said(q), post: q }));
  const deep = await comments(run, tops, handle);
  const inDays = (l) => l.ms >= at - DAY && l.ms <= at + 9 * DAY;
  const fresh = [...deepLines(deep, tops), ...birthdayLines(near, 'own', handle), ...xLines(x)].filter(inDays);
  const back = { year, posts: posts ? posts.length : 0, x: x ? x.length : 0, comments: deep ? deep.length : 0, opened: deep ? tops.length : 0, reached: reach && posts !== null && (posts.length < BACK_POSTS || timed.some((q) => msOf(q.timestamp) < at)), found: 0, usd: 0 };
  let got = null;
  if (fresh.length) {
    got = await judge(p, handle, inOrder([...old.proof, ...fresh], KEEP + 60), `the proof kept from earlier searches (it gave ${old.date}), and what was written around ${md} in ${year}`);
    st.usd += got.usd;
  }
  const spent = Math.round(st.usd * 10000) / 10000, check = { ...old, at: new Date().toISOString() };
  delete check.failed;
  // The year is not lost because one reading left it out.
  if (got && got.date && !(old.date.length === 10 && got.date === md)) answer(check, got);
  back.found = got && got.date ? got.proof.filter((l) => l.year === year).length : 0;
  back.usd = spent;
  if (got && got.unread) check.failed = [got.note];
  if (st.errors.length) check.failed = [...new Set(st.errors.map((e) => e.message))].slice(0, 3);
  check.back = [...(old.back || []), back];
  check.usd = Math.round(((old.usd || 0) + spent) * 10000) / 10000;
  return keep(db, id, index, check, spent);
}
