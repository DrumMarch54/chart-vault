// The one door to the paid AI (Anthropic). Everything that spends money goes through `callModel` here:
//   - the key, the monthly cap and the spend live in ONE store, data/ai.json. The key never leaves the
//     server: `aiSettings()` says set / not set and the last 4 characters only, and `redact()` blanks it
//     from any text on its way out (snapshot, logs, errors).
//   - every call is recorded (model, tokens, dollars, ok / FAILED, the error verbatim), the last 20 kept
//     in memory for the snapshot, and the dollars are added to this month's spend.
//   - `canSpend()` refuses at the cap and says why; `spendState()` carries the warning for the screens
//     (near = 80 % of the cap or more, over = at the cap). No silent dollar.
// Prices (USD per million tokens, Anthropic list prices 2026-10): the model and the price travel together
// so a wrong price is one line to fix.
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { redactionWords } from './auth.js';

// Haiku 5.5 costs five times as much for a prompt over 100,000 tokens. A web search's turns come back as one sum, so a sum
// over the line is booked at the dearer price: the spend may read a little high, never low.
const HAIKU_LONG = { over: 100_000, input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 };
export const MODELS = {
  reading: { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  ask: { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125, long: HAIKU_LONG },
  // Ask the Vault's bigger models, picked per question on its screen (owner 2026-12-07: "I may want to do something big").
  ask_deep: { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  ask_deepest: { id: 'claude-fable-5-2', label: 'Claude Fable 5.2', input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
  lookup: { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125, long: HAIKU_LONG },
  // Combination cards written in the app (owner 2026-11-27: "we'll want to use Fable on medium effort"; the Opus
  // test cards read weaker). Fable 5.2 list price: $8 in, $40 out, cache reads $0.20, 5-minute cache writes 1.25x.
  // Owner 2026-12-05 ("we definitely want to do Gemini ... high effort"), after a side-by-side test against Fable on the same
  // v1.1 instructions: Gemini 4 Neon, thinking level high. Asked through KIE.ai first (cheaper, often down), then Google's
  // own Gemini API (the owner's Google Cloud credits) when KIE fails. Both speak the OpenAI chat format. Prices per
  // route; thinking tokens are billed as output. `input`/`output` here = the dearer route, for the price before the tap.
  card: { id: 'gemini-4-neon', label: 'Gemini 4 Neon', provider: 'gemini', input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3 },
};
// Readings, questions about a chart and Ask About This moved to Gemini too (owner 2026-12-05: "switch everything over
// to the Neon 4 ... high effort"; Ask the Vault, Look Up and Research a Group stay on Claude for cost and web search).
MODELS.text = MODELS.card;
// The thinking level for every Gemini call, picked in Settings → AI Reading (owner 2026-12-05). Thinking is billed as
// output, so the price before the tap adds these tokens (measured on a card: high ~9k, medium ~3.5k).
export const EFFORTS = ['low', 'medium', 'high', 'xhigh'];
export const THINK_TOKENS = { low: 1000, medium: 4000, high: 9000, xhigh: 18000 };
export const DEFAULT_EFFORT = 'high';
export const GEMINI_ROUTES = [
  { via: 'KIE', keyName: 'kie_key', url: 'https://api.kie.ai/gemini-4-neon-openai/v1/chat/completions', input: 1.2, output: 6,
    // KIE hangs instead of failing (2026-12-07: 300 s, no answer, then Google wrote it in 65 s): give up on it after 150 s.
    // A card on high answers in 35-95 s when KIE works.
    timeout: 150_000 },
  { via: 'Google', keyName: 'google_key', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', input: 3, output: 15 },
];
// What a paid call was FOR, from its `what` label: the Settings screen's "Spent This Month on What" (owner 2026-11-27:
// "somewhere where I can go into the settings of the app and see how much I've spent on what").
const READER_AREA = 'Social Media Reader';
export const AREAS = [
  [/^one number /, 'One Number in Its Spot'], [/^combo card/, 'Combination Cards'], [/^reading /, 'Chart Readings'], [/^question /, 'Questions About a Chart'],
  [/^ask turn/, 'Ask: My Vault'], [/^spot question/, 'Ask About This (Number Screen)'], [/^combo question/, 'Ask About This Reading (Picked Numbers)'], [/^lookup /, 'Look Up Someone'],
  [/^research /, 'Ask: Internet'], [/^(instagram|social) /, READER_AREA],
];
export const areaOf = (what) => (AREAS.find(([re]) => re.test(String(what || ''))) || [null, 'Other'])[1];
const LOG_KEEP = 200; // the last paid calls kept in data/ai.json for the Settings screen
// The web search tool (Look Up Someone) is billed per search on top of the tokens: $10 per 1,000.
export const WEB_SEARCH_USD = 0.01;
export const DEFAULT_CAP = 8;
export const DEFAULT_READER_CAP = 2; // dollars a month for the Instagram reader alone (owner 2026-12-24: "its own monthly spending cap")
export const WARN_AT = 0.8;

const file = () => path.join(config.dataDir, 'ai.json');
const month = (d = new Date()) => d.toISOString().slice(0, 7);

function load() {
  try { return normalize(JSON.parse(fs.readFileSync(file(), 'utf8'))); } catch { return normalize({}); }
}
function normalize(o) {
  const cap = Number(o.cap), rcap = Number(o.reader_cap);
  return {
    apify_key: typeof o.apify_key === 'string' ? o.apify_key.trim() : '', // the Instagram reader (Apify), Look Up's birthday posts
    reader_cap: Number.isFinite(rcap) && rcap >= 0 ? rcap : DEFAULT_READER_CAP,
    key: typeof o.key === 'string' ? o.key.trim() : '',
    kie_key: typeof o.kie_key === 'string' ? o.kie_key.trim() : '', // Gemini through KIE.ai (combination cards)
    google_key: typeof o.google_key === 'string' ? o.google_key.trim() : '', // Gemini through Google, the backup
    gemini_effort: EFFORTS.includes(o.gemini_effort) ? o.gemini_effort : DEFAULT_EFFORT,
    cap: Number.isFinite(cap) && cap >= 0 ? cap : DEFAULT_CAP,
    spend: o.spend && typeof o.spend === 'object' ? o.spend : {}, // { '2026-10': { usd, calls, by: { area: { usd, calls } } } }
    log: Array.isArray(o.log) ? o.log : [], // the last paid calls: { at, area, what, model, usd, seconds }
    warned: o.warned && typeof o.warned === 'object' ? o.warned : {}, // { '2026-10': { level: 'near' | 'over', cap } } the last warning seen
  };
}
function save(o) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(o, null, 2));
  fs.renameSync(tmp, file());
}

// What the screens may know. Never the key.
export function aiSettings() {
  const o = load();
  return { key_set: !!o.key, key_hint: o.key ? o.key.slice(-4) : '',
    kie_set: !!o.kie_key, kie_hint: o.kie_key ? o.kie_key.slice(-4) : '', google_set: !!o.google_key, google_hint: o.google_key ? o.google_key.slice(-4) : '',
    gemini_effort: o.gemini_effort,
    reader_set: !!o.apify_key, reader_hint: o.apify_key ? o.apify_key.slice(-4) : '', reader_cap: o.reader_cap, reader_spent: readerSpent(o),
    cap: o.cap, model: MODELS.text.label, ask_model: MODELS.ask.label, card_model: MODELS.card.label, ...spendState(o) };
}
// Saves the key (when given; an empty string clears it) and the cap (when given).
export function setAiSettings({ key, kie_key, google_key, apify_key, reader_cap, gemini_effort, cap } = {}) {
  const o = load();
  if (gemini_effort !== undefined && gemini_effort !== null && gemini_effort !== '') {
    if (!EFFORTS.includes(gemini_effort)) throw new AiError('The thinking level must be Low, Medium, High or Extra High.');
    o.gemini_effort = gemini_effort;
  }
  if (typeof key === 'string') o.key = key.trim();
  if (typeof kie_key === 'string') o.kie_key = kie_key.trim();
  if (typeof google_key === 'string') o.google_key = google_key.trim();
  if (typeof apify_key === 'string') o.apify_key = apify_key.trim();
  if (reader_cap !== undefined && reader_cap !== null && reader_cap !== '') {
    const c = Number(reader_cap);
    if (!Number.isFinite(c) || c < 0 || c > 1000) throw new AiError('The social media cap must be a dollar amount from 0 to 1000.');
    o.reader_cap = Math.round(c * 100) / 100;
  }
  if (cap !== undefined && cap !== null && cap !== '') {
    const c = Number(cap);
    if (!Number.isFinite(c) || c < 0 || c > 1000) throw new AiError('The monthly cap must be a dollar amount from 0 to 1000.');
    o.cap = Math.round(c * 100) / 100;
  }
  save(o);
  return aiSettings();
}
export function hasKey() { return !!load().key; }
const readerSpent = (o) => round((((o.spend[month()] || {}).by || {})[READER_AREA] || {}).usd);
// May the Instagram reader run? Its own key, its own monthly cap, and the whole app's cap on top.
export function canRead(estimateUsd = 0) {
  const o = load();
  if (!o.apify_key) return { ok: false, reason: 'No social media reader key yet. Add it in Settings → AI Reading.' };
  const s = spendState(o), spent = readerSpent(o);
  if (s.level === 'over' || s.spent + estimateUsd > o.cap) return { ok: false, reason: `The monthly cap of $${o.cap.toFixed(2)} is reached ($${s.spent.toFixed(2)} spent in ${s.month}). Raise the cap in Settings → AI Reading to continue.` };
  if (spent + estimateUsd > o.reader_cap) return { ok: false, reason: `The social media cap of $${o.reader_cap.toFixed(2)} a month is reached ($${spent.toFixed(2)} spent). Raise it in Settings → AI Reading to continue.` };
  return { ok: true };
}

export function spendState(o = load()) {
  const m = month();
  const s = o.spend[m] || { usd: 0, calls: 0 };
  const usd = round(s.usd);
  const by = Object.entries(s.by || {}).map(([area, x]) => ({ area, usd: round(x.usd), calls: x.calls })).sort((a, b) => b.usd - a.usd);
  const level = o.cap > 0 && usd >= o.cap ? 'over' : o.cap > 0 && usd >= o.cap * WARN_AT ? 'near' : 'ok';
  return { month: m, spent: usd, calls: s.calls, cap: o.cap, level, remaining: Math.max(0, round(o.cap - usd)), by };
}
export function canSpend(estimateUsd = 0, { gemini = false } = {}) {
  const o = load();
  if (gemini ? !(o.kie_key || o.google_key) : !o.key) return { ok: false, reason: gemini ? 'No Gemini key yet. Add the KIE key or the Google key in Settings → AI Reading.' : 'No AI key yet. Add it in Settings → AI Reading.' };
  const s = spendState(o);
  if (s.level === 'over') return { ok: false, reason: `The monthly cap of $${o.cap.toFixed(2)} is reached ($${s.spent.toFixed(2)} spent in ${s.month}). Raise the cap in Settings → AI Reading to continue.` };
  if (estimateUsd && s.spent + estimateUsd > o.cap) return { ok: false, reason: `This would go over the monthly cap of $${o.cap.toFixed(2)} ($${s.spent.toFixed(2)} spent, about $${estimateUsd.toFixed(2)} needed). Raise the cap in Settings → AI Reading to continue.` };
  return { ok: true, ...s };
}
// The owner wants to be told in the app when the spend nears the cap and when it reaches it: the screens
// ask here; a warning is handed out once per level per month, then `seen` is set.
export function pendingWarning() {
  const o = load();
  const s = spendState(o);
  if (s.level === 'ok') return null;
  // Seen at this cap already: quiet. A raised (or lowered) cap starts the warnings over.
  const seen = o.warned[s.month];
  if (seen && seen.cap === o.cap && (seen.level === s.level || (seen.level === 'over' && s.level === 'near'))) return null;
  return { level: s.level, text: s.level === 'over' ? `AI spending reached the monthly cap of $${o.cap.toFixed(2)}. Readings and questions are paused until the cap is raised in Settings → AI Reading.` : `AI spending is at $${s.spent.toFixed(2)} of the $${o.cap.toFixed(2)} monthly cap.` };
}
export function markWarningSeen(level) {
  const o = load();
  if (level === 'near' || level === 'over') { o.warned[month()] = { level, cap: o.cap }; save(o); }
}

const round = (n) => Math.round((n || 0) * 10000) / 10000;
export function costOf(usage, model) {
  if (!usage) return 0;
  let m = model || MODELS.reading;
  const inTok = usage.input_tokens || 0, out = usage.output_tokens || 0, cr = usage.cache_read_input_tokens || 0, cw = usage.cache_creation_input_tokens || 0;
  if (m.long && inTok + cr + cw > m.long.over) m = m.long;
  const searches = (usage.server_tool_use && usage.server_tool_use.web_search_requests) || 0;
  return round((inTok * m.input + out * m.output + cr * m.cacheRead + cw * m.cacheWrite) / 1e6 + searches * WEB_SEARCH_USD);
}
function addSpend(usd, { what = '', model = '', seconds = 0 } = {}) {
  const o = load();
  const m = month();
  const s = o.spend[m] || { usd: 0, calls: 0 };
  s.usd = round(s.usd + usd); s.calls += 1;
  const area = areaOf(what);
  s.by = s.by || {};
  const a = s.by[area] || { usd: 0, calls: 0 };
  a.usd = round(a.usd + usd); a.calls += 1; s.by[area] = a;
  o.spend[m] = s;
  o.log.push({ at: new Date().toISOString(), area, what: redact(String(what)).slice(0, 120), model, usd, seconds });
  if (o.log.length > LOG_KEEP) o.log.splice(0, o.log.length - LOG_KEEP);
  save(o);
  return spendState(o);
}
// The paid calls kept for the Settings screen, newest first.
export const spendLog = (n = 60) => load().log.slice(-n).reverse();

// --- the call log (last 20, per process) ---
const CALLS = [];
export function recentCalls(n = 20) { return CALLS.slice(-n).reverse(); }
function record(entry) { CALLS.push(entry); if (CALLS.length > 50) CALLS.splice(0, CALLS.length - 50); }

// Blank every secret from a string: the AI key and the app password (auth.js hands over what it knows).
export function redact(text) {
  let s = String(text ?? '');
  const o = load();
  const words = [o.key, o.kie_key, o.google_key, o.apify_key, ...redactionWords()].filter((w) => w && w.length >= 8);
  for (const w of words) s = s.split(w).join('[secret]');
  // An Anthropic key that is not the stored one (pasted in a question, say) still never goes out.
  return s.replace(/sk-ant-[A-Za-z0-9_-]{8,}/g, '[secret]').replace(/AIza[A-Za-z0-9_-]{20,}/g, '[secret]').replace(/apify_api_[A-Za-z0-9]{12,}/g, '[secret]');
}

export class AiError extends Error {}

// --- Stop (owner 2026-12-29: "when I send it off, I should be able to stop it") ---
// `stoppable(signal, job)`: every paid call made inside `job`, however deep, hears the signal. The call in flight is let
// go at once and no new one starts. Not an AiError on purpose: code that carries on after a failed call must not carry
// on after a stop. `usd` = what is counted for it. Only a tap on Stop stops a job, never a dropped connection.
export class AiStopped extends Error { constructor(usd = 0) { super('Stopped by the owner'); this.usd = usd; } }
const stopStore = new AsyncLocalStorage();
export const stoppable = (signal, job) => stopStore.run(signal, job);
const stopped = () => !!stopStore.getStore()?.aborted;

// --- "the AI is done" (owner 2026-12-07: a notification on the phone when a paid call finishes) ---
// Every paid call passes through `working`. When the last one in flight ends and nothing new starts for QUIET ms (the
// rounds of one job follow each other), the listener hears once: { area, ok, seconds } for the whole stretch. Only a
// stretch of SLOW seconds or more is told: nobody leaves the app for a quick answer. app.js hands it to server/push.js.
const QUIET = 4000, SLOW = 8;
let doneListener = null, inFlight = 0, stretch = null, quietTimer = null;
export function onPaidDone(fn) { doneListener = fn; }
async function working(what, run) {
  clearTimeout(quietTimer);
  if (!stretch) stretch = { t0: Date.now(), ok: true, area: areaOf(what) };
  inFlight++;
  try { return await run(); }
  catch (err) { if (!stopped()) stretch.ok = false; throw err; }
  finally {
    if (!stopped()) stretch.told = true; // a stretch of nothing but stopped calls is no news
    stretch.area = areaOf(what);
    if (--inFlight === 0) {
      const done = stretch, end = Date.now();
      quietTimer = setTimeout(() => {
        stretch = null;
        const seconds = Math.round((end - done.t0) / 1000);
        if (doneListener && done.told && seconds >= SLOW) { try { doneListener({ area: done.area, ok: done.ok, seconds }); } catch { /* a notification never breaks a call */ } }
      }, QUIET);
      if (quietTimer.unref) quietTimer.unref();
    }
  }
}

// Tests and the dev app hand in a fake client here; the live app makes the real one from the stored key.
let clientFactory = null;
export function useClientFactory(fn) { clientFactory = fn; }
async function client(key) {
  if (clientFactory) return clientFactory(key);
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  return new Anthropic({ apiKey: key, maxRetries: 1, timeout: 180_000 });
}

// One model call: checks the cap, times it, records it, adds the dollars. `params` is a Messages API
// request without the model. Returns { message, usd, seconds }. Throws AiError (a screen-ready sentence).
export const callModel = (kind, params, opts = {}) => working(opts.what, () => callModelNow(kind, params, opts));
async function callModelNow(kind, params, { estimateUsd = 0, stopUsd = estimateUsd, what = '' } = {}) {
  if (stopped()) throw new AiStopped();
  const m = MODELS[kind] || MODELS.reading;
  const gate = canSpend(estimateUsd);
  if (!gate.ok) throw new AiError(gate.reason);
  const key = load().key;
  const t0 = Date.now();
  const entry = { at: new Date().toISOString(), model: m.id, what, ok: false, status: null, seconds: 0, usd: 0, tokens: null, error: '' };
  try {
    const c = await client(key);
    const message = await c.messages.create({ model: m.id, ...params }, { signal: stopStore.getStore() });
    const usd = costOf(message.usage, m);
    entry.ok = true; entry.status = 200; entry.usd = usd; entry.seconds = round((Date.now() - t0) / 1000);
    entry.tokens = { input: message.usage?.input_tokens || 0, output: message.usage?.output_tokens || 0, cache_read: message.usage?.cache_read_input_tokens || 0, cache_write: message.usage?.cache_creation_input_tokens || 0 };
    entry.stop = message.stop_reason;
    const searches = message.usage?.server_tool_use?.web_search_requests || 0;
    if (searches) entry.searches = searches;
    record(entry);
    const state = addSpend(usd, { what, model: m.label, seconds: entry.seconds });
    return { message, usd, seconds: entry.seconds, state, model: m };
  } catch (err) {
    entry.seconds = round((Date.now() - t0) / 1000);
    // Let go mid-call: the AI service never says what it charged, so the whole estimate is counted, never
    // nothing: the monthly cap has to hold.
    if (stopped()) {
      entry.stopped = true; entry.usd = round(stopUsd);
      record(entry);
      addSpend(entry.usd, { what: `${what} (stopped, estimated)`, model: m.label, seconds: entry.seconds });
      throw new AiStopped(entry.usd);
    }
    entry.status = err && err.status ? err.status : null;
    entry.error = redact(err && err.message ? err.message : String(err)).slice(0, 500);
    record(entry);
    throw new AiError(screenMessage(err));
  }
}
function screenMessage(err) {
  const status = err && err.status;
  if (status === 401) return 'The AI key was refused. Check it in Settings → AI Reading.';
  if (status === 429) return 'The AI service is busy right now. Try again in a minute.';
  if (status === 400) return `The AI service refused the request: ${redact(err.message).slice(0, 200)}`;
  if (status >= 500) return 'The AI service had a problem on its side. Try again in a minute.';
  if (err && /timeout|ETIMEDOUT|ECONNRESET|fetch failed|ENOTFOUND/i.test(err.message || '')) return 'Could not reach the AI service. Try again in a minute.';
  return `The AI call failed: ${redact(err && err.message ? err.message : String(err)).slice(0, 200)}`;
}

// --- Gemini (combination cards): KIE first, Google when KIE fails. Same request both ways (OpenAI chat format). ---
// Tests and the dev app hand in a fake here: (url, body, key) => ({ status, json }). The live app uses fetch.
let geminiFetch = null;
export function useGeminiFetch(fn) { geminiFetch = fn; }
async function postJson(url, body, key, ms = 300_000) {
  if (geminiFetch) return geminiFetch(url, body, key);
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON: the text is the error */ }
  return { status: r.status, json, text };
}
// --- The Instagram reader (owner 2026-12-24): a web search cannot see inside Instagram, so a paid reader (Apify) opens a
// public profile's posts. One run of one actor: `input` in, the posts out. Priced per post handed back (`perItem`), the
// run itself capped at `maxUsd` by Apify. Recorded and booked like every paid call, under its own cap (`canRead`).
// Tests and the dev app hand in a fake: (actor, input, key) => ({ status, json }).
let readerFetch = null;
export function useReaderFetch(fn) { readerFetch = fn; }
// Stopped: nobody waits for it any more, but a run already started is billed for its rows, so it ends by itself in the
// background and its real cost is booked.
export const callReader = (actor, input, opts = {}) => {
  const signal = stopStore.getStore();
  if (stopped()) return Promise.reject(new AiStopped());
  const run = working(opts.what, () => callReaderNow(actor, input, opts));
  return signal ? new Promise((res, rej) => { run.then(res, rej); signal.addEventListener('abort', () => rej(new AiStopped()), { once: true }); }) : run;
};
async function callReaderNow(actor, input, { what = '', maxUsd = 0.1, perItem = 0.0027, start = 0, timeout = 60 } = {}) {
  const gate = canRead(maxUsd);
  if (!gate.ok) throw new AiError(gate.reason);
  const key = load().apify_key, t0 = Date.now();
  const entry = { at: new Date().toISOString(), model: actor, what, ok: false, status: null, seconds: 0, usd: 0, tokens: null, error: '' };
  try {
    const url = `https://api.apify.com/v2/acts/${actor.replace('/', '~')}/run-sync-get-dataset-items?maxTotalChargeUsd=${maxUsd}&timeout=${timeout}&clean=true`;
    let r = readerFetch ? await readerFetch(actor, input, key) : await postJson(url, input, key, (timeout + 15) * 1000);
    // A run that ran out of time keeps (and bills) the rows it had: they are picked up by its run ID (X, 2026-12-24).
    const ranOut = r.status === 400 && /run ID: (\w+), status: TIMED-OUT/.exec((r.json && r.json.error && r.json.error.message) || r.text || '');
    if (ranOut) {
      const kept = readerFetch ? await readerFetch(`runs/${ranOut[1]}`, null, key)
        : await fetch(`https://api.apify.com/v2/actor-runs/${ranOut[1]}/dataset/items?clean=true`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) }).then(async (x) => ({ status: x.status, json: await x.json() })).catch(() => null);
      if (kept && kept.status === 200 && Array.isArray(kept.json) && kept.json.length) r = kept;
    }
    entry.status = r.status;
    if (r.status < 200 || r.status > 299 || !Array.isArray(r.json)) {
      const said = (r.json && r.json.error && r.json.error.message) || r.text || 'no answer';
      throw Object.assign(new Error(said), { status: r.status });
    }
    const items = r.json.filter((x) => x && !x.error);
    const usd = Math.min(maxUsd, round(start + r.json.length * perItem));
    entry.ok = true; entry.usd = usd; entry.seconds = round((Date.now() - t0) / 1000);
    record(entry);
    addSpend(usd, { what, model: 'Social media reader', seconds: entry.seconds });
    return { items, usd, seconds: entry.seconds };
  } catch (err) {
    entry.seconds = round((Date.now() - t0) / 1000);
    entry.error = redact(err && err.message ? err.message : String(err)).slice(0, 500);
    record(entry);
    const st = err && err.status;
    throw new AiError(st === 401 ? 'The social media reader key was refused. Check it in Settings → AI Reading.' : st === 402 || st === 403 ? 'The social media reader account is out of credit or not allowed to run this. Check it at apify.com.' : err && err.name === 'TimeoutError' ? 'The site took too long to answer. Try again in a minute.' : 'The social media reader did not answer. Try again in a minute.');
  }
}
// One card call: { system, user, schema } in, { text, finish, usd, seconds, model, via } out. Every attempt is recorded
// (a KIE failure too, with its error word for word); only the answer that worked is paid and booked.
// `schema` is optional: with it the answer is JSON in that shape, without it plain text.
export const callGemini = (kind, req, opts = {}) => working(opts.what, () => callGeminiNow(kind, req, opts));
async function callGeminiNow(kind, { system, user, schema }, { estimateUsd = 0, what = '', effort: pick = '' } = {}) {
  const m = MODELS[kind] || MODELS.card;
  const gate = canSpend(estimateUsd, { gemini: true });
  if (!gate.ok) throw new AiError(gate.reason);
  const o = load();
  // a thinking level picked for this one call (owner 2026-12-07, the picked-numbers Write It) wins over Settings'
  const effort = EFFORTS.includes(pick) ? pick : o.gemini_effort;
  const body = { model: m.id, stream: false, reasoning_effort: effort,
    ...(schema ? { response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } } } : {}),
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
  const tried = [];
  for (const route of GEMINI_ROUTES) {
    const key = o[route.keyName];
    if (!key) continue;
    const t0 = Date.now();
    const entry = { at: new Date().toISOString(), model: `${m.id} via ${route.via}`, what, ok: false, status: null, seconds: 0, usd: 0, tokens: null, error: '' };
    try {
      const r = await postJson(route.url, body, key, route.timeout);
      entry.seconds = round((Date.now() - t0) / 1000);
      const j = r.json;
      // KIE answers HTTP 200 with { code: 500, msg } when its service is down
      const bad = r.status !== 200 || !j || (j.code && j.code !== 200) || !Array.isArray(j.choices) || !j.choices.length;
      if (bad) {
        entry.status = j && j.code ? j.code : r.status;
        entry.error = redact((j && (j.msg || (j.error && (j.error.message || JSON.stringify(j.error))))) || r.text || `HTTP ${r.status}`).slice(0, 500);
        record(entry); tried.push(`${route.via}: ${entry.error}`);
        continue;
      }
      const u = j.usage || {};
      const inTok = u.prompt_tokens || 0, out = Math.max(u.completion_tokens || 0, (u.total_tokens || 0) - inTok); // thinking counts as output
      const usd = round((inTok * route.input + out * route.output) / 1e6);
      entry.ok = true; entry.status = 200; entry.usd = usd; entry.tokens = { input: inTok, output: out, cache_read: 0, cache_write: 0 };
      const choice = j.choices[0];
      entry.stop = choice.finish_reason;
      record(entry);
      addSpend(usd, { what, model: `${m.label} (${route.via})`, seconds: entry.seconds });
      return { text: String((choice.message && choice.message.content) || '').trim(), finish: choice.finish_reason, usd, seconds: entry.seconds, model: m, via: route.via, effort };
    } catch (err) {
      entry.seconds = round((Date.now() - t0) / 1000);
      entry.error = redact(err && err.message ? err.message : String(err)).slice(0, 500);
      record(entry); tried.push(`${route.via}: ${entry.error}`);
    }
  }
  throw new AiError(`Gemini could not write it right now (nothing was charged). ${tried.join(' · ')}`.slice(0, 400));
}

