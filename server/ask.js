// "Ask the vault": a question in plain words ("five charts most influenced by 8", "who has 16 in a center
// and a 1 life path", "the five worst charts") answered by Claude Haiku 5.5 with tools that run the app's
// own searches (server/queries.js, server/positions.js, server/facts.js). The model never sees the whole
// database: it asks the tools and gets back ids, names and numbers. The answer carries the ids to show.
import { callModel, textOf, AiError, estimate, MODELS } from './ai.js';
import { CHARTS, POSITIONS, positionCounts, getInputs, valuesFor } from './positions.js';
import { listImages } from './queries.js';
import { rankCharts } from './facts.js';
import { sharesOf } from './group.js';
import { markLabel, parseWho, FIELDS, FLAGS } from './people.js';

const MAX_QUESTION = 400;

const CATALOG = CHARTS.map((c) => `${c.key} (${c.label}): ${POSITIONS.filter((p) => p.chart === c.key && !p.hidden).map((p) => `${p.key} = ${p.label}`).join('; ')}`).join('\n');

// How hard a question is worked on (owner 2026-12-07): picked per question on the screen, remembered on the phone.
// Quick is the old way (about a cent). Deep and Deepest think harder, may search longer and answer in full. The
// prices are the measured Quick question (3 to 8 turns, 13k to 57k tokens in) at each model's rate.
export const ASK_LEVELS = {
  quick: { kind: 'ask', label: 'Quick', effort: 'low', turns: 10, max_tokens: 2000, about: 'About 1 Cent', full: false },
  deep: { kind: 'ask_deep', label: 'Deep', effort: 'medium', turns: 14, max_tokens: 6000, about: '10 to 30 Cents', full: true },
  deepest: { kind: 'ask_deepest', label: 'Deepest', effort: 'high', turns: 16, max_tokens: 8000, about: '25 to 75 Cents', full: true },
};
export const askLevels = () => Object.entries(ASK_LEVELS).map(([key, l]) => ({ key, label: l.label, model: MODELS[l.kind].label.replace(/^Claude /, ''), about: l.about }));
const FULL = `\nThis is a DEEP question: the owner chose a stronger model. Search as widely as the question needs (several positions, several groups, compare them) and check your counts with the tools. The ANSWER keeps the same short shape.`;
const SYSTEM = `You answer questions about a private collection of numerology charts (Chaldean five-chart numeroscopes). You have tools that search the collection; use them, never guess numbers or names. A compound number like 15/6 has sum 15 and digit sum 6; a one-digit number means a digit sum. "Center" means the mind center (heart) or the emotion center (solar); "LP" is the life path; "LE" the life expression; "worst" or "most unbalanced" means rank_charts by imbalance (the rule-based score: unbalanced numbers 11, 12, 16, 18 and the compromises of each position, weighted by how much the position counts); "most influenced by N" means rank_charts by influence with that number.
Charts and positions (chart key, then position keys):
${CATALOG}
Use the chart and position KEYS exactly as listed; a tool tells you when a key is wrong. "52 over 7" or "52/7" is the compound 52: number 52, ds false. A question about what a group of charts has in common, shares, or its theme: call what_they_share for that group and answer only from what it returns (the numbers the group shares more than the other charts do, and the kinds of people in it); never add a meaning of a number from your own knowledge. A question about a birth date ("born on the 17th", "born in May", "born in 1971", "born 17 September"): call find_by_birth once with the parts named; it filters the whole collection.
A kind of person ("musicians", "criminals", "businesses"): call find_by_kind, with the number when the question names one too. A number with NO spot named ("who bear the number 51", "51/6 in any way", "a 16 somewhere"): chart "*" and position "*", never a spot the owner did not name. Assassinated, murdered or killed people = flag:murdered. "A name of 25" is the WHOLE name added up: position big of the name chart (two or more words) or first (a one-word name); look at both. The collection holds mostly people; judge from the names which charts are a company or a brand.
Show ONLY charts that fit EVERYTHING the question asks. When none does, show nothing and say so in the one sentence: never offer other charts, another group or another question instead.
Work in as few tool calls as you can. When you have the charts to show, call show_charts with their ids (at most 30), then answer. THE ANSWER'S SHAPE (the owner reads it in two seconds): line 1 = ONE sentence, at most 25 words, that answers the question. After it, only when they add something the question asked for, at most three lines, each starting with "- " and under 15 words. Never a paragraph, never a heading, never what you cannot do, never how you searched. Plain American English, people by the name the tools returned, numbers like 15/6. Never make up a chart.`;

