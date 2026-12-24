// Birthday posts on Instagram (owner 2026-12-24: "go to their Instagram ... and just type in birthday or B day ... until
// you find someone wishing them a happy birthday"). A web search cannot see inside Instagram, so a paid reader
// (server/ai.js `callReader`, Apify) opens the person's public account: their own newest posts with the comments under
// them, and the newest posts that TAG them (a friend's "happy birthday @them"). The app keeps only what mentions a
// birthday, and one small AI call says which of those are about THIS person's birthday and what day that makes.
// The day a post went up is the evidence; every date found is offered with its post, never chosen for the owner.
import { callReader, callModel, estimate, AiError } from './ai.js';
import { handleOf } from './lookup.js';

const POSTS = 40, TAGGED = 20, PRICE = 0.0027; // dollars a post, Apify's price on the free plan (2026-12-24)
const KEEP = 24;
const WORDS = /b-?day|birth ?day|born ?day|\bhbd\b|cumple|another year|around the sun|\bturn(s|ed|ing)? \d{1,2}\b|\bchapter \d{1,2}\b|🎂|🥳/i;
const clean = (s, n = 240) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const dayOf = (t) => (/^\d{4}-\d{2}-\d{2}/.exec(String(t || '')) || [''])[0];

// The lines that mention a birthday: captions and the comments under them, each with the day it was written.
export function birthdayLines(posts, where, handle) {
  const out = [];
  for (const p of posts || []) {
    const day = dayOf(p.timestamp), url = typeof p.url === 'string' && /^https:\/\/www\.instagram\.com\//.test(p.url) ? p.url : '';
    if (!day || !url) continue;
    const by = clean(p.ownerUsername, 40) || '?';
    if (WORDS.test(p.caption || '')) out.push({ day, by, url, kind: where === 'own' ? `caption of @${handle}'s own post` : `caption of a post by @${by} that tags @${handle}`, text: clean(p.caption) });
    for (const c of Array.isArray(p.latestComments) ? p.latestComments : []) {
      if (!c || !WORDS.test(c.text || '')) continue;
      out.push({ day: dayOf(c.timestamp) || day, by: clean(c.ownerUsername, 40) || '?', url, kind: `comment under ${where === 'own' ? `@${handle}'s own post` : `a post by @${by} that tags @${handle}`} of ${day}${p.caption ? ` ("${clean(p.caption, 80)}")` : ''}`, text: clean(c.text) });
    }
  }
  return out;
}

const SYSTEM = `You read Instagram posts to find ONE person's birthday for a numerology app. You get the captions and comments that mention a birthday, from that person's own account and from posts by others that tag them. Each line says the day it was written (UTC: where they live it may still have been the day before).
Decide which lines are about THIS person's own birthday: a friend's post or comment wishing them a happy birthday, their own "25 today", comments under their own birthday post. Leave out the rest: their own post wishing somebody else (a friend, their mother, a child) a happy birthday and the comments under it, a brand's or a place's birthday, a line that is not about a birthday.
People post on the day itself, sometimes a day late ("belated" means it was earlier). The same day in more than one year, or from more than one person, is strong. One late comment alone is weak: say so.
An age said ("happy 30th", "25 today", "turning 21") gives the birth year: the year of the post minus the age. No age said: give the day and month only.
Never guess. When nothing is clearly about their birthday, leave date empty and say why in note. Plain American English, short.`;
const TOOL = {
  name: 'birthday', description: 'What the posts show about this person\'s birthday. Call exactly once.', strict: true,
  input_schema: { type: 'object', additionalProperties: false, required: ['date', 'what', 'line', 'weak', 'note'], properties: {
    date: { type: 'string', description: 'YYYY-MM-DD when an age gives the year, MM-DD when only the day and month are shown, empty when nothing is clearly their birthday.' },
    what: { type: 'string', description: 'A few words on how it was found, like "Friends\' happy birthday posts on Instagram, June 3 in 2023 and 2024; year from happy 30th in 2024". Empty if no date.' },
    line: { type: 'integer', description: 'The number of the line that shows it best. 0 if no date.' },
    weak: { type: 'boolean', description: 'true when only one line shows it, or the day could be off by one.' },
    note: { type: 'string', description: 'One short sentence for the owner: a doubt, or why no birthday was found. Empty if nothing to say.' },
  } },
};
const fullDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return ''; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 1000 ? s : ''; };
const monthDay = (s) => (/^\d{2}-\d{2}$/.test(s) && fullDate(`2000-${s}`) ? s : '');

// One person of a kept search (`index` in its people): read their Instagram, add what it shows to their dates.
// Returns { person, check }. The check is kept on the person (`ig_check`) whether or not a birthday was found.
export async function instagramBirthday(db, id, index, typed) {
  const row = db.prepare('SELECT result FROM lookups WHERE id = ?').get(id);
  if (!row) throw new AiError('That past search is gone.');
  const r = JSON.parse(row.result), p = (r.people || [])[index];
  if (!p || (p.kind && p.kind !== 'person')) throw new AiError('That is not a person.');
  const handle = handleOf(typed) || handleOf(p.ig);
  if (!handle) throw new AiError('Type their Instagram name first, like stevewilldoit.');
  const [own, tag] = await Promise.allSettled([
    callReader('apify/instagram-post-scraper', { username: [handle], resultsLimit: POSTS, dataDetailLevel: 'detailedData' }, { what: `instagram @${handle} posts`, maxUsd: Math.round(POSTS * PRICE * 100) / 100, perItem: PRICE }),
    callReader('apify/instagram-tagged-scraper', { username: [handle], resultsLimit: TAGGED }, { what: `instagram @${handle} tagged`, maxUsd: Math.round(TAGGED * PRICE * 100) / 100, perItem: PRICE }),
  ]);
  if (own.status === 'rejected' && tag.status === 'rejected') throw own.reason;
  const posts = own.status === 'fulfilled' ? own.value.items : [], tagged = tag.status === 'fulfilled' ? tag.value.items : [];
  let usd = (own.value ? own.value.usd : 0) + (tag.value ? tag.value.usd : 0);
  const lines = [...birthdayLines(tagged, 'tagged', handle), ...birthdayLines(posts, 'own', handle)].slice(0, KEEP);
  const check = { handle, at: new Date().toISOString(), posts: posts.length, tagged: tagged.length, lines: lines.length, date: '', what: '', note: '', url: '' };
  if (!posts.length && !tagged.length) check.note = `Nothing could be read on @${handle}: the account is private, empty or spelled another way.`;
  else if (!lines.length) check.note = `Read ${posts.length} of their posts and ${tagged.length} posts that tag them: none mentions a birthday.`;
  else {
    const user = `The person: ${p.known_as || p.birth_name}${p.who ? ` (${p.who})` : ''}, Instagram @${handle}.\nRead: ${posts.length} of their own newest posts, ${tagged.length} newest posts that tag them.\n\n${lines.map((l, i) => `${i + 1}. ${l.day} · @${l.by} · ${l.kind}: "${l.text}"`).join('\n')}`;
    const res = await callModel('lookup', { max_tokens: 1500, output_config: { effort: 'medium' }, system: `${SYSTEM}\nToday is ${new Date().toISOString().slice(0, 10)}.`, tools: [TOOL], messages: [{ role: 'user', content: `${user}\n\nNow call birthday.` }] },
      { estimateUsd: estimate('lookup', { inputChars: user.length + 2500, outputTokens: 400 }), what: `lookup instagram @${handle}` });
    usd += res.usd;
    const a = ((res.message.content || []).find((b) => b.type === 'tool_use' && b.name === 'birthday') || {}).input || {};
    const date = fullDate(clean(a.date, 10)) || monthDay(clean(a.date, 10)), line = lines[Number(a.line) - 1];
    check.note = clean(a.note, 240);
    if (date && line) {
      check.date = date; check.url = line.url; check.weak = !!a.weak;
      check.what = clean(a.what, 120) || 'Birthday posts on Instagram';
    } else if (!check.note) check.note = `${lines.length} lines mention a birthday, none clearly theirs.`;
  }
  check.usd = Math.round(usd * 10000) / 10000;
  // The date joins the choices, with its post as the page it was found on. It leads only when nothing fuller was there.
  if (check.date) {
    const dates = Array.isArray(p.dates) ? p.dates : (p.dates = []);
    const partial = check.date.length === 5;
    if (!dates.some((d) => d.date === check.date)) {
      const d = { date: check.date, what: `${check.what}${check.weak ? ' (check it: could be a day off)' : ''}`, ...(partial ? { partial: true, no_year: true } : {}), from: { url: check.url, site: 'instagram.com' } };
      const first = dates[0];
      if (!first || (first.partial && (!partial || !first.no_year))) dates.unshift(d); else dates.push(d);
    }
    if (!p.birth_date && !partial) p.birth_date = check.date;
    p.sure = false;
  }
  p.ig = handle; p.ig_check = check;
  db.prepare('UPDATE lookups SET result = ?, usd = COALESCE(usd, 0) + ? WHERE id = ?').run(JSON.stringify({ ...r, usd: Math.round(((r.usd || 0) + check.usd) * 10000) / 10000 }), check.usd, id);
  return { person: p, check };
}
