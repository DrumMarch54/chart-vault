#!/usr/bin/env node
// Run Chart Vault on a THROWAWAY copy, so a change can be looked at in a real
// browser (phone size 390x844) before it is pushed. Fake charts and tags, a
// temp data folder that is deleted on exit, password "dev". It never touches
// data/, backups/ or .env, and refuses the live port.
//
//   node tools/dev-app.mjs [port]        default 3399
//   then: CHART_VAULT_URL=http://127.0.0.1:3399 LIVE_APP_TOKEN=dev node tools/report.mjs screens /tmp/shots
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LIVE_PORTS = new Set([8090]);
const port = Number(process.argv[2] || 3399);
if (LIVE_PORTS.has(port)) { console.error(`Port ${port} is the live app's port. Pick another.`); process.exit(1); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-vault-dev-'));
// Set everything BEFORE config.js is imported: it only fills in what is unset,
// so the real .env cannot leak in.
process.env.DATA_DIR = path.join(tmp, 'data');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.WEB_TOKEN = 'dev';
process.env.PORT = String(port);
process.env.HOST = '127.0.0.1';

const { config, ensureDirs, paths } = await import('../server/config.js');
const { openDb } = await import('../server/db.js');
const { createApp } = await import('../server/app.js');
const { importTags } = await import('../server/import.js');
const sharp = (await import('sharp')).default;

ensureDirs();
const db = openDb(paths.db);
// A saved "My chart" so the tools that start from a person have one (a fake person, like the charts).
const { setMyChart } = await import('../server/mychart.js');
setMyChart({ name: 'Josh Provencio', day: 21, month: 10, year: 1985 });
// A kept Look Up of a married woman (owner 2026-12-19), so Past Searches shows the names layout without a paid call.
{
  const { storeLookup } = await import('../server/lookup.js');
  const w = { url: 'https://en.wikipedia.org/wiki/Michelle_Obama', site: 'en.wikipedia.org' };
  storeLookup(db, { query: 'Michelle Obama', note: '', usd: 0, seconds: 0, calls: 0, searches: 0, people: [{
    kind: 'person', match: 'fits', match_why: '', known_as: 'Michelle Obama', birth_name: 'Michelle LaVaughn Robinson', birth_date: '1964-01-17',
    who: 'Lawyer and former First Lady of the United States', sure: false, note: '', register: '', sources: [{ ...w, title: 'Michelle Obama' }],
    name_story: 'Married Barack Obama in 1992. Kept Robinson as a middle name, took Obama as her last name.',
    name_changes: [{ name: 'Michelle LaVaughn Robinson Obama', what: 'Married name (1992, to Barack Obama)', how: 'Kept Robinson as a middle name, took Obama as her last name', from: w }],
    names: [{ name: 'Michelle LaVaughn Robinson', chart: 'Michelle LaVaughn Robinson', what: 'Birth name', ending: '', from: w },
      { name: 'Michelle LaVaughn Robinson Obama', chart: 'Michelle LaVaughn Robinson Obama', what: 'Married name (1992, to Barack Obama): Kept Robinson as a middle name, took Obama as her last name', ending: '', from: w },
      { name: 'Michelle Obama', chart: 'Michelle Obama', what: 'The name she goes by', ending: '' }],
    dates: [{ date: '1964-01-17', what: 'Born', from: w }], vault: [] }] }, 'dev');
  // A birthday with no year (owner 2026-12-21).
  const f = { url: 'https://www.famousbirthdays.com/people/small-creator.html', site: 'famousbirthdays.com' };
  storeLookup(db, { query: 'Small Creator', note: '', usd: 0, seconds: 0, calls: 0, searches: 0, people: [{
    kind: 'person', match: 'fits', match_why: '', known_as: 'Small Creator', birth_name: '', birth_date: '', who: 'TikTok creator', sure: false, note: 'Only the day and month are given.', register: '',
    sources: [{ ...f, title: 'Small Creator' }], name_story: '', name_changes: [], names: [], dates: [{ date: '03-31', what: 'Birthday, year not given', partial: true, no_year: true, from: f }, { date: '1992', what: 'Year worked out from his age in a fan video', partial: true }], vault: [] }] }, 'dev');
  // A company with four long-worded names (owner 2026-12-30: "4 Names Found" was pushed off the screen and the page slid sideways).
  const sec = { url: 'https://www.sec.gov/', site: 'sec.gov' }, wm = { url: 'https://stock.walmart.com/', site: 'stock.walmart.com' };
  const was = 'Registered name until the change to Walmart Inc. effective 2018-02-01';
  storeLookup(db, { v: 2, query: 'Walmart', note: '', usd: 0, seconds: 0, calls: 0, searches: 0, people: [{
    kind: 'business', match: 'fits', match_why: '', known_as: 'Walmart', birth_name: 'Wal-Mart Stores, Inc.', birth_date: '1969-10-31',
    who: 'American retail chain of discount stores and supercenters, headquartered in Bentonville, Arkansas', sure: false, note: '', register: 'Delaware', sources: [{ ...sec, title: 'Company filings' }], name_story: '', name_changes: [],
    names: [{ name: 'Wal-Mart Stores, Inc.', chart: 'Wal-Mart Stores', what: was, ending: 'Inc.', from: wm }, { name: 'Wal-Mart Stores, Inc.', chart: 'Wal-Mart Stores, Inc.', what: was, ending: 'Inc.', with: true, from: wm },
      { name: 'Walmart Inc.', chart: 'Walmart', what: 'Registered name', ending: 'Inc.', from: sec }, { name: 'Walmart Inc.', chart: 'Walmart Inc.', what: 'Registered name', ending: 'Inc.', with: true, from: sec }],
    dates: [{ date: '1969-10-31', what: 'Incorporated', from: sec }, { date: '1962-07-02', what: 'First store opened', from: wm }], vault: [] }] }, 'dev');
  // A product and its maker (owner 2026-12-22). Example dates, not looked up.
  const o = (site) => ({ url: `https://www.${site}/`, site });
  storeLookup(db, { v: 2, query: 'Ozempic', note: '', usd: 0.08, seconds: 20, calls: 1, searches: 5, pages: 1, people: [
    { kind: 'product', related: '', match: 'fits', match_why: 'You named the product.', known_as: 'Ozempic', birth_name: 'Ozempic', birth_date: '2018-02-05', who: 'Diabetes and weight-loss drug', sure: false, note: 'Sources give an approval day and a first sale day.', register: '',
      sources: [{ ...o('fda.gov'), title: 'Drug approvals' }, { ...o('novonordisk.com'), title: 'Company news' }], name_story: '', name_changes: [], names: [{ name: 'Ozempic', chart: 'Ozempic', what: 'Product name', ending: '', from: o('fda.gov') }],
      dates: [{ date: '2018-02-05', what: 'First sold in the U.S.', from: o('novonordisk.com') }, { date: '2017-12-05', what: 'Approved in the U.S.', from: o('fda.gov') }], vault: [] },
    { kind: 'business', related: 'Its maker', match: 'fits', match_why: '', known_as: 'Novo Nordisk', birth_name: 'Novo Nordisk A/S', birth_date: '1931-11-28', who: 'Danish drug company', sure: true, note: '', register: 'Danish business register',
      sources: [{ ...o('novonordisk.com'), title: 'Company' }], name_story: '', name_changes: [], names: [{ name: 'Novo Nordisk A/S', chart: 'Novo Nordisk', what: 'Registered name', ending: 'A/S', from: o('novonordisk.com') }, { name: 'Novo Nordisk A/S', chart: 'Novo Nordisk A/S', what: 'Registered name', ending: 'A/S', with: true, from: o('novonordisk.com') }],
      dates: [{ date: '1931-11-28', what: 'Registered', from: o('novonordisk.com') }], vault: [] },
    { kind: 'person', related: '', match: 'same_name', match_why: 'A person using the name online', known_as: 'DJ Ozempic', birth_name: '', birth_date: '', who: 'Online DJ', sure: false, note: '', register: '', sources: [], name_story: '', name_changes: [], names: [], dates: [], vault: [] }] }, 'dev');
}

// Fake tag file: 40 charts, a mix of position, number and name tags; the first
// newest 24 get a generated screenshot, the oldest 16 stay "missing".
const people = ['alexjones', 'JimmyRowe', 'kanyewest', 'Erica', 'schoolshooter', 'joshprovencio']; // run together, like the real tags
const rows = [];
const names = [];
for (let i = 0; i < 40; i++) {
  const d = new Date(Date.UTC(2025, 0, 1) + i * 86400_000 * 7);
  const stamp = d.toISOString().slice(0, 10).replace(/-/g, '') + '_1200' + String(i % 60).padStart(2, '0');
  const fn = `Screenshot_${stamp}_Opera.jpg`;
  names.push(fn);
  const p = `/DCIM/Screenshots/${fn}`;
  rows.push({ _data: p, tag: people[i % people.length] }, { _data: p, tag: `${(i % 9) + 1}mc` }, { _data: p, tag: i % 3 ? 'work' : 'family' });
}
const { parseUserTagBackup } = await import('../server/import.js');
importTags(db, parseUserTagBackup(Buffer.from(JSON.stringify({ usertag: rows }))), { filename: 'fake UserTag.backup' });

const { receiveUpload } = await import('../server/storage.js');
const { Readable } = await import('node:stream');
for (let i = 16; i < 40; i++) {
  const jpg = await sharp({ create: { width: 1080, height: 2340, channels: 3, background: { r: (i * 37) % 255, g: (i * 71) % 255, b: 180 } } })
    .composite([{ input: Buffer.from(`<svg width="1080" height="2340"><text x="540" y="1170" font-size="220" text-anchor="middle" fill="white">${i + 1}</text></svg>`) }])
    .jpeg().toBuffer();
  const req = Readable.from([jpg]);
  req.headers = { 'content-length': String(jpg.length) };
  await receiveUpload(db, req, { filename: names[i] });
}

// Names and dates for the fake charts, so the position search and the chart page's numbers can be looked at.
const { setInputs } = await import('../server/positions.js');
const fakePeople = [['Alex Emric Jones', 11, 2, 1974], ['Jimmy Rowe', 1, 11, 1999], ['Kanye Omari West', 8, 6, 1977], ['Erica', 3, 3, 1991], ['Katrine Ditte Pilmark', 19, 8, 1984], ['Josh Provencio', 21, 10, 1985]];
db.prepare("SELECT id FROM images WHERE kind = 'chart' ORDER BY id").all().forEach((r, i) => { if (i % 5 !== 4) { const [name, day, month, year] = fakePeople[i % fakePeople.length]; setInputs(db, r.id, { name, day, month, year }, { source: 'read' }); } });

// Names under the thumbnails, like the seed gives the real vault: most confirmed, a few left to check, one missing.
const { seedTitles } = await import('../server/titles.js');
const fakeNames = ['Alex Jones', 'Jimmy Rowe', 'Kanye West', 'Erica', 'Patrick Crusius', 'Josh Provencio'];
seedTitles(db, names.map((filename, i) => (i % 7 === 6 ? null : { filename, title: i % 5 === 4 ? '' : i % 6 === 3 ? 'Erica' : fakeNames[i % fakeNames.length], source: 'known', check: i % 6 === 3 || i % 5 === 4 })).filter(Boolean));

// Who each person is: a few made-up records for the fake names, so the About card and Kinds of People can be looked at.
const { seedPeople } = await import('../server/people.js');
seedPeople(db, [
  { title: 'Alex Jones', kind: 'person', known_as: 'Alex Jones', summary: 'American radio host and founder of a media company, known for conspiracy theories.', fields: ['commentary', 'conspiracy', 'podcast'], roles: ['radio host'], country: 'US', born: '1974-02-11', date_matches: true,
    events: [{ year: 1999, what: 'Founded his media company' }, { year: 2018, date: '2018-08-06', what: 'Banned from several large platforms in one day' }, { year: 2022, date: '2022-10-12', what: 'Ordered to pay about $1.5 billion in defamation cases' }, { year: 2022, date: '2022-12', what: 'Filed for personal bankruptcy' }], flags: ['founder', 'bankruptcy', 'cancelled_or_banned', 'major_scandal'], fame: 4, checked: true, sources: ['https://en.wikipedia.org/wiki/Alex_Jones'] },
  { title: 'Kanye West', kind: 'person', summary: 'American rapper, producer and fashion designer.', fields: ['rapper', 'music', 'fashion'], roles: ['rapper', 'producer'], country: 'US', born: '1977-06-18', date_matches: false, note: 'Made-up dev record: sources give 18 June 1977.', events: [{ year: 2004, date: '2004-02-10', what: 'Released The College Dropout' }, { year: 2005, date: '2005-02-13', what: 'Won three Grammy Awards' }], flags: ['major_award', 'billionaire', 'major_scandal'], fame: 5, checked: false, sources: [] },
  { title: 'Patrick Crusius', kind: 'person', summary: 'Gunman who killed 23 people at a store in El Paso in 2019.', fields: ['mass_violence', 'crime'], roles: ['mass shooter'], country: 'US', events: [{ year: 2019, date: '2019-08-03', what: 'El Paso shooting' }, { year: 2023, date: '2023-07', what: 'Sentenced to 90 life terms' }], flags: ['convicted_crime', 'violent_crime', 'killed_someone', 'prison'], fame: 3, checked: true, sources: ['https://en.wikipedia.org/wiki/2019_El_Paso_shooting'] },
  { title: 'Jimmy Rowe', kind: 'person', summary: 'American YouTuber.', fields: ['youtube'], roles: ['youtuber'], country: 'US', flags: [], fame: 2, checked: false, sources: [] },
], { build: 'dev' });

// A FAKE AI model: the Reading section, Ask the Vault and the AI settings can be looked at without spending
// a cent. A fake key is stored in the throwaway data folder; answers arrive after a second, like the real thing.
const { useClientFactory, useGeminiFetch, useReaderFetch, setAiSettings } = await import('../server/ai.js');
// A FAKE social media reader (the real one is Apify, paid): the account found, two friends' birthday posts that tag it, one X post.
useReaderFetch(async (actor, input) => { await new Promise((r) => setTimeout(r, 1500));
  if (actor === 'apify/instagram-scraper') return { status: 200, json: [{ username: 'pepino_example', fullName: 'Pepino', biography: 'with the boys', followersCount: 1200 }] };
  if (actor === 'altimis/scweet') return { status: 200, json: [{ handle: 'bigstar', text: 'happy birthday Pepino!', created_at: '2024-06-03T20:00:00Z', tweet_url: 'https://x.com/bigstar/status/1' }] };
  if (/facebook/.test(actor)) return { status: 200, json: [] };
  if (/comment-scraper/.test(actor)) return { status: 200, json: input.directUrls.flatMap((postUrl) => [['cousin1', 'Happy birthday Pepino!!', '2024-06-03T21:16:00.000Z'], ['gymbro', 'HB brother', '2024-06-04T03:10:00.000Z'], ['latefan', 'happy belated birthday legend', '2024-06-05T18:00:00.000Z']].map(([ownerUsername, text, timestamp]) => ({ postUrl, ownerUsername, text, timestamp }))) };
  if (input.onlyPostsNewerThan) return { status: 200, json: [{ url: 'https://www.instagram.com/p/DEV9/', timestamp: `${Number(input.onlyPostsNewerThan.slice(0, 4))}-06-03T19:00:00.000Z`, ownerUsername: input.username[0], caption: '26 today, birthday dinner 🎂', commentsCount: 0 }] };
  const h = input.username[0];
  return { status: 200, json: /tagged/.test(actor) ? [{ url: 'https://www.instagram.com/p/DEV1/', timestamp: '2024-06-03T18:00:00.000Z', ownerUsername: 'bestie', commentsCount: 9, caption: `Happy 28th birthday @${h}` }, { url: 'https://www.instagram.com/p/DEV2/', timestamp: '2023-06-03T19:00:00.000Z', ownerUsername: 'cousin', caption: `hbd @${h} 🎂` }] : [] }; });
setAiSettings({ key: 'sk-ant-dev-fake-key-0000000000000000', kie_key: 'kie-dev-fake-key-00000000', apify_key: 'apify_api_devfakekey0000000000', cap: 8 });
// Write It on a combination card: a fake Gemini answer in the schema (the real one is Gemini 4 Neon on high, paid).
useGeminiFetch(async (url, body) => {
  await new Promise((r) => setTimeout(r, 1000));
  // readings, chart questions and Ask About This: plain text (the real one is Gemini 4 Neon, paid)
  if (!body.response_format) return { status: 200, json: { choices: [{ finish_reason: 'stop', message: { content: /THE QUESTION/.test(body.messages[1].content) ? 'A fake answer from the course words [Sub-chart Guide].' : FAKE_READING } }], usage: { prompt_tokens: 42000, completion_tokens: 700, total_tokens: 50000 } } };
  const set = !!body.response_format.json_schema.schema.properties.order;
  // the picked layout's lead words, so each layout can be looked at (owner 2026-12-07)
  const u = body.messages[1].content;
  const laid = /DO \/ DON'T/.test(u) ? ['Do: Say yes to what you love (a).', "Don't: Say yes to please (b).", 'Do: Rest (a, b).', "Don't: Hide it (b)."]
    : /IN BALANCE VS/.test(u) ? ['In Balance: Warm and steady (a).', 'Out of Balance: Smothering (a).', 'In Balance: Clear (b).', 'Out of Balance: Cold (b).']
    : /QUESTIONS AND ANSWERS/.test(u) ? ['Q: Why do I give too much? A: The two numbers pull the same way (a, b).', 'Q: What helps? A: A clear no (b).'] : null;
  const card = { phrases: ['Fake Card One', 'Fake Card Two', 'Fake Card Three'], reading: laid || ['A fake reading, first paragraph (a).', 'Second paragraph (b).', 'Both together (a, b).'], share: { title: 'What They Share', text: 'Nothing real (a, b).' }, course: { about: '', text: '' }, best: 'Best line (a) and (b).', worst: 'Worst line (a) and (b).', ...(set ? { order: ['a', 'b', 'c'] } : { made: '', primary: 'a' }) };
  return { status: 200, json: { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(card) } }], usage: { prompt_tokens: 23000, completion_tokens: 600, total_tokens: 32000 } } };
});
const FAKE_READING = '## Nexus\nThe 19/1 day vibration with the 6/6 life path makes a 16/7 nexus: the Heavenly Prince carrying the Awakening Soul [Chart Notes].\n\n## Big Picture\nEnthusiastic (19/1) magnetism (15/6) in the outer diamond, read with the 36/9 pillar: a charismatic group leader [Main Combo Guide].\n\n## Pain Points\n- 16/7 in the mind center: fear and overthinking shut the communication down [Name Numeroscope Guide].\n- 12/3 in the love aura: misunderstandings at home [Name Chart Auras].\n\n## One Sentence\nA radiant leader whose mind must learn to trust what it already knows.';
// SLOW=<seconds> makes every fake answer take that long, so Stop on a Look Up can be tapped; a stop is heard like the real one.
const SLOW = Number(process.env.SLOW) || 0;
const slowly = (signal) => new Promise((res, rej) => { setTimeout(res, SLOW * 1000); if (signal) signal.addEventListener('abort', () => rej(new Error('Request was aborted.')), { once: true }); });
useClientFactory(() => ({ messages: { create: async (params, { signal } = {}) => {
  if (SLOW) await slowly(signal);
  // Find More on the Web (Year Rows -> Life Events): two dated events with their page, and one with a made-up page that the app must drop.
  if (params.tools && params.tools.some((t) => t.name === 'give_events')) { const url = 'https://en.wikipedia.org/wiki/Example_Person'; await new Promise((r) => setTimeout(r, 1500)); return { content: [
    { type: 'web_search_tool_result', tool_use_id: 'e1', content: [{ type: 'web_search_result', url, title: 'Example Person - Wikipedia' }] },
    { type: 'tool_use', id: 'e2', name: 'give_events', input: { events: [{ date: '2019-03-14', what: 'Signed a satellite radio deal', source: url }, { date: '2021-11', what: 'Lost a defamation case by default', source: url }, { date: '2020-01-01', what: 'An event with no real page', source: 'https://made-up.example/x' }] } },
  ], stop_reason: 'tool_use', usage: { input_tokens: 9000, output_tokens: 400, server_tool_use: { web_search_requests: 2 } } }; }
  if (params.tools && params.tools.some((t) => t.name === 'accounts')) return { content: [{ type: 'tool_use', id: 'k1', name: 'accounts', input: { usernames: ['pepino_example'] } }], stop_reason: 'tool_use', usage: { input_tokens: 9000, output_tokens: 60, server_tool_use: { web_search_requests: 1 } } };
  if (params.tools && params.tools.some((t) => t.name === 'account')) return { content: [{ type: 'tool_use', id: 'p1', name: 'account', input: { username: 'pepino_example', why: 'Name and bio fit' } }], stop_reason: 'tool_use', usage: { input_tokens: 800, output_tokens: 60 } };
  if (params.tools && params.tools.some((t) => t.name === 'birthday')) {
    const ls = String(params.messages[0].content).split('\n').filter((l) => /^\d+\. /.test(l)), ages = ls.flatMap((l) => { const m = /(\d\d)(?:th birthday| today)/.exec(l); return m ? [{ line: Number(l.split('.')[0]), age: Number(m[1]) }] : []; });
    return { content: [{ type: 'tool_use', id: 'b1', name: 'birthday', input: { date: '1996-06-03', what: 'Friends\' happy birthday posts on June 3; year from "happy 28th" in 2024', line: 1, proof_lines: ls.map((l) => Number(l.split('.')[0])), ages, weak: false, note: '' } }], stop_reason: 'tool_use', usage: { input_tokens: 1200, output_tokens: 120 } };
  }
  await new Promise((r) => setTimeout(r, 1000));
  const usage = { input_tokens: 42000, output_tokens: 700 };
  // Write It on a combination card: a fake card in the schema (the real one is Claude Fable 5.2, paid).
  if (params.output_config && params.output_config.format) return { content: [{ type: 'text', text: JSON.stringify({ phrases: ['Fake Card One', 'Fake Card Two', 'Fake Card Three'], reading: ['A fake reading, first paragraph (a).', 'Second paragraph (b).', 'Both together (a, b).'], share: { title: 'What They Share', text: 'Nothing real (a, b).' }, course: { about: '', text: '' }, best: 'Best line (a) and (b).', worst: 'Worst line (a) and (b).', made: '', primary: 'a' }) }], stop_reason: 'end_turn', usage: { input_tokens: 4000, output_tokens: 3000, cache_read_input_tokens: 15000 } };
  // The plan before a research: the dev app never reaches the free database (no network), and asks nothing.
  if (params.tools && params.tools.some((t) => t.name === 'give_plan')) {
    const q = String(params.messages[0].content), base = { kind: 'list', members: 'person', category: 'Computer Coders', what_counts: 'People known for writing software.', found_line: '{n} well-known people write code.', rules: [], slices: [], question: '', personal: false, wikidata: [] };
    const plan = /\b25\b|twenty.?five/i.test(q) ? { ...base, members: 'business', category: 'Successful Businesses', what_counts: 'Well-known, successful businesses and brands.', found_line: '{n} well-known businesses have a name that adds up to 25/7.', rules: [{ key: 'name.total', number: 25, ds: false }], slices: ['Tech', 'Food and drink', 'Cars'] }
      // a number no fake name makes: the search stops after its first part and asks (the empty stop)
      : /\b97\b/.test(q) ? { ...base, members: 'business', category: 'Successful Businesses', found_line: '{n} well-known businesses have a name that adds up to 97/7.', rules: [{ key: 'name.total', number: 97, ds: false }], slices: ['Tech', 'Food and drink', 'Cars', 'Banks', 'Shops', 'Airlines'] }
      : /when did/i.test(q) ? { ...base, kind: 'answer' } : /which one/i.test(q) && !/answer to your question/.test(q) ? { ...base, question: 'Do you mean the band or the company?' } : base;
    return { content: [{ type: 'tool_use', id: 'p1', name: 'give_plan', input: plan }], stop_reason: 'tool_use', usage: { input_tokens: 600, output_tokens: 90 } };
  }
  // Names for a question with a number: the app adds them up itself.
  if (params.tools && params.tools.some((t) => t.name === 'give_names')) return { content: [{ type: 'tool_use', id: 'n1', name: 'give_names', input: { more: ['Banks'], names: /Tech/.test(params.messages[0].content) ? ['SpaceX', 'Palantir', 'Amazon', 'Apple', 'Zoom', 'Samsung', 'Microsoft', 'Google', 'Sony'] : /Food/.test(params.messages[0].content) ? ['Red Bull', 'Pepsi', "Nando's", 'Nestlé', 'Coca-Cola'] : ['Toyota', 'Ferrari', 'Tesla'] } }], stop_reason: 'tool_use', usage: { input_tokens: 900, output_tokens: 400 } };
  if (params.tools && params.tools.some((t) => t.name === 'give_answer' && t.input_schema.properties.answer)) { const url = 'https://en.wikipedia.org/wiki/Apple_Inc.'; return { content: [{ type: 'web_search_tool_result', tool_use_id: 'c1', content: [{ type: 'web_search_result', url, title: 'Apple' }] }, { type: 'tool_use', id: 'x1', name: 'give_answer', input: { answer: 'Apple went public on December 12, 1980.', more: ['The first shares cost $22.', 'About 300 employees became millionaires that day.'], sources: [url] } }], stop_reason: 'tool_use', usage: { input_tokens: 4000, output_tokens: 120, server_tool_use: { web_search_requests: 1 } } }; }
  // Check the Dates: every date confirmed on a page, Carmack's corrected by a day.
  if (params.tools && params.tools.some((t) => t.name === 'give_checks')) {
    const refs = [...String(params.messages[0].content).matchAll(/^ref (\d+): ([^,(\n[]+)(?:.*?date given as (\d{4}-\d{2}-\d{2}))?/gm)];
    const url = 'https://en.wikipedia.org/wiki/Check';
    return { content: [
      { type: 'web_search_tool_result', tool_use_id: 'c1', content: [{ type: 'web_search_result', url, title: 'Check' }] },
      { type: 'tool_use', id: 'c2', name: 'give_checks', input: { people: refs.map((m) => ({ ref: +m[1], who: '', date: /Carmack/.test(m[2]) ? '1970-08-21' : m[3] || ({ SpaceX: '2002-03-14', Palantir: '2003-05-06', Amazon: '1994-07-05', Apple: '1976-04-01', Zoom: '2011-04-21', Samsung: '1969-01-13' })[m[2].trim()] || '', date_source: url, birth_name: '', name_source: '' })) } },
    ], stop_reason: 'tool_use', usage: { input_tokens: 5000, output_tokens: 300, server_tool_use: { web_search_requests: refs.length } } };
  }
  // Research a Group: a fake group of coders (one with a changed name, one without a date, some not checked online).
  if (params.tools && params.tools.some((t) => t.name === 'give_group')) {
    const w = (n) => `https://en.wikipedia.org/wiki/${n}`;
    const P = (known_as, birth_name, birth_date, why, page, extra = {}) => ({ kind: 'person', known_as, birth_name, name_now: '', birth_date, who: 'Programmer', why, member_source: page ? w(page) : '', name_source: page ? w(page) : '', date_source: page ? w(page) : '', sure: !!page, ...extra });
    const people = [
      P('Linus Torvalds', 'Linus Benedict Torvalds', '1969-12-28', 'Created Linux', 'Linus_Torvalds'),
      P('Bill Gates', 'William Henry Gates III', '1955-10-28', 'Wrote the first Microsoft BASIC', 'Bill_Gates'),
      P('Mark Zuckerberg', 'Mark Elliot Zuckerberg', '1984-05-14', 'Wrote the first Facebook', 'Mark_Zuckerberg'),
      P('Dennis Ritchie', 'Dennis MacAlistair Ritchie', '1941-09-09', 'Created the C language', 'Dennis_Ritchie'),
      P('Grace Hopper', 'Grace Brewster Murray', '1906-12-09', 'Wrote the first compiler', 'Grace_Hopper', { name_now: 'Grace Brewster Murray Hopper' }),
      P('Guido van Rossum', 'Guido van Rossum', '1956-01-31', 'Created Python', ''),
      P('Ada Lovelace', 'Augusta Ada Byron', '1815-12-10', 'Wrote the first published program', 'Ada_Lovelace'),
      P('John Carmack', 'John D. Carmack II', '1970-08-20', 'Wrote the Doom engine', ''),
      P('Margaret Hamilton', 'Margaret Elaine Heafield', '1936-08-17', 'Led the Apollo flight software', 'Margaret_Hamilton_(software_engineer)'),
      P('Steve Wozniak', 'Stephen Gary Wozniak', '1950-08-11', 'Wrote the Apple I and II software', 'Steve_Wozniak'),
      P('Satoshi Nakamoto', '', '', 'Wrote Bitcoin; the real name and date are not known', 'Satoshi_Nakamoto'),
    ];
    return { content: [
      { type: 'server_tool_use', id: 'srv1', name: 'web_search', input: { query: 'famous programmers list' } },
      { type: 'web_search_tool_result', tool_use_id: 'srv1', content: people.filter((p) => p.member_source).map((p) => ({ type: 'web_search_result', url: p.member_source, title: `${p.known_as} - Wikipedia` })) },
      { type: 'tool_use', id: 'g1', name: 'give_group', input: { category: 'Computer Coders', personal: false, note: '', vault_kinds: ['field:tech'], angles: ['Video Game Makers', 'Women in Tech', 'Coders Outside the US'], people: /ALREADY FOUND/.test(params.messages[0].content) ? [] : people } },
    ], stop_reason: 'tool_use', usage: { input_tokens: 90000, output_tokens: 1800, server_tool_use: { web_search_requests: 6 } } };
  }
  if (params.tools && params.tools.some((t) => t.name === 'give_reading')) {
    const keys = [...String(params.messages[0].content).matchAll(/^- key (\S+):/gm)].map((m) => m[1]);
    return { content: [{ type: 'tool_use', id: 'r1', name: 'give_reading', input: {
      notes: keys.map((key) => ({ key, line: 'The Prince of Heaven: radiant and enthusiastic in balance, self-centered and proud out of it. For computer coders: a drive to shine through what they build.', source: 'Main Combo Guide' })),
    } }], stop_reason: 'tool_use', usage: { input_tokens: 22000, output_tokens: 300 } };
  }
  // Look Up Someone: a fake web search and answer (the dev app never searches the real web).
  if (params.tools && params.tools.some((t) => t.type && t.type.startsWith('web_search'))) {
    // Ask a Question under a search: a fake answer citing a page the fake search returned.
    if (params.tools.length === 1) {
      const url = 'https://www.britannica.com/biography/50-Cent';
      return { content: [
        { type: 'server_tool_use', id: 'srv1', name: 'web_search', input: { query: '50 Cent birth year' } },
        { type: 'web_search_tool_result', tool_use_id: 'srv1', content: [{ type: 'web_search_result', url, title: '50 Cent | Britannica' }] },
        { type: 'text', text: '1975 is right. Britannica and his record label both say July 6, 1975. The 1976 comes from one fan page; no reliable source says it.', citations: [{ type: 'web_search_result_location', url }] },
      ], stop_reason: 'end_turn', usage: { input_tokens: 6000, output_tokens: 120, server_tool_use: { web_search_requests: 1 } } };
    }
    // No birth date on the web (say "pepino"): the social media reader takes over (server/social.js).
    if (/pepino/i.test(String(params.messages[0].content))) {
      const u = 'https://www.youtube.com/@pepino';
      return { content: [{ type: 'web_search_tool_result', tool_use_id: 'srv1', content: [{ type: 'web_search_result', url: u, title: 'Pepino - YouTube' }] },
        { type: 'tool_use', id: 'a1', name: 'give_answer', input: { note: 'No birth date on the web.', people: [{ kind: 'person', match: 'fits', known_as: 'Pepino', birth_name: 'Joseph Pepino Example', name_source: u, birth_date: '', instagram: '', who: 'A YouTuber\'s friend', sure: false, note: '', sources: [u] }] } }],
        stop_reason: 'tool_use', usage: { input_tokens: 9000, output_tokens: 300, server_tool_use: { web_search_requests: 1 } } };
    }
    // Same name, two people (say "james holmes shooter"): the one that fits, and a same-name other folded below.
    if (/holmes/i.test(String(params.messages[0].content))) {
      const u1 = 'https://en.wikipedia.org/wiki/James_Eagan_Holmes', u2 = 'https://en.wikipedia.org/wiki/James_Holmes_(footballer)';
      return { content: [
        { type: 'server_tool_use', id: 'srv1', name: 'web_search', input: { query: 'James Holmes shooter birth' } },
        { type: 'web_search_tool_result', tool_use_id: 'srv1', content: [{ type: 'web_search_result', url: u1, title: 'James Eagan Holmes - Wikipedia' }, { type: 'web_search_result', url: u2, title: 'James Holmes (footballer) - Wikipedia' }] },
        { type: 'tool_use', id: 'a1', name: 'give_answer', input: { note: '', people: [
          { kind: 'person', match: 'same_name', match_why: 'A football player, not a shooter', known_as: 'James Holmes', birth_name: 'James Holmes', birth_date: '1953-11-11', date_what: 'Born', register: '', other_names: [], other_dates: [], who: 'Former football player', sure: true, note: '', sources: [u2] },
          { kind: 'person', match: 'fits', match_why: 'He is the Aurora theater shooter', known_as: 'James Holmes', birth_name: 'James Eagan Holmes', birth_date: '1987-12-13', date_what: 'Born', date_source: u1, name_source: u1, register: '', other_names: [], other_dates: [], who: 'Aurora, Colorado theater shooter', sure: true, note: '', sources: [u1] }] } },
      ], stop_reason: 'tool_use', usage: { input_tokens: 9000, output_tokens: 300, server_tool_use: { web_search_requests: 1 } } };
    }
    // A business (say "apple"): two names and two dates to pick from, as the real search lays them out.
    if (/apple/i.test(String(params.messages[0].content))) {
      const url = 'https://en.wikipedia.org/wiki/Apple_Inc.';
      return { content: [
        { type: 'server_tool_use', id: 'srv1', name: 'web_search', input: { query: 'Apple Inc. date of incorporation' } },
        { type: 'web_search_tool_result', tool_use_id: 'srv1', content: [{ type: 'web_search_result', url, title: 'Apple Inc. - Wikipedia' }] },
        { type: 'tool_use', id: 'a1', name: 'give_answer', input: { note: '', people: [{ kind: 'business', known_as: 'Apple', birth_name: 'Apple Inc.', birth_date: '1977-01-03', date_what: 'Incorporated in California', register: 'California Secretary of State', who: 'American maker of phones and computers',
          other_names: [{ name: 'Apple Computer, Inc.', what: 'Registered name 1977-2007' }], other_dates: [{ date: '1976-04-01', what: 'Founded as a partnership' }, { date: '1976', what: 'Founding year another source gives' }], sure: false, note: 'Founded April 1, 1976; incorporated January 3, 1977.', sources: [url] }] } },
      ], stop_reason: 'tool_use', usage: { input_tokens: 9000, output_tokens: 300, server_tool_use: { web_search_requests: 2 } } };
    }
    const url = 'https://en.wikipedia.org/wiki/50_Cent';
    return { content: [
      { type: 'server_tool_use', id: 'srv1', name: 'web_search', input: { query: '50 Cent birth name' } },
      { type: 'web_search_tool_result', tool_use_id: 'srv1', content: [{ type: 'web_search_result', url, title: '50 Cent - Wikipedia' }] },
      { type: 'tool_use', id: 'a1', name: 'give_answer', input: { note: '', people: [{ known_as: '50 Cent', birth_name: 'Curtis James Jackson III', birth_date: '1975-07-06', who: 'American rapper from Queens, New York', sure: true, note: '', sources: [url] }] } },
    ], stop_reason: 'tool_use', usage: { input_tokens: 9000, output_tokens: 300, server_tool_use: { web_search_requests: 1 } } };
  }
  if (params.tools) {
    const last = params.messages.at(-1);
    if (last.role === 'user' && typeof last.content === 'string') return { content: [{ type: 'tool_use', id: 't1', name: 'rank_charts', input: { by: 'imbalance', limit: 5 } }], stop_reason: 'tool_use', usage: { input_tokens: 3000, output_tokens: 80 } };
    if (last.content[0] && last.content[0].tool_use_id === 't1') { const ids = JSON.parse(last.content[0].content).charts.map((c) => c.id); return { content: [{ type: 'tool_use', id: 't2', name: 'show_charts', input: { ids } }], stop_reason: 'tool_use', usage: { input_tokens: 3200, output_tokens: 60 } }; }
    return { content: [{ type: 'text', text: 'These five carry the most unbalanced numbers in weighty positions: a 16/7 or 12/3 in a center, or an 18/9 on the name line.' }], stop_reason: 'end_turn', usage: { input_tokens: 3400, output_tokens: 90 } };
  }
  const all = [].concat(params.messages[0].content).map((b) => (typeof b === 'string' ? b : b.text)).join('\n');
  const q = /THE QUESTION\n([^\n]+)/.exec(all);
  if (!q && /Length: 120 to 250 words/.test(all)) return { content: [{ type: 'text', text: '- Nexus 16/7: the Heavenly Prince carrying the Awakening Soul [Chart Notes].\n- 16/7 mind center: fear and overthinking [Name Numeroscope Guide].\n- 12/3 love aura: misunderstandings at home [Name Chart Auras].\nA radiant leader whose mind must learn to trust itself.' }], stop_reason: 'end_turn', usage: { input_tokens: 2000, output_tokens: 300, cache_read_input_tokens: 40000 } };
  return { content: [{ type: 'text', text: q ? `About "${q[1]}": the 16/7 in the mind center is the fear reflex of the 7; next to the 19/1 day it shows as a brilliant mind that doubts itself in public [Name Numeroscope Guide].` : FAKE_READING }], stop_reason: 'end_turn', usage };
} } }));

const app = createApp(db, { log: (m) => console.log(m) });
const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Dev Chart Vault (throwaway data in ${tmp}) at http://127.0.0.1:${port}`);
  console.log(`Sign-in link: http://127.0.0.1:${port}/?t=dev`);
});
const cleanup = () => { server.close(); try { db.close(); } catch {} fs.rmSync(tmp, { recursive: true, force: true }); process.exit(0); };
process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
void config;