const TOOLS = [
  { name: 'find_charts', description: 'Charts holding a number in a position. chart "*" = any chart; position "*" = any position of that chart. ds true matches the digit sum instead of the exact compound number. Returns ids, names and how many matched.',
    input_schema: { type: 'object', properties: { chart: { type: 'string' }, position: { type: 'string' }, number: { type: 'integer' }, ds: { type: 'boolean' }, limit: { type: 'integer' } }, required: ['number'], additionalProperties: false }, strict: true },
  { name: 'count_by_position', description: 'How many charts hold a number in each position of each chart (a quick overview before find_charts).',
    input_schema: { type: 'object', properties: { number: { type: 'integer' }, ds: { type: 'boolean' } }, required: ['number'], additionalProperties: false }, strict: true },
  { name: 'rank_charts', description: 'Rank charts by a rule-based score. by "imbalance" (worst first when order is desc) or "influence" of a number (needs number: a digit 1-9 or a compound 10-99). Returns ids, names, score and why.',
    input_schema: { type: 'object', properties: { by: { type: 'string', enum: ['imbalance', 'influence'] }, number: { type: 'integer' }, order: { type: 'string', enum: ['desc', 'asc'] }, limit: { type: 'integer' } }, required: ['by'], additionalProperties: false }, strict: true },
  { name: 'chart_numbers', description: 'Every number of every position of one chart, by id, with the typed name and date.',
    input_schema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'], additionalProperties: false }, strict: true },
  { name: 'find_people', description: 'Charts whose name matches a word (word-start match on the name under the thumbnail).',
    input_schema: { type: 'object', properties: { name: { type: 'string' }, limit: { type: 'integer' } }, required: ['name'], additionalProperties: false }, strict: true },
  { name: 'what_they_share', description: 'What a group of charts has in common, measured against every other chart: the numbers and positions the group holds more often than the others (with how many in the group and how many elsewhere), themes, and the kinds of people in it. Give the group as a number in a position (chart, position, number, ds: the same as find_charts) or as ids. Returns the group\'s ids too.',
    input_schema: { type: 'object', properties: { chart: { type: 'string' }, position: { type: 'string' }, number: { type: 'integer' }, ds: { type: 'boolean' }, ids: { type: 'array', items: { type: 'integer' } } }, required: [], additionalProperties: false } },
  { name: 'find_by_birth', description: 'Charts whose typed birth date has the given day, month and/or year (give any of them; month 1-12). Filters the whole collection. Returns how many matched and the charts with name and born (day.month.year).',
    input_schema: { type: 'object', properties: { day: { type: 'integer' }, month: { type: 'integer' }, year: { type: 'integer' }, limit: { type: 'integer' } }, required: [], additionalProperties: false } },
  { name: 'find_by_kind', description: `Charts of one kind of person, and with number (chart, position, ds as in find_charts) only those that also hold it. kind is one of: ${[...Object.entries(FIELDS).map(([k, v]) => `field:${k} (${v})`), ...Object.entries(FLAGS).map(([k, v]) => `flag:${k} (${v})`)].join(', ')}.`,
    input_schema: { type: 'object', properties: { kind: { type: 'string' }, chart: { type: 'string' }, position: { type: 'string' }, number: { type: 'integer' }, ds: { type: 'boolean' }, limit: { type: 'integer' } }, required: ['kind'], additionalProperties: false } },
  { name: 'show_charts', description: 'The charts to show the owner as the answer, in order. Call once, right before the final answer.',
    input_schema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'integer' } } }, required: ['ids'], additionalProperties: false }, strict: true },
];