// The text of a message (all text blocks joined).
export function textOf(message) {
  return (message && Array.isArray(message.content) ? message.content : []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
}

// Rough price before a call, from character counts (about 4 characters per token).
export function estimate(kind, { inputChars = 0, outputTokens = 1500, cachedChars = 0, effort = '' } = {}) {
  const m = MODELS[kind] || MODELS.reading;
  const think = m.provider === 'gemini' ? THINK_TOKENS[EFFORTS.includes(effort) ? effort : load().gemini_effort] || 0 : 0;
  return round(((inputChars / 4) * m.input + (cachedChars / 4) * m.cacheRead + (outputTokens + think) * m.output) / 1e6);
}

// For the snapshot: plain lines, never the key.
export function aiReport() {
  const s = aiSettings();
  const lines = [`AI: key ${s.key_set ? `set (…${s.key_hint})` : 'NOT SET'}   reading model ${MODELS.reading.id}   ask model ${MODELS.ask.id}   Gemini ${MODELS.text.id} (thinking ${s.gemini_effort}) for readings, questions, Ask About This, cards · KIE key ${s.kie_set ? `set (…${s.kie_hint})` : 'NOT SET'} · Google key ${s.google_set ? `set (…${s.google_hint})` : 'NOT SET'} · Instagram reader key ${s.reader_set ? `set (…${s.reader_hint})` : 'NOT SET'}, $${s.reader_spent.toFixed(4)} of its cap $${s.reader_cap.toFixed(2)}`,
    `spend ${s.month}: $${s.spent.toFixed(4)} of cap $${s.cap.toFixed(2)} (${s.calls} calls, level ${s.level})`];
  const calls = recentCalls(20);
  lines.push(`LAST ${calls.length} AI CALLS`);
  for (const c of calls) lines.push(`  ${c.at} ${c.model} ${c.what} ${c.ok ? 'ok' : c.stopped ? 'STOPPED (cost estimated)' : 'FAILED'} status ${c.status ?? '-'} ${c.seconds}s $${c.usd.toFixed(4)}${c.tokens ? ` in ${c.tokens.input} out ${c.tokens.output} cache ${c.tokens.cache_read}/${c.tokens.cache_write}` : ''}${c.searches ? ` web searches ${c.searches}` : ''}${c.error ? ` error: ${c.error}` : ''}`);
  if (!calls.length) lines.push('  none this process');
  return lines.map(redact);
}
