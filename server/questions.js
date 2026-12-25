// Ask (owner 2026-12-23, layout A of .brain/mockups/ask-anything-sheet.html): "I want to be able to look anything up or like
// ask any sort of question. And you have access to my vault and the internet". ONE box, one list of past questions, one
// answer screen, whatever was asked and wherever it looked:
//   My Vault  = a row in `asks` (server/ask.js)              key a<id>
//   Internet  = a row in `research` (server/research.js)     key r<id>
//   Both      = an `asks` row linked to a `research` row     key a<id>
// The same words asked again open the saved answer, free. Only Search Again (fresh) pays a second time.
import { AiError } from './ai.js';
import { startAsk, getAsk, deleteAsk, ASK_LEVELS } from './ask.js';
import { startResearch, getResearch, findResearch, deleteResearch, researchRules } from './research.js';
import { fitOf } from './rules.js';
import { listImages } from './queries.js';
import { parseWho } from './people.js';

export const PLACES = { vault: 'My Vault', internet: 'Internet', both: 'Both' };
const MAX = 400;
const same = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function startQuestion(db, { question, place = 'vault', level = 'quick', fresh = false } = {}, { build = null, log = () => {} } = {}) {
  const q = String(question || '').trim().replace(/\s+/g, ' ');
  if (!q) throw new AiError('Type a question first.');
  if (q.length > MAX) throw new AiError(`Keep the question under ${MAX} characters.`);
  if (!PLACES[place]) place = 'vault';
  if (!ASK_LEVELS[level]) level = 'quick';
  if (place === 'internet') {
    const have = fresh ? null : findResearch(db, q);
    return { key: `r${have || startResearch(db, q, { build, log, level })}`, existing: !!have };
  }
  if (!fresh) {
    const kept = db.prepare(`SELECT a.id, a.question FROM asks a WHERE a.status IN ('done', 'running') AND ${place === 'both' ? 'a.research_id IN (SELECT id FROM research)' : 'a.research_id IS NULL'} ORDER BY a.id DESC`).all().find((r) => same(r.question) === same(q));
    if (kept) return { key: `a${kept.id}`, existing: true };
  }
  if (place === 'vault') return { key: `a${startAsk(db, q, { build, log, level }).id}`, existing: false };
  // Both: the vault question and the internet search start together. The same words already searched online are reused.
  const rid = (fresh ? null : findResearch(db, q)) || startResearch(db, q, { build, log, level });
  return { key: `a${startAsk(db, q, { build, log, level, researchId: rid }).id}`, existing: false };
}

// 'nothing' = it stopped by itself because a paid step found nothing (research.js `empty`): its own words in the list.
const rstatus = (s, empty) => (s === 'checking' ? 'running' : s === 'paused' && empty ? 'nothing' : s || 'done');
// Every question, newest first, as the rows of Past Questions. A search that belongs to a Both question is not listed twice.
export function listQuestions(db, limit = 300) {
  const online = "json_array_length(json_extract(r.result, '$.people')) - coalesce(json_array_length(json_extract(r.off, '$.p')), 0)";
  const asks = db.prepare(`SELECT a.id, a.question, a.status, a.ids, a.created_at, a.research_id, json_extract(r.result, '$.status') rstatus, json_extract(r.result, '$.empty') empty, json_extract(r.result, '$.mode') mode, ${online} found
    FROM asks a LEFT JOIN research r ON r.id = a.research_id ORDER BY a.id DESC LIMIT ?`).all(limit).map((a) => {
    const both = a.research_id !== null, r = both ? rstatus(a.rstatus, a.empty) : '';
    let charts = 0; try { const full = getAsk(db, a.id); charts = full ? vaultHalf(db, full, a.research_id).items.length : 0; } catch { /* none */ }
    return { key: `a${a.id}`, place: both ? 'both' : 'vault', question: a.question, charts: charts + (both ? a.found || 0 : 0),
      status: a.status === 'running' || r === 'running' ? 'running' : ['asking', 'paused', 'nothing', 'interrupted'].includes(r) ? r : a.status, created_at: a.created_at };
  });
  const rows = db.prepare(`SELECT r.id, r.query, r.created_at, json_extract(r.result, '$.status') rstatus, json_extract(r.result, '$.empty') empty, json_extract(r.result, '$.mode') mode, ${online} found
    FROM research r WHERE r.id NOT IN (SELECT research_id FROM asks WHERE research_id IS NOT NULL) ORDER BY r.id DESC LIMIT ?`).all(limit)
    .map((r) => ({ key: `r${r.id}`, place: 'internet', question: r.query, charts: r.mode === 'answer' ? null : r.found || 0, status: rstatus(r.rstatus, r.empty), created_at: r.created_at }));
  return [...asks, ...rows].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, limit);
}