// The chart and position a tool call names. The model sometimes writes the label ("Big life expression") or a
// made-up key ("bigLifeExpression") instead of the key ("big"); an unknown key used to match nothing and read as
// "no charts" (owner 2026-12-07: 18 charts hold the name chart's big life expression 52/7, the answer said none).
// A label is taken for its key; anything else is refused with the keys to use, so the model tries again.
const norm = (s) => String(s ?? '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, '');
const SEARCHABLE = POSITIONS.filter((p) => !p.hidden || p.pick);
export function resolveSpot(chartIn, positionIn) {
  const c = norm(chartIn);
  let chart = '*';
  if (c && chartIn !== '*') {
    const found = CHARTS.find((x) => norm(x.key) === c || norm(x.label) === c || norm(x.label) === c + 'chart');
    if (!found) return { error: `No chart "${chartIn}". The chart keys are: ${CHARTS.map((x) => x.key).join(', ')} (or "*" for any chart).` };
    chart = found.key;
  }
  const p = norm(positionIn);
  if (!p || positionIn === '*') return { chart, position: '*' };
  const pool = SEARCHABLE.filter((x) => chart === '*' || x.chart === chart);
  const hit = pool.find((x) => norm(x.key) === p) || pool.find((x) => norm(x.label) === p) || pool.find((x) => String(x.label).toLowerCase().replace(/[^a-z0-9]+/g, '') === String(positionIn).toLowerCase().replace(/[^a-z0-9]+/g, ''));
  if (!hit) return { error: `No position "${positionIn}"${chart === '*' ? '' : ` in the ${chart} chart`}. Use one of these keys: ${[...new Map(pool.map((x) => [x.key, x.label])).entries()].map(([k, l]) => `${k} = ${l}`).join('; ')}.` };
  return { chart, position: hit.key };
}
// One condition from a tool's input, or { error }. A digit sum is one digit: "ds true" with 52 means the exact 52.
function conditionOf(input) {
  if (!Number.isInteger(input.number)) return { error: 'number must be a whole number, like 52 for 52/7' };
  const spot = resolveSpot(input.chart, input.position);
  if (spot.error) return spot;
  return { chart: spot.chart, position: spot.position, number: input.number, ds: !!input.ds && input.number < 10 };
}
// The kinds of people in a group (server/people.js marks), each with how many people of the whole vault are that.
function kindsOf(db, ids) {
  if (!ids.length) return [];
  const marks = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT m.type, m.value, count(DISTINCT m.person_id) n FROM person_marks m JOIN person_charts c ON c.person_id = m.person_id
    WHERE c.image_id IN (${marks}) AND m.type IN ('field', 'flag', 'death') GROUP BY m.type, m.value HAVING n >= 2 ORDER BY n DESC LIMIT 12`).all(...ids);
  const all = db.prepare('SELECT count(DISTINCT m.person_id) n FROM person_marks m JOIN person_charts c ON c.person_id = m.person_id WHERE m.type = ? AND m.value = ?');
  return rows.map((r) => ({ kind: markLabel(r.type, r.value), in_group: r.n, in_whole_vault: all.get(r.type, r.value).n }));
}
function whatTheyShare(db, input) {
  let ids = (input.ids || []).filter((n) => Number.isInteger(n)).slice(0, 500);
  if (!ids.length) {
    const cond = conditionOf(input);
    if (cond.error) return cond;
    ids = listImages(db, { positions: [cond], limit: 500 }).items.map((r) => r.id);
  }
  if (!ids.length) return { charts: 0, note: 'No chart is in this group.' };
  const s = sharesOf(db, { ids, limit: 8, anywhereLimit: 6 });
  const item = (i) => `${i.name} ${i.number}: ${i.in_group} of ${i.group_of} in the group, ${i.in_rest} of ${i.rest_of} of the other people`;
  const names = (list) => (list || []).slice(0, 8).map((c) => c.title);
  return {
    charts: ids.length, ids: ids.slice(0, 30), people_in_group: s.size, other_people: s.rest,
    note: s.size < 3 ? 'Fewer than 3 people: too few to say what they share.' : undefined,
    themes: s.themes.map((t) => ({ theme: t.title, strength: t.strength, people: t.people, positions: t.items.map(item) })),
    shared_positions: s.cards.map((c) => ({ strength: c.strength, what: c.items.map(item), who: names(c.charts) })),
    numbers_anywhere: s.anywhere.map((a) => ({ number: a.number, strength: a.strength, in_group: `${a.in_group} of ${a.group_of}`, others: `${a.in_rest} of ${a.rest_of}` })),
    kinds_of_people: kindsOf(db, ids),
  };
}

function brief(db, rows) {
  return rows.map((r) => ({ id: r.id, name: r.title || r.filename, born: (({ day, month, year } = {}) => (day && month && year ? `${day}.${month}.${year}` : null))(getInputs(db, r.id) || {}) }));
}
// Born on a day, in a month or a year (owner 2026-12-16: "born on the 17th" had no tool, the model paged through
// 797 charts by name and gave up). One query over chart_inputs, the typed birth date.
export function findByBirth(db, input) {
  const parts = ['day', 'month', 'year'].filter((k) => Number.isInteger(input[k]));
  if (!parts.length) return { error: 'give a day, a month or a year' };
  const rows = db.prepare(`SELECT i.id, i.title, i.filename FROM images i JOIN chart_inputs c ON c.image_id = i.id
    WHERE i.kind = 'chart' AND ${parts.map((k) => `c.${k} = ?`).join(' AND ')} ORDER BY lower(coalesce(i.title, i.filename))`).all(...parts.map((k) => input[k]));
  return { matched: rows.length, charts: brief(db, rows.slice(0, Math.min(input.limit || 50, 50))) };
}
// A tool call the model wrote as words on the last turn ('show_charts({"ids":[1,2]})', owner 2026-12-16): the ids are
// taken as shown and the call is cut out of the answer, never shown to the owner.
const WRITTEN_SHOW = /show_charts\s*\(\s*(\{[\s\S]*?\})\s*\)/;
export function takeWrittenShow(text) {
  const m = WRITTEN_SHOW.exec(text || '');
  if (!m) return { text, ids: null };
  let ids = null;
  try { ids = (JSON.parse(m[1]).ids || []).filter((n) => Number.isInteger(n)).slice(0, 30); } catch { /* not JSON: just cut it */ }
  return { text: text.replace(m[0], '').replace(/\n{3,}/g, '\n\n').trim(), ids };
}
function runTool(db, name, input, shown) {
  switch (name) {
    case 'find_charts': {
      const cond = conditionOf(input);
      if (cond.error) return cond;
      const r = listImages(db, { positions: [cond], limit: Math.min(input.limit || 20, 50) });
      return { matched: r.total, chart: cond.chart, position: cond.position, charts: brief(db, r.items) };
    }
    case 'what_they_share': return whatTheyShare(db, input);
    case 'count_by_position': return positionCounts(db, { number: input.number, ds: !!input.ds });
    case 'rank_charts': {
      if (input.by === 'influence' && !input.number) return { error: 'influence needs a number' };
      const ranked = rankCharts(db, { by: input.by, number: input.number || null, order: input.order || 'desc', limit: Math.min(input.limit || 5, 30) });
      const ids = ranked.map((r) => r.id);
      const rows = ids.length ? listImages(db, { ids, limit: 50 }).items : [];
      const byId = new Map(rows.map((r) => [r.id, r]));
      return { charts: ranked.map((r) => ({ ...brief(db, [byId.get(r.id) || { id: r.id, filename: `#${r.id}` }])[0], score: r.score, why: r.why })) };
    }
    case 'chart_numbers': {
      const inp = getInputs(db, input.id);
      if (!inp) return { error: 'no numbers for this chart' };
      const img = listImages(db, { ids: [input.id], limit: 1 }).items[0];
      return { name: img ? img.title || img.filename : `#${input.id}`, typed: inp, charts: valuesFor(db, input.id).map((c) => ({ chart: c.label, values: c.values.map((v) => `${v.label}${v.n ? ' ' + (v.n + 1) : ''} ${v.sum < 10 ? v.sum : v.text}`) })) };
    }
    case 'find_by_birth': return findByBirth(db, input);
    case 'find_by_kind': {
      const who = parseWho([input.kind]);
      if (!who.length) return { error: 'no such kind: use one from the list, like field:music' };
      const cond = input.number ? conditionOf(input) : null;
      if (cond && cond.error) return cond;
      const r = listImages(db, { who, positions: cond ? [cond] : [], limit: Math.min(input.limit || 30, 50) });
      return { matched: r.total, kind: who[0].label, charts: brief(db, r.items) };
    }
    case 'find_people': {
      const r = listImages(db, { name: String(input.name || '').slice(0, 80), limit: Math.min(input.limit || 20, 50) });
      return { matched: r.total, charts: brief(db, r.items) };
    }
    case 'show_charts': {
      const ids = (input.ids || []).filter((n) => Number.isInteger(n)).slice(0, 30);
      shown.splice(0, shown.length, ...ids);
      return { ok: true, shown: ids.length };
    }
    default: return { error: `unknown tool ${name}` };
  }
}

export async function askVault(db, question, level = 'quick') {
  const q = String(question || '').trim().replace(/\s+/g, ' ');
  if (!q) throw new AiError('Type a question first.');
  if (q.length > MAX_QUESTION) throw new AiError(`Keep the question under ${MAX_QUESTION} characters.`);
  const L = ASK_LEVELS[level] || ASK_LEVELS.quick;
  const system = L.full ? SYSTEM + FULL : SYSTEM;
  const messages = [{ role: 'user', content: q }];
  const shown = [];
  let usd = 0, seconds = 0, turns = 0, text = '';
  const est = estimate(L.kind, { inputChars: SYSTEM.length + 4000, outputTokens: 800 }) * 3;
  while (turns < L.turns) {
    turns++;
    // The last turn may not search again: it answers with what the tools already found.
    const r = await callModel(L.kind, { max_tokens: L.max_tokens, output_config: { effort: L.effort }, system, tools: TOOLS, ...(turns === L.turns ? { tool_choice: { type: 'none' } } : {}), messages }, { estimateUsd: turns === 1 ? est : 0, what: `ask turn ${turns}` });
    usd += r.usd; seconds += r.seconds;
    const msg = r.message;
    if (msg.stop_reason === 'refusal') throw new AiError('The AI declined to answer this question.');
    const uses = (msg.content || []).filter((b) => b.type === 'tool_use');
    text = textOf(msg) || text;
    if (msg.stop_reason !== 'tool_use' || !uses.length) break;
    messages.push({ role: 'assistant', content: msg.content });
    messages.push({ role: 'user', content: uses.map((u) => {
      let out;
      try { out = runTool(db, u.name, u.input || {}, shown); } catch (err) { out = { error: String(err && err.message || err) }; }
      return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out).slice(0, 20000) };
    }) });
  }
  const written = takeWrittenShow(text);
  text = written.text;
  if (written.ids && written.ids.length && !shown.length) shown.push(...written.ids);
  if (!text) text = shown.length ? `${shown.length} chart${shown.length === 1 ? '' : 's'} found.` : 'No answer came back. Try asking another way.';
  const items = shown.length ? listImages(db, { ids: shown, limit: 50 }).items : [];
  const order = new Map(shown.map((id, i) => [id, i]));
  items.sort((a, b) => order.get(a.id) - order.get(b.id));
  return { question: q, answer: text, ids: shown, items, usd: Math.round(usd * 10000) / 10000, seconds, turns };
}
export const ASK_TOOLS = TOOLS;