// A long answer written before answers were kept short: its first sentence is the answer, the rest waits behind a tap.
export function splitAnswer(text) {
  const t = String(text || '').replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
  const lines = t.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  if (!lines.length) return { line: '', more: [] };
  const m = /^(.{15,}?[.!?])\s+(?=[A-Z0-9"“])/.exec(lines[0]);
  const line = m && lines[0].length > 160 ? m[1] : lines[0];
  const rest = m && lines[0].length > 160 ? [lines[0].slice(m[0].length).trim()] : [];
  return { line, more: [...rest, ...lines.slice(1)].map((x) => x.replace(/^[-•*]\s+/, '')) };
}
const n = (x) => x.toLocaleString('en-US');
// What the internet half answers, in one line. The count is the app's own, never the model's.
export function onlineAnswer(g) {
  if (g.says) return { line: g.says.line, more: g.says.more, sources: g.says.sources };
  const trouble = g.trouble ? [g.trouble] : [];
  const on = g.people.filter((p) => p.on), saved = on.filter((p) => p.vault).length;
  if (!on.length) {
    if (g.status !== 'done') return { line: '', more: [] };
    return { line: g.tested ? `None of the ${n(g.tested)} names the app added up fits.` : g.stop || 'Nobody was found.', more: trouble };
  }
  const line = g.found_line && on.length > 1 ? g.found_line.replace('{n}', n(on.length)) : `${n(on.length)} Found: ${g.category}`;
  return { line, more: [`${saved ? `${n(saved)} ${saved === 1 ? 'is' : 'are'} already in your vault.` : 'None are in your vault yet.'}${g.tested ? ` The app added up ${n(g.tested)} names itself.` : ''}`, ...trouble] };
}

// Only what pertains to the question (owner 2026-12-23: a question about businesses named 25 showed eleven PEOPLE of the
// vault with a 25 life expression: "make sure unnecessary shit doesn't come up that doesn't pertain to my question").
// - A number in a Both question: the app tests the vault itself with the same rules as the internet half. A business
//   question looks only at the charts the vault knows as a business. What the AI picked is never shown unchecked.
// - An answer that says nothing was found shows no charts, wherever it looked.
const NOTHING = /^(i (couldn'?t|could not|can'?t|cannot|didn'?t|did not) find|no |none |nothing |there (is|are) no)/i;
const isoOf = (i) => (i && i.day && i.month && i.year ? `${i.year}-${String(i.month).padStart(2, '0')}-${String(i.day).padStart(2, '0')}` : '');
function vaultHalf(db, ask, rid) {
  const said = splitAnswer(ask.answer);
  const plain = { status: ask.status, error: ask.error, ...said, items: NOTHING.test(said.line) ? [] : ask.items };
  const rule = rid ? researchRules(db, rid) : null;
  if (!rule) return plain;
  if (!rule.planned) return { ...plain, status: 'running', items: [] }; // not known yet whether a number is asked for
  if (!rule.rules.length) return plain;
  if (!rule.business && ask.status !== 'done') return { ...plain, items: [] };
  const pool = rule.business ? listImages(db, { who: parseWho(['field:business']), limit: 500 }).items : ask.items;
  const items = pool.filter((i) => i.inputs && i.inputs.name && fitOf(rule.rules, i.inputs.name, isoOf(i.inputs))).slice(0, 50);
  const what = rule.business ? 'business' : 'chart';
  return { status: 'done', error: '', line: items.length ? `${items.length} ${items.length === 1 ? what : `${what}${rule.business ? 'es' : 's'}`} in your vault ${items.length === 1 ? 'fits' : 'fit'}.` : `No ${what} in your vault fits.`, more: [], items };
}

export function getQuestion(db, key) {
  const m = /^([ar])(\d+)$/.exec(String(key || ''));
  if (!m) return null;
  const ask = m[1] === 'a' ? getAsk(db, m[2]) : null;
  if (m[1] === 'a' && !ask) return null;
  const rid = ask ? ask.research_id : Number(m[2]);
  const g = rid ? getResearch(db, rid) : null;
  if (!ask && !g) return null;
  const place = !ask ? 'internet' : rid ? 'both' : 'vault';
  return { key: m[0], place, place_label: PLACES[place], question: ask ? ask.question : g.query, at: ask ? ask.created_at : g.at,
    level_label: (ASK_LEVELS[ask ? ask.level : g.level] || ASK_LEVELS.quick).label, usd: (ask ? ask.usd : 0) + (g ? g.usd : 0),
    vault: ask ? vaultHalf(db, ask, rid) : null,
    online: g ? { ...g, ...onlineAnswer(g) } : null, online_gone: !!rid && !g };
}
// Where a search lives on the Ask screen: under its Both question when it has one.
export function keyOfResearch(db, id) {
  const a = db.prepare('SELECT id FROM asks WHERE research_id = ? ORDER BY id DESC LIMIT 1').get(id);
  return a ? `a${a.id}` : `r${id}`;
}
// Removing a Both question takes its internet search with it (unless another question uses it), so it never comes back
// as a row of its own.
export function deleteQuestion(db, key) {
  const m = /^([ar])(\d+)$/.exec(String(key || ''));
  if (!m) return false;
  if (m[1] === 'r') return deleteResearch(db, Number(m[2]));
  const ask = db.prepare('SELECT research_id FROM asks WHERE id = ?').get(Number(m[2]));
  const ok = deleteAsk(db, m[2]);
  if (ok && ask.research_id && !db.prepare('SELECT 1 FROM asks WHERE research_id = ?').get(ask.research_id)) deleteResearch(db, ask.research_id);
  return ok;
}