// ---- Kept questions (owner 2026-12-07: an answer that failed, or a screen left while it was thinking, was gone
// with "no way to go back to that question"). Every question is a row in `asks` (migration 13) from the moment it is
// sent: running, then done (the answer and the chart ids) or failed (the reason, in the screen's words). The answer
// is written by the server whether or not the screen is still open; the screen only reads the row.
let running = 0;
export const asksRunning = () => running;

export function startAsk(db, question, { build = null, log = () => {}, level = 'quick', researchId = null } = {}) {
  if (!ASK_LEVELS[level]) level = 'quick';
  const q = String(question || '').trim().replace(/\s+/g, ' ');
  if (!q) throw new AiError('Type a question first.');
  if (q.length > MAX_QUESTION) throw new AiError(`Keep the question under ${MAX_QUESTION} characters.`);
  const id = Number(db.prepare("INSERT INTO asks (question, status, build, level, research_id) VALUES (?, 'running', ?, ?, ?)").run(q, build, level, Number.isInteger(researchId) ? researchId : null).lastInsertRowid);
  running++;
  askVault(db, q, level).then((r) => {
    db.prepare("UPDATE asks SET status = 'done', answer = ?, ids = ?, usd = ?, seconds = ?, turns = ? WHERE id = ?").run(r.answer, JSON.stringify(r.ids), r.usd, r.seconds, r.turns, id);
    log(`ask #${id} (${level}): ${r.ids.length} charts, ${r.turns} turns, $${r.usd}`);
  }).catch((err) => {
    const why = err instanceof AiError ? err.message : `Something went wrong inside the app while answering: ${String(err && err.message || err).slice(0, 200)}`;
    try { db.prepare("UPDATE asks SET status = 'failed', error = ? WHERE id = ?").run(why, id); } catch { /* the database is closing */ }
    log(`ask #${id} failed: ${why}`);
  }).finally(() => { running--; });
  return getAsk(db, id);
}
const idsOf = (row) => { try { return JSON.parse(row.ids || '[]').filter((n) => Number.isInteger(n)); } catch { return []; } };
export function getAsk(db, id) {
  const row = db.prepare('SELECT * FROM asks WHERE id = ?').get(Number(id));
  if (!row) return null;
  const ids = idsOf(row);
  const items = ids.length ? listImages(db, { ids, limit: 50 }).items : [];
  const order = new Map(ids.map((x, i) => [x, i]));
  items.sort((a, b) => order.get(a.id) - order.get(b.id));
  return { id: row.id, question: row.question, status: row.status, level: ASK_LEVELS[row.level] ? row.level : 'quick', level_label: (ASK_LEVELS[row.level] || ASK_LEVELS.quick).label, answer: row.answer || '', error: row.error || '', research_id: row.research_id || null, ids, items, usd: row.usd || 0, seconds: row.seconds || 0, turns: row.turns || 0, created_at: row.created_at };
}
// The questions asked of the vault alone. The Ask screen lists every question, wherever it looked: server/questions.js.
export function listAsks(db, limit = 60) {
  return db.prepare('SELECT id, question, status, answer, error, ids, created_at FROM asks WHERE research_id IS NULL ORDER BY id DESC LIMIT ?').all(limit)
    .map((r) => ({ id: r.id, question: r.question, status: r.status, charts: idsOf(r).length, created_at: r.created_at }));
}
export const deleteAsk = (db, id) => db.prepare('DELETE FROM asks WHERE id = ?').run(Number(id)).changes > 0;
// At startup: a question that was being answered when the app restarted can never finish; say so on its row.
export function recoverAsks(db) {
  return db.prepare("UPDATE asks SET status = 'failed', error = 'The app restarted while this was being answered. Tap Ask Again.' WHERE status = 'running'").run().changes;
}
export function askReport(db) {
  const c = db.prepare("SELECT count(*) n, sum(status = 'failed') failed, round(sum(usd), 4) usd FROM asks").get();
  const out = [`ASK THE VAULT: ${running} running now · ${c.n} kept (Past Questions), ${c.failed || 0} failed, $${c.usd || 0} all time`];
  for (const r of db.prepare('SELECT id, question, status, level, error, ids, turns, usd, created_at FROM asks ORDER BY id DESC LIMIT 5').all()) out.push(`  #${r.id} ${r.created_at} ${r.level || 'quick'} ${r.status} "${r.question.slice(0, 90)}"${r.status === 'done' ? ` → ${idsOf(r).length} charts, ${r.turns} turns, $${r.usd}` : r.error ? ` → ${r.error}` : ''}`);
  return out;
}
