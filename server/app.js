import { pairRulesFor } from './pair-rules.js';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { requireAuth, isAuthed, NO_TOKEN_MSG, passwordMatches, setSessionCookie, clearSessionCookie, isValidSession, loginAllowed, recordFailure, clearFailures } from './auth.js';
import { parseUserTagBackup, importTags, addTagToImage, removeTagFromImage, markAlbumMember, ImportError } from './import.js';
import { receiveUpload, createQuickChart, UploadError, fullPathFor, thumbPathFor, makeThumb, findLostFiles } from './storage.js';
import { deleteImage, restoreImage, listDeleted, trashFilePath, findDuplicates, keepDuplicates, TrashError } from './trash.js';
import { similarCharts } from './similar.js';
import { groupShares } from './group.js';
import { listImages, getImage, personCharts, imageContext, suggestTags, allTags, tagNames, statusReport, exportTags, bumpUsage, usageReport } from './queries.js';
import { runBackup, streamZip, isBackupRunning } from './backup.js';
import { setTitle, acceptTitle, titlesToCheck, titleStats, suggestNames, tagCoverage, MAX_TITLE } from './titles.js';
import { snapshot } from './snapshot.js';
import { getMyChart, setMyChart } from './mychart.js';
import { deployGuard } from './deployguard.js';
import { linesFor, phrasesFor } from './archetypes.js';
import { catalog, positionCounts, parseNumber, parseCondition, parseFixed, getInputs, setInputs, clearInputs, valuesFor, recomputeAll, inputStats, tagCheck, InputError } from './positions.js';
import { COMMIT } from './build.js';
import { paths } from './config.js';
import { aiSettings, setAiSettings, spendState, pendingWarning, markWarningSeen, AiError, AiStopped, stoppable, spendLog, EFFORTS, onPaidDone } from './ai.js';
import { pushState, addSub, removeSub, notify } from './push.js';
import { readingFor, writeReading, answerQuestion, deleteReadings, readingEstimate, readingChoices } from './reading.js';
import { startAsk, getAsk, listAsks, deleteAsk, recoverAsks, asksRunning, askLevels } from './ask.js';
import { startQuestion, listQuestions, getQuestion, deleteQuestion, keyOfResearch } from './questions.js';
import { birthdayHunt, birthdayYearBack } from './social.js';
import { lookupPerson, vaultMatches, rememberLookup, storeLookup, pastLookups, pastLookup, savedLookup, deleteLookup, keepLookupResult, askLookup } from './lookup.js';
import { startResearch, moreResearch, checkDates, closeResearch, reopenResearch, findResearch, answerResearch, addFromDatabase, checkFits, CHECK_USD_EACH, recoverResearch, pastResearch, getResearch, deleteResearch, setOff, fixPerson, researchShares, writeSummary, researchCost, summaryEstimate, researchRunning, RESEARCH_LEVELS } from './research.js';
import { factsFor } from './facts.js';
import { meaningFor, countWith, numberLookup } from './meaning.js';
import { noteWanted, noteOff, validKey } from './combo-notes.js';
import { cardEstimate, cardsWriting, writeOrWait, cardJob } from './combo-write.js';
import { openPicks, validPickKey, chartDiamonds, labeledCard } from './picks.js';
import { familyVersions } from './pair-course.js';
import { paidCardFor } from './neighbors.js';
import { findInDoc, docWindow, findNumberSection, findPhrase } from './doc.js';
import { askAboutSpot, spotContext } from './spot-ask.js';
import { askAboutCombo } from './combo-ask.js';
import { wordsFor, wordInfo } from './words.js';
import { personFor, peopleKinds, parseWho, peopleToCheck, suggestKinds } from './people.js';
import { searchEvents } from './events.js';
import { eventsFor, addEvent, removeEvent, findEvents } from './person-events.js';
import { photoFor, photoFile } from './photos.js';
import { addLookupPhotos } from './lookup-photos.js';
import { addWebPhotos } from './web-photos.js';
import { linkPhoto, linkedPhoto, chartPhoto } from './chart-photo.js';
import { noteFor, setNote, carryNote } from './notes.js';

const MAX_IMPORT = 50 * 1024 * 1024;

function asList(v) {
  if (v === undefined || v === null || v === '') return [];
  return (Array.isArray(v) ? v : [v]).map(String).filter((s) => s.length);
}
// ?pos=name.heart&num=12 (or num=/3 for a digit sum): the position search. pos and num may repeat, pairwise
// (?pos=essence.day&num=8&pos=name.first&num=15): a chart must meet every pair. A pair that cannot be read
// is dropped, not an error.
function positionsOf(q) {
  const pos = asList(q.pos), num = asList(q.num);
  return pos.map((p, i) => parseCondition(p, num[i])).filter(Boolean);
}

export function createApp(db, { log = console.log } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  app.set('etag', false);

  // Any error answer must never be cached: a 404 for the app's own CSS during
  // a deploy was once kept by the browser AND Cloudflare and outlived the fix.
  app.use((req, res, next) => {
    const writeHead = res.writeHead;
    res.writeHead = function (status, ...rest) {
      if (status >= 400) {
        res.setHeader('Cache-Control', 'no-store, must-revalidate');
        res.setHeader('CDN-Cache-Control', 'no-store');
      }
      return writeHead.call(this, status, ...rest);
    };
    next();
  });

  // --- public: app shell and login ---
  const pub = path.join(config.root, 'public');
  // The HTML is never cached; the code files it points at carry the commit in
  // their address (?v=...), so every deploy is a brand-new address and no
  // browser or CDN cache can keep an old version alive.
  const sendIndex = (req, res) => {
    // Sign-in link: /?t=<password> logs this browser in once and drops the
    // password from the address.
    if (typeof req.query.t === 'string') {
      res.setHeader('Cache-Control', 'no-store');
      if (!config.webToken) return res.status(503).type('text').send(NO_TOKEN_MSG);
      if (!loginAllowed(req.ip)) return res.status(429).type('text').send('Too many tries. Wait a minute and try again.');
      if (!passwordMatches(req.query.t)) { recordFailure(req.ip); return res.status(401).type('text').send('Not authorised.'); }
      clearFailures(req.ip);
      setSessionCookie(res);
      return res.redirect(302, '/');
    }
    const html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8').replace(/__V__/g, COMMIT);
    res.setHeader('Cache-Control', 'no-store, must-revalidate');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.type('html').send(html);
  };
  app.get(['/', '/index.html'], sendIndex);
  app.get('/sw.js', (req, res) => {
    const js = fs.readFileSync(path.join(pub, 'sw.js'), 'utf8').replace(/__V__/g, COMMIT);
    res.setHeader('Cache-Control', 'no-store, must-revalidate');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Service-Worker-Allowed', '/');
    res.type('application/javascript').send(js);
  });
  // public/CLAUDE.md holds notes for Claude sessions, not for the web.
  app.use((req, res, next) => (/\.md$/i.test(req.path) ? res.status(404).json({ error: 'Not found.' }) : next()));
  // The manifest has no commit in its address: the phone must see a new one (its icon menu, its Share entry).
  app.get('/manifest.webmanifest', (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.type('application/manifest+json').send(fs.readFileSync(path.join(pub, 'manifest.webmanifest'), 'utf8')); });
  app.use(express.static(pub, { index: false, maxAge: '365d', immutable: true }));

  // The only API answer without the password: used by the deploy script (busy =
  // wait before restarting), by the app to notice a new version, and by
  // tools/report.mjs to tell "down" from "refused".
  app.get('/api/health', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, version: appVersion(), commit: COMMIT, busy: isBusy(), configured: !!config.webToken, authenticated: !!config.webToken && isAuthed(req) });
  });

  app.post('/api/login', express.json({ limit: '10kb' }), (req, res) => {
    if (!config.webToken) return res.status(503).json({ error: NO_TOKEN_MSG });
    if (!loginAllowed(req.ip)) return res.status(429).json({ error: 'Too many tries. Wait a minute and try again.' });
    if (!passwordMatches(req.body && req.body.password)) {
      recordFailure(req.ip);
      return res.status(401).json({ error: 'Wrong password.' });
    }
    clearFailures(req.ip);
    setSessionCookie(res);
    res.json({ ok: true });
  });
  app.post('/api/logout', (req, res) => { clearSessionCookie(res); res.json({ ok: true }); });
  app.get('/api/me', (req, res) => res.json({ loggedIn: isValidSession(req.headers.cookie) }));

  // --- everything below needs the password ---
  app.use('/api', requireAuth);
  app.use(['/img', '/thumb'], requireAuth);

  // Browse. ?drawn=1 = only charts the app draws itself (name and date known), ?drawn=0 = only the ones
  // still shown as the screenshot; nothing = every chart.
  const drawnOf = (q) => (q.drawn === '1' ? true : q.drawn === '0' ? false : null);
  app.get('/api/images', (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 200);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const ids = req.query.ids ? String(req.query.ids).split(',').map(Number) : null;
    res.json(listImages(db, { tags: asList(req.query.tag), positions: positionsOf(req.query), name: String(req.query.name || ''), onlyUploaded: req.query.uploaded === '1', kind: req.query.kind === 'archetype' ? 'archetype' : 'chart', limit, offset, ids, drawn: drawnOf(req.query), pattern: String(req.query.pattern || ''), who: parseWho(asList(req.query.who)) }));
  });
  app.get('/api/images/:id', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    res.json(img);
  });
  // The owner's note on this person (server/notes.js): shared by every chart with the same name under the picture.
  app.get('/api/images/:id/note', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    res.json(noteFor(db, img));
  });
  app.put('/api/images/:id/note', express.json({ limit: '40kb' }), (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    if (typeof req.body?.text !== 'string') return res.status(400).json({ error: 'Nothing to save: the note is missing.' });
    try { res.json(setNote(db, img, req.body.text)); } catch (err) { res.status(400).json({ error: err.message }); }
  });
  app.get('/api/images/:id/charts', (req, res) => {
    const list = personCharts(db, Number(req.params.id));
    if (!list) return res.status(404).json({ error: 'No such chart.' });
    res.json({ charts: list });
  });
  // Delete a chart (owner's ask 2026-10-19): the picture goes to the trash folder and the whole record is
  // kept, so Settings -> Deleted Charts can put it back. Nothing is ever lost; imports skip the filename.
  app.delete('/api/images/:id', express.json({ limit: '2kb' }), (req, res, next) => {
    try {
      const img = getImage(db, Number(req.params.id));
      if (!img) return res.status(404).json({ error: 'No such chart.' });
      const r = deleteImage(db, img.id, { reason: String((req.body && req.body.reason) || '') });
      log(`chart deleted by owner #${img.id} ${img.filename} "${img.title || ''}" (${r.tags} tags, picture ${r.file_kept ? 'moved to trash' : 'none'})${r.deleted_id ? ` -> deleted #${r.deleted_id}` : ''}`);
      res.json(r);
    } catch (err) { if (err instanceof TrashError) return res.status(err.status).json({ error: err.message }); next(err); }
  });
  app.get('/api/deleted', (req, res) => res.json({ items: listDeleted(db) }));
  app.get('/api/deleted/:id/thumb', (req, res) => {
    const p = trashFilePath(db, Number(req.params.id));
    if (!p) return res.status(404).json({ error: 'No picture kept for this chart.' });
    res.sendFile(p);
  });
  app.post('/api/deleted/:id/restore', (req, res, next) => {
    try {
      const r = restoreImage(db, Number(req.params.id));
      log(`chart restored by owner #${r.id} ${r.filename} "${r.title || ''}"`);
      res.json({ ...r, image: getImage(db, r.id) });
    } catch (err) { if (err instanceof TrashError) return res.status(err.status).json({ error: err.message }); next(err); }
  });
  // Possible duplicates: same picture, or same typed name and birth date. Listed only; the owner decides.
  app.get('/api/duplicates', (req, res) => res.json(findDuplicates(db)));
  app.post('/api/duplicates/keep', express.json({ limit: '10kb' }), (req, res, next) => {
    try { res.json(keepDuplicates(db, req.body && req.body.ids)); } catch (err) { if (err instanceof TrashError) return res.status(err.status).json({ error: err.message }); next(err); }
  });
  app.get('/api/images/:id/context', (req, res) => {
    const id = Number(req.params.id);
    if (!getImage(db, id)) return res.status(404).json({ error: 'No such chart.' });
    res.json(imageContext(db, id, { tags: asList(req.query.tag), positions: positionsOf(req.query), name: String(req.query.name || ''), kind: req.query.kind === 'archetype' ? 'archetype' : 'chart', drawn: drawnOf(req.query), pattern: String(req.query.pattern || ''), who: parseWho(asList(req.query.who)) }));
  });

  // Who the person is (server/people.js): researched facts about the person a chart belongs to, and the
  // kinds of people the vault holds. ?who=field:music on /api/images lists a kind's charts.
  app.get('/api/images/:id/person', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    const p = personFor(db, img.id);
    if (p) p.events = eventsFor(db, img.title).events; // the researched ones, the owner's own and the web's, as one list
    res.json({ person: p && p.kind === 'person' ? { ...p, photo: photoFor(p.title) || linkedPhoto(db, paths.photos, p.title) } : p });
  });
  // A person's life events (server/person-events.js): the one list; add one by hand; find more on the web (ONE paid
  // search, public figures only); remove one the owner or the web added. The researched ones are never changed.
  const eventsOf = (img) => ({ title: img.title || '', ...eventsFor(db, img.title) });
  app.get('/api/images/:id/events', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    res.json(eventsOf(img));
  });
  app.post('/api/images/:id/events', express.json({ limit: '4kb' }), (req, res, next) => {
    try {
      const img = getImage(db, Number(req.params.id));
      if (!img) return res.status(404).json({ error: 'No such chart.' });
      const r = addEvent(db, img.title, req.body || {});
      if (!r.existing) log(`life event added by owner for "${img.title}" (#${r.id})`);
      res.json({ added: !r.existing, id: r.id, ...eventsOf(img) });
    } catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  });
  app.post('/api/images/:id/events/find', async (req, res, next) => {
    try {
      const img = getImage(db, Number(req.params.id));
      if (!img) return res.status(404).json({ error: 'No such chart.' });
      res.json({ title: img.title || '', ...(await findEvents(db, img.title, { log })), spend: spendState() });
    } catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  });
  app.delete('/api/person-events/:id', (req, res) => {
    const row = removeEvent(db, Number(req.params.id));
    if (!row) return res.status(404).json({ error: 'That event is already gone.' });
    log(`life event removed by owner: "${row.what}" (${row.date || row.year}, ${row.source}) of "${row.key}"`);
    res.json({ removed: true });
  });
  // The picture on a chart (server/chart-photo.js): the seed's, else the one Look Up found and Save to Vault kept, else
  // searched for once, free. Always 200: no picture is an answer, never an error on the chart sheet.
  app.get('/api/images/:id/photo', async (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    try { res.json({ photo: await chartPhoto(db, paths.photos, img, { person: personFor(db, img.id) }) }); }
    catch (err) { log(`chart photo #${img.id}: ${err && err.message}`); res.json({ photo: null }); }
  });
  // The person's photo (server/photos.js): fetched from Commons once, then served from this server's disk.
  app.get('/api/photos/:id.jpg', async (req, res) => {
    try {
      const file = await photoFile(paths.photos, String(req.params.id));
      if (!file) return res.status(404).json({ error: 'No such photo.' });
      res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
      res.type('jpeg').sendFile(file);
    } catch (err) { res.status(502).json({ error: `The photo could not be fetched: ${err.message}` }); }
  });
  // Life events across the vault (server/events.js): free, no AI. ?kind= one of its kinds, ?q= words, ?period= / ?num= one line of the patterns, ?offset= for more rows.
  app.get('/api/events', (req, res) => res.json(searchEvents(db, { q: String(req.query.q || '').slice(0, 80), kind: String(req.query.kind || ''), period: String(req.query.period || ''), num: String(req.query.num || ''), offset: Math.max(0, Number(req.query.offset) || 0) })));
  app.get('/api/people/kinds', (req, res) => res.json(peopleKinds(db)));
  app.get('/api/people/check', (req, res) => res.json(peopleToCheck(db)));

  // Who a chart is: the name under the thumbnail. The owner types or fixes it ("Who is this?"), or
  // confirms a seeded one; "Names to check" lists the ones still waiting on them.
  app.put('/api/images/:id/title', express.json({ limit: '10kb' }), (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    if (typeof req.body?.title !== 'string') return res.status(400).json({ error: 'Type a name first.' });
    if (req.body.title.trim().length > MAX_TITLE) return res.status(400).json({ error: `That name is too long (${MAX_TITLE} letters at most).` });
    const title = setTitle(db, img.id, req.body.title);
    carryNote(db, img, getImage(db, img.id));
    log(`name set by owner for #${img.id} ${img.filename}: "${title}" (was "${img.title || ''}")`);
    res.json({ title, image: getImage(db, img.id) });
  });
  app.post('/api/images/:id/title/ok', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    acceptTitle(db, img.id);
    res.json({ ok: true, image: getImage(db, img.id) });
  });
  app.get('/api/titles/check', (req, res) => res.json({ items: titlesToCheck(db), ...titleStats(db) }));
  // The search box's extras: whole kinds of people ("YouTubers") and which tags the names and kinds already cover.
  app.get('/api/search/extra', (req, res) => {
    const q = String(req.query.q || '');
    res.json({ kinds: suggestKinds(db, q), tags: tagCoverage(db, q, asList(req.query.tag)) });
  });
  app.get('/api/names', (req, res) => res.json(suggestNames(db, String(req.query.q || ''), { kind: req.query.kind === 'archetype' ? 'archetype' : 'chart' })));

  // Search by chart position: the catalog of positions, how many charts hold a number in each,
  // and one chart's typed inputs with everything computed from them.
  // Archetype lines (server/archetypes.js): words on a chart's number pairs, and on numbers typed into the tool
  // (?num=24&num=12&num=…, each with an optional ?pos= for its label, pairwise like the position search).
  app.get('/api/images/:id/archetypes', (req, res) => {
    const id = Number(req.params.id);
    if (!getImage(db, id)) return res.status(404).json({ error: 'No such chart.' });
    res.json(linesFor(db, id));
  });
  app.get('/api/archetypes/phrase', (req, res) => {
    const nums = asList(req.query.num), pos = asList(req.query.pos);
    const numbers = nums.map((t, i) => { const n = parseNumber(t); return n && !n.combo && !n.ds ? { sum: n.number, pos: pos[i] || '' } : null; }).filter(Boolean);
    if (!numbers.length) return res.status(400).json({ error: 'Type a number first, like 24 or 12/3.' });
    res.json(phrasesFor(numbers));
  });
  app.get('/api/positions', (req, res) => res.json(catalog()));
  app.get('/api/positions/counts', (req, res) => {
    const num = parseNumber(req.query.num);
    if (!num) return res.status(400).json({ error: 'Type a number first, like 12 or 12/3.' });
    res.json(positionCounts(db, num, parseFixed(req.query.fixed)));
  });
  // Charts like this one: every other chart scored by positions holding the same number (server/similar.js).
  app.get('/api/images/:id/similar', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    if (!getInputs(db, img.id)) return res.status(400).json({ error: 'This chart has no name and date read yet, so nothing can be compared. Swipe up and tap "Type them".' });
    res.json(similarCharts(db, img.id, { by: String(req.query.by || 'all'), limit: Math.min(Math.max(Number(req.query.limit) || 60, 1), 200) }));
  });
  // What the charts carrying one tag share, against every other chart (server/group.js). Counting only.
  app.get('/api/group', (req, res) => {
    const tag = String(req.query.tag || ''), who = parseWho(asList(req.query.who));
    if (!tag && !who.length) return res.status(400).json({ error: 'Pick a tag or a kind of person first.' });
    res.json(groupShares(db, tag, { who }));
  });
  app.get('/api/images/:id/numbers', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    res.json({ inputs: getInputs(db, img.id), charts: valuesFor(db, img.id) });
  });
  // The owner fixes a misread name or date (or types one for a chart nobody could read): recomputes at once.
  app.put('/api/images/:id/inputs', express.json({ limit: '10kb' }), (req, res, next) => {
    try {
      const img = getImage(db, Number(req.params.id));
      if (!img) return res.status(404).json({ error: 'No such chart.' });
      const b = req.body || {};
      if (b.clear) { clearInputs(db, img.id); log(`inputs cleared for #${img.id} ${img.filename}`); return res.json({ inputs: null, charts: [] }); }
      const inputs = setInputs(db, img.id, { day: b.day, month: b.month, year: b.year, name: b.name }, { source: 'owner' });
      log(`inputs set by owner for #${img.id} ${img.filename}: ${inputs.day || '?'}.${inputs.month || '?'}.${inputs.year || '?'} "${inputs.name}"`);
      res.json({ inputs, charts: valuesFor(db, img.id) });
    } catch (err) {
      if (err instanceof InputError) return res.status(400).json({ error: err.message });
      next(err);
    }
  });
  app.post('/api/positions/recompute', (req, res) => {
    const n = recomputeAll(db);
    log(`recomputed the chart numbers of ${n} charts`);
    res.json({ recomputed: n, ...inputStats(db), check: tagCheck(db) });
  });
  // What a number means in a position (a number tapped twice on a drawn chart): the course's words, the balance
  // verdict and how many vault charts hold it there. ?pair=13 = the numbers sharing its circle (a center's main and
  // extra vibrations); ?day=&month=&year=&name= = the drawn chart's inputs, with ?n= (which middle name or sub
  // vibration) and ?at= (the numeroscope a tapped day sits on): the connected diamonds (server/connections.js), each
  // with its own count. ?rel=mindDiamond:61,... (old screens) = the diamonds as the screen gave them.
  const inputsOf = (q) => (q.name || q.day ? { day: q.day, month: q.month, year: q.year, name: String(q.name || '').slice(0, 120) } : null);
  app.get('/api/meaning', (req, res) => {
    const pair = String(req.query.pair || '').split(',').map(Number).filter((x) => Number.isInteger(x) && x > 0).slice(0, 4);
    const rel = String(req.query.rel || '').split(',').map((x) => x.split(':')).filter((x) => x.length === 2).map(([position, sum]) => ({ position, sum: Number(sum) })).slice(0, 4);
    const m = meaningFor({ chart: String(req.query.chart || ''), position: String(req.query.position || ''), sum: Number(req.query.sum), pair, rel,
      n: Number(req.query.n) || 0, at: String(req.query.at || 'name'), inputs: inputsOf(req.query) });
    if (!m) return res.status(400).json({ error: 'That position or number is not one the app knows.' });
    res.json({ ...m, count: countWith(db, m.chart, m.position, m.sum), related: m.related.map((r) => ({ ...r, count: countWith(db, r.chart, r.position, r.sum) })) });
  });
  // Look Up a Number (home tool): one number in general, free, no chart.
  app.get('/api/number-guide', (req, res) => {
    const m = numberLookup(Number(req.query.n));
    if (!m) return res.status(400).json({ error: 'Pick a number from 1 to 99.' });
    res.json(m);
  });
  // Combination cards (server/neighbors.js): a pair opened while it had no card, and "This Is Off" notes. Kept for the
  // next writing chat (server/combo-notes.js, the snapshot's COMBINATION CARDS). Names and numbers only; free.
  app.post('/api/combo/wanted', express.json({ limit: '4kb' }), (req, res) => {
    const b = req.body || {};
    if (!validKey(b.key)) return res.status(400).json({ error: 'That pair is not one the app knows.' });
    res.json({ ok: true, wanted: noteWanted(b.key, b.label) });
  });
  // Write It (paid, Claude Fable 5.2 through server/ai.js): the price before the tap, then the card, kept for every chart.
  app.get('/api/combo/estimate', (req, res) => {
    const key = String(req.query.key || '');
    if (!validKey(key)) return res.status(400).json({ error: 'That pair is not one the app knows.' });
    res.json({ usd: cardEstimate(key), written: !!paidCardFor(key) });
  });
  app.post('/api/combo/write', express.json({ limit: '4kb' }), async (req, res, next) => {
    const b = req.body || {};
    try { sendJob(res, await writeOrWait(String(b.key || ''), { label: String(b.label || '').slice(0, 160) }, 1500)); }
    catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  });
  // How a card being written is going (the screen asks every few seconds after "writing": a card can take minutes)
  const sendJob = (res, j, label = (c) => c) => {
    res.setHeader('Cache-Control', 'no-store'); // "writing" now, the card a minute later
    if (!j) return res.status(404).json({ error: 'That card is not being written. Tap Write It again.' });
    if (j.error) return res.status(400).json({ error: j.error });
    if (j.writing) return res.json({ writing: true });
    res.json({ card: label(j.card), spend: spendState() });
  };
  app.get('/api/combo/write', (req, res) => {
    const key = String(req.query.key || '');
    if (!validKey(key)) return res.status(400).json({ error: 'That pair is not one the app knows.' });
    sendJob(res, cardJob(key));
  });
  app.post('/api/combo/off', express.json({ limit: '8kb' }), (req, res) => {
    const b = req.body || {};
    if (!validKey(b.key)) return res.status(400).json({ error: 'That pair is not one the app knows.' });
    const row = noteOff(b.key, b.label, b.note);
    if (!row) return res.status(400).json({ error: 'Type what is wrong first.' });
    res.json({ ok: true, note: row });
  });
  // Numbers picked by hand on a drawn chart (server/picks.js, owner 2026-12-04): press and hold a number, tap more,
  // Interpret. Any spots, one to six (one alone = a short reading of that number in its spot, owner 2026-12-26).
  // Opening is free (the card when one is written, else the price); writing is paid.
  app.get('/api/picks/diamonds', (req, res) => res.json({ diamonds: chartDiamonds(inputsOf(req.query)) }));
  app.post('/api/picks/open', express.json({ limit: '8kb' }), (req, res) => {
    const r = openPicks((req.body || {}).picks);
    if (!r) return res.status(400).json({ error: 'Pick one to six numbers the app knows.' });
    res.json(r);
  });
  app.post('/api/picks/write', express.json({ limit: '8kb' }), async (req, res, next) => {
    const b = req.body || {}, key = String(b.key || '');
    if (!validPickKey(key)) return res.status(400).json({ error: 'Pick one to six numbers the app knows.' });
    try { sendJob(res, await writeOrWait(key, { label: String(b.label || '').slice(0, 200), effort: EFFORTS.includes(b.effort) ? b.effort : '', length: b.length, layout: b.layout, voice: b.voice, mode: b.mode, note: b.note, again: b.again === true }, 1500), labeledCard); }
    catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  });
  app.get('/api/picks/write', (req, res) => {
    const key = String(req.query.key || '');
    if (!validPickKey(key)) return res.status(400).json({ error: 'Pick one to six numbers the app knows.' });
    sendJob(res, cardJob(key), labeledCard);
  });
  // Ask About This Reading (server/combo-ask.js, owner 2026-12-05): a question under picked numbers' reading, with the
  // earlier questions on that screen so a follow-up knows what "it" is. Paid; not stored.
  app.post('/api/picks/ask', express.json({ limit: '32kb' }), async (req, res, next) => {
    const b = req.body || {};
    try { res.json(await askAboutCombo(String(b.key || ''), b.question, b.history)); }
    catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  });
  // A notification on the phone when a paid AI call is done (server/push.js, owner 2026-12-07). The phone asks on
  // Settings -> Notify Me When the AI Is Done; the test waits 5 seconds so the owner can leave the app first.
  onPaidDone(({ area, ok, seconds }) => { notify({ title: ok ? 'The AI Is Done' : 'The AI Call Failed', body: ok ? `${area} is ready (${seconds} seconds). Tap to open Chart Vault.` : `${area} did not finish. Tap to open Chart Vault.` }); });
  app.get('/api/push', async (req, res, next) => { try { res.json(await pushState()); } catch (err) { next(err); } });
  app.post('/api/push/subscribe', express.json({ limit: '8kb' }), (req, res) => {
    if (!addSub((req.body || {}).subscription)) return res.status(400).json({ error: 'The phone did not hand over a notification address.' });
    res.json({ ok: true });
  });
  app.post('/api/push/unsubscribe', express.json({ limit: '8kb' }), (req, res) => { removeSub(String((req.body || {}).endpoint || '')); res.json({ ok: true }); });
  app.post('/api/push/test', (req, res) => {
    const t = setTimeout(() => { notify({ title: 'Chart Vault Test', body: 'Notifications work. This is what you get when the AI is done.', tag: 'test' }); }, 5000);
    if (t.unref) t.unref();
    res.json({ ok: true, seconds: 5 });
  });
  // Every Version of a pair (owner 2026-12-10): the Main Combo Guide's whole family, sorted by version (server/pair-course.js)
  app.get('/api/combo/family', (req, res) => {
    const a = Number(req.query.a), b = Number(req.query.b);
    if (!(a >= 1 && a <= 99 && b >= 1 && b <= 99)) return res.status(400).json({ error: 'Two numbers, 1 to 99.' });
    res.json({ family: familyVersions(a, b) });
  });
  // "Open the Document" from a course-words card (server/doc.js): ?source=&text=&heading= opens the document at those
  // words (`at` = the part holding them, null = not found, opened at the top); ?source=&from=&to= reads more of it.
  app.get('/api/knowledge/doc', (req, res) => {
    const source = String(req.query.source || '');
    if (req.query.from !== undefined) {
      const w = docWindow(source, { from: Number(req.query.from) || 0, to: Number(req.query.to) || 0 });
      return w ? res.json(w) : res.status(404).json({ error: 'That document is not in the course library.' });
    }
    // ?number=51: that number's own section in the number books; ?find=51/6&after=YEAR ROW INTERPRETATION: a phrase.
    if (req.query.number !== undefined) {
      const hit = findNumberSection(req.query.number);
      if (!hit) return res.status(404).json({ error: 'The number books have no section for that number.' });
      const w = docWindow(hit.source, { from: Math.max(0, hit.at - 2), to: Math.max(0, hit.at - 2) + 80 });
      return res.json({ ...w, at: hit.at });
    }
    const at = req.query.find !== undefined ? findPhrase(source, String(req.query.find).slice(0, 80), String(req.query.after || '').slice(0, 120))
      : findInDoc(source, { text: String(req.query.text || '').slice(0, 600), heading: String(req.query.heading || '').slice(0, 300) });
    const w = docWindow(source, { from: Math.max(0, (at ?? 0) - 30), to: Math.max(0, (at ?? 0) - 30) + 80 });
    if (!w) return res.status(404).json({ error: 'That document is not in the course library.' });
    res.json({ ...w, at });
  });
  app.get('/api/tags', (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 200);
    res.json(suggestTags(db, { q: String(req.query.q || ''), within: asList(req.query.within), kind: req.query.kind === 'archetype' ? 'archetype' : 'chart', limit }));
  });
  app.get('/api/tags/all', (req, res) => res.json(allTags(db)));
  app.get('/api/tags/names', (req, res) => res.json(tagNames(db)));

  // Edit tags on one chart
  app.post('/api/images/:id/tags', express.json({ limit: '10kb' }), (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'Type a tag first.' });
    if (name.length > 200) return res.status(400).json({ error: 'That tag is too long.' });
    const r = addTagToImage(db, img.id, name);
    res.json({ ...r, image: getImage(db, img.id) });
  });
  app.post('/api/images/:id/tags/remove', express.json({ limit: '10kb' }), (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    const name = typeof req.body?.name === 'string' ? req.body.name : '';
    const r = removeTagFromImage(db, img.id, name);
    res.json({ ...r, image: getImage(db, img.id) });
  });

  // Files
  app.get('/img/:id', (req, res) => {
    const img = db.prepare('SELECT * FROM images WHERE id = ?').get(Number(req.params.id));
    const p = img && fullPathFor(img);
    if (!p || !fs.existsSync(p)) return res.status(404).json({ error: 'No file uploaded for this chart yet.' });
    res.setHeader('Cache-Control', 'private, max-age=31536000');
    res.sendFile(p);
  });
  app.get('/thumb/:id', async (req, res, next) => {
    try {
      const img = db.prepare('SELECT * FROM images WHERE id = ?').get(Number(req.params.id));
      if (!img || !img.stored_path) return res.status(404).json({ error: 'No file uploaded for this chart yet.' });
      let t = thumbPathFor(img);
      if (!t || !fs.existsSync(t)) {
        const full = fullPathFor(img);
        if (!fs.existsSync(full)) return res.status(404).json({ error: 'File missing on disk.' });
        const rel = img.stored_path.replace(/\.[^.]*$/, '') + '.webp';
        t = path.join(paths.thumbs, rel);
        await makeThumb(full, t);
        db.prepare('UPDATE images SET thumb_path = ? WHERE id = ?').run(rel, img.id);
      }
      res.setHeader('Cache-Control', 'private, max-age=31536000');
      res.sendFile(t);
    } catch (err) { next(err); }
  });

  // Import tag file
  app.post('/api/import', express.raw({ type: () => true, limit: MAX_IMPORT }), (req, res, next) => {
    try {
      if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'No file received.' });
      const parsed = parseUserTagBackup(req.body);
      const filename = String(req.query.filename || 'UserTag.backup').slice(0, 200);
      const summary = importTags(db, parsed, { filename });
      log(`import ${filename}: ${JSON.stringify(summary)}`);
      res.json(summary);
    } catch (err) {
      if (err instanceof ImportError) return res.status(400).json({ error: err.message });
      next(err);
    }
  });
  app.get('/api/imports', (req, res) => res.json(db.prepare('SELECT * FROM imports ORDER BY id DESC LIMIT 50').all()));

  // Upload images. Step 1: which of these filenames do we still need?
  app.post('/api/upload/check', express.json({ limit: '5mb' }), (req, res) => {
    const names = Array.isArray(req.body?.names) ? req.body.names.filter((n) => typeof n === 'string') : null;
    if (!names) return res.status(400).json({ error: 'Send a list of names.' });
    const find = db.prepare('SELECT stored_path FROM images WHERE filename = ?');
    const wanted = [], already = [];
    let unknown = 0;
    const unknownSample = [];
    const seen = new Set();
    for (const n of names) {
      if (seen.has(n)) continue;
      seen.add(n);
      const row = find.get(n);
      if (!row) { unknown++; if (unknownSample.length < 3) unknownSample.push(n); }
      else if (row.stored_path) already.push(n);
      else wanted.push(n);
    }
    log(`upload check: ${names.length} picked, ${wanted.length} wanted, ${already.length} already, ${unknown} unknown${unknownSample.length ? ` (e.g. ${unknownSample.join(', ')})` : ''}`);
    res.json({ wanted, already: already.length, unknown });
  });
  // Album folders: "this file is in Gallery album X" becomes the tag X.
  app.post('/api/album/mark', express.json({ limit: '10kb' }), (req, res, next) => {
    try {
      const r = markAlbumMember(db, { filename: req.body?.filename, album: req.body?.album, tags: req.body?.tags, kind: req.body?.kind || 'chart' });
      if (r.created || r.tagged) log(`album "${req.body.album}": ${req.body.filename}${r.created ? ` (new ${r.kind})` : ''}${r.tagged ? ' tagged' : ''}`);
      res.json(r);
    } catch (err) {
      if (err instanceof ImportError) return res.status(400).json({ error: err.message });
      next(err);
    }
  });
  // Step 2: one file per request, raw body.
  app.put('/api/upload/file', async (req, res, next) => {
    lastUpload = Date.now();
    try {
      const filename = String(req.query.name || '');
      if (!filename) return res.status(400).json({ error: 'Missing file name.' });
      const result = await receiveUpload(db, req, { filename, sha256Header: req.get('x-sha256') });
      lastUpload = Date.now();
      if (!result.already) log(`uploaded #${result.id} ${filename} (${result.size} bytes)`);
      res.json(result);
    } catch (err) {
      if (err instanceof UploadError) { log(`upload refused ${req.query.name}: ${err.message}`); return res.status(err.status).json({ error: err.message }); }
      next(err);
    }
  });

  // Quick chart "Save to vault": the page sends the drawn chart as a PNG; it becomes a chart record
  // tagged with the typed name, like any uploaded screenshot.
  app.put('/api/quick/save', async (req, res, next) => {
    lastUpload = Date.now();
    let made = null;
    try {
      made = createQuickChart(db, { name: req.query.name, date: req.query.date, title: req.query.title, forChart: req.query.person });
      const result = await receiveUpload(db, req, { filename: made.filename, sha256Header: req.get('x-sha256') });
      // The picture Look Up showed stays with the person (owner 2026-12-23); only a photo this server found can be kept.
      if (req.query.photo) { try { linkPhoto(db, paths.photos, made.id, String(req.query.photo)); } catch (err) { log(`quick chart photo: ${err && err.message}`); } }
      log(`quick chart saved #${result.id} ${made.filename} (${result.size} bytes)`);
      res.json(result);
    } catch (err) {
      if (made) db.prepare('DELETE FROM images WHERE id = ? AND stored_path IS NULL').run(made.id);
      if (err instanceof UploadError) { log(`quick chart save refused: ${err.message}`); return res.status(err.status).json({ error: err.message }); }
      next(err);
    }
  });

  // Which buttons and screens get used: a name and a count, nothing else.
  // Always 200: a count may never fail a tap, and a bad name is just dropped.
  app.post('/api/usage', express.json({ limit: '2kb' }), (req, res) => {
    let counted = false;
    try { counted = bumpUsage(db, req.body && req.body.name); } catch (err) { log(`usage: ${err && err.message}`); }
    res.json({ ok: true, counted });
  });
  app.get('/api/usage', (req, res) => res.json(usageReport(db)));
  // Business Words: English words worth a number (?value=19), or one word's numbers (?word=coach). server/words.js.
  app.get('/api/words', (req, res) => {
    if (req.query.word !== undefined) { const i = wordInfo(req.query.word); return i ? res.json(i) : res.status(400).json({ error: 'Type a word with letters in it.' }); }
    const n = Number(req.query.value);
    if (!(n >= 1 && n <= 99)) return res.status(400).json({ error: 'Pick a number from 1 to 99.' });
    res.json(wordsFor(n, { limit: Math.min(Math.max(Number(req.query.limit) || 60, 1), 200), offset: Math.max(Number(req.query.offset) || 0, 0), start: req.query.start }));
  });

  // My chart: the owner's own name and birth date (server/mychart.js), for the tools that start from a person.
  app.get('/api/mychart', (req, res) => res.json(getMyChart()));
  app.put('/api/mychart', express.json({ limit: '4kb' }), (req, res) => {
    const b = req.body || {};
    const day = Number(b.day) || 0, month = Number(b.month) || 0, year = Number(b.year) || 0;
    const any = day || month || year;
    if (any && !(day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1000 && year <= 9999)) return res.status(400).json({ error: 'The birth date needs a day (1-31), a month (1-12) and a four-digit year.' });
    const saved = setMyChart(b);
    log(`my chart saved: ${saved.name ? 'name set' : 'no name'}, date ${saved.day ? 'set' : 'not set'}`);
    res.json(saved);
  });

  // --- AI: readings, questions, the vault search; the key, the cap and the spend (server/ai.js) ---
  // The key never comes back out: the settings answer says set / not set and the last 4 characters.
  app.get('/api/ai/settings', (req, res) => res.json({ ...aiSettings(), warning: pendingWarning(), log: spendLog(60) }));
  app.put('/api/ai/settings', express.json({ limit: '4kb' }), (req, res, next) => {
    try {
      const b = req.body || {};
      const str = (v) => (typeof v === 'string' ? v : undefined);
      const out = setAiSettings({ key: str(b.key), kie_key: str(b.kie_key), google_key: str(b.google_key), apify_key: str(b.apify_key), reader_cap: b.reader_cap, gemini_effort: str(b.gemini_effort), cap: b.cap });
      log(`ai settings saved: key ${out.key_set ? 'set' : 'cleared'}, KIE key ${out.kie_set ? 'set' : 'not set'}, Google key ${out.google_set ? 'set' : 'not set'}, social media reader key ${out.reader_set ? 'set' : 'not set'} (cap $${out.reader_cap}), thinking ${out.gemini_effort}, cap $${out.cap}`);
      res.json(out);
    } catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  });
  app.get('/api/ai/spend', (req, res) => res.json({ ...spendState(), warning: pendingWarning() }));
  app.post('/api/ai/warning-seen', express.json({ limit: '1kb' }), (req, res) => { markWarningSeen(req.body && req.body.level); res.json({ ok: true }); });
  // Rule-based facts about one chart: free, instant, no AI.
  // Hard pairs, sets, illness, addiction and good signs (server/pair-rules.js, the owner's approved list 2026-12-10)
  app.get('/api/images/:id/pairs', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    const rows = db.prepare('SELECT chart, position, n, sum, ds FROM chart_values WHERE image_id = ?').all(img.id);
    res.json({ missing: !rows.length, pairs: rows.length ? pairRulesFor(rows) : [] });
  });
  app.get('/api/images/:id/facts', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    res.json(factsFor(db, img.id));
  });
  app.get('/api/images/:id/reading', (req, res) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    res.json({ ...readingFor(db, img.id), estimate: readingEstimate(db, img.id), choices: readingChoices(), spend: spendState(), warning: pendingWarning() });
  });
  const aiRoute = (fn) => async (req, res, next) => {
    const img = getImage(db, Number(req.params.id));
    if (!img) return res.status(404).json({ error: 'No such chart.' });
    try { res.json(await fn(img, req.body || {})); } catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  };
  app.post('/api/images/:id/reading', express.json({ limit: '2kb' }), aiRoute(async (img, body) => {
    const r = await writeReading(db, img.id, { length: body.length, focus: body.focus, note: body.note }, { force: !!body.force });
    if (!r.cached) log(`reading written for #${img.id} (${r.reading.label}): $${r.usd} in ${r.seconds}s`);
    return { ...r, spend: spendState(), warning: pendingWarning() };
  }));
  app.delete('/api/images/:id/reading', aiRoute(async (img) => ({ deleted: deleteReadings(db, img.id), ...readingFor(db, img.id) })));
  // Ask About This on a number's meaning page (server/spot-ask.js): paid, answered from the course's words for that spot.
  // GET = what a question would cost (no call).
  const spotOf = (b) => ({ chart: String(b.chart || ''), position: String(b.position || ''), sum: Number(b.sum),
    pair: (Array.isArray(b.pair) ? b.pair : String(b.pair || '').split(',')).map(Number).filter((x) => Number.isInteger(x) && x > 0).slice(0, 4),
    rel: (Array.isArray(b.rel) ? b.rel : []).map((r) => ({ position: String(r && r.position), sum: Number(r && r.sum) })).slice(0, 4),
    n: Number(b.n) || 0, at: String(b.at || 'name'), inputs: b.inputs && typeof b.inputs === 'object' ? inputsOf(b.inputs) : null });
  app.post('/api/meaning/ask', express.json({ limit: '4kb' }), async (req, res, next) => {
    try { res.json(await askAboutSpot(spotOf(req.body || {}), (req.body || {}).question)); } catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  });
  app.post('/api/images/:id/ask', express.json({ limit: '4kb' }), aiRoute(async (img, body) => {
    const r = await answerQuestion(db, img.id, body.question, { length: body.length });
    return { ...r, spend: spendState(), warning: pendingWarning() };
  }));
  // Ask the Vault (server/ask.js): the question is kept the moment it is sent and answered in the background, so
  // leaving the screen loses nothing (owner 2026-12-07). The screen reads the row until it is done or failed.
  recoverAsks(db);
  app.post('/api/ask', express.json({ limit: '4kb' }), (req, res, next) => {
    try { res.json({ ...startAsk(db, req.body && req.body.question, { build: COMMIT, log, level: String((req.body && req.body.level) || 'quick') }), spend: spendState() }); }
    catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  });
  app.get('/api/asks', (req, res) => res.json({ items: listAsks(db), levels: askLevels(), running: asksRunning(), spend: spendState(), warning: pendingWarning() }));
  app.get('/api/asks/:id', (req, res) => {
    const r = getAsk(db, req.params.id);
    if (!r) return res.status(404).json({ error: 'This question is no longer kept.' });
    res.json({ ...r, spend: spendState(), warning: r.status === 'running' ? null : pendingWarning() });
  });
  app.delete('/api/asks/:id', (req, res) => res.json({ ok: deleteAsk(db, req.params.id) }));
  // Ask (owner 2026-12-23): one box for every question, answered from My Vault, the Internet or Both (server/questions.js).
  app.get('/api/questions', (req, res) => res.json({ items: listQuestions(db), levels: askLevels(), cost: researchCost(db), spend: spendState(), warning: pendingWarning() }));
  app.post('/api/questions', express.json({ limit: '4kb' }), (req, res, next) => {
    try { res.json({ ...startQuestion(db, req.body || {}, { build: COMMIT, log }), spend: spendState() }); }
    catch (err) { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); }
  });
  app.get('/api/questions/:key', (req, res) => {
    const q = getQuestion(db, req.params.key);
    if (!q) return res.status(404).json({ error: 'This question is no longer kept.' });
    const cost = researchCost(db);
    res.json({ ...q, online: q.online && { ...q.online, cost, check_each: CHECK_USD_EACH } });
  });
  app.delete('/api/questions/:key', (req, res) => res.json({ ok: deleteQuestion(db, req.params.key) }));

  // Look Up Someone: the vault first (free), then the web (paid, through ai.js). Nothing is saved here;
  // the screen draws the chart and the owner taps Save to Vault (PUT /api/quick/save).
  // A picture of each one found, free: Wikidata + Commons first (lookup-photos.js), then the share picture of a page the
  // search returned (web-photos.js, owner 2026-12-23). Each is asked once per search and kept with it (`kept` = a search
  // already in the table, rewritten when a picture was looked for).
  async function pictures(r, kept) {
    if (!(r.people || []).length) return;
    const before = `${r.photos_checked}|${r.web_photos_checked}`;
    if (!r.photos_checked) { await addLookupPhotos(paths.photos, r.people); r.photos_checked = true; }
    if (!r.web_photos_checked) { await addWebPhotos(paths.photos, r.people); r.web_photos_checked = true; }
    if (kept && before !== `${r.photos_checked}|${r.web_photos_checked}`) keepLookupResult(db, r.id, r);
  }
  // Stop (owner 2026-12-29): the phone names each thing it sends off (`run`) and Stop names it back. A dropped connection
  // never stops anything: that answer is paid for and kept in Past Searches.
  const runs = new Map(), stopEarly = new Set(); // stopEarly: a Stop that overtook its own search on a slow connection
  const stoppableRun = async (run, job) => {
    const id = String(run || '').slice(0, 60);
    if (!id) return job();
    const c = new AbortController();
    if (stopEarly.delete(id)) c.abort();
    runs.set(id, c);
    try { return await stoppable(c.signal, job); } finally { runs.delete(id); }
  };
  app.post('/api/lookup/stop', express.json({ limit: '1kb' }), (req, res) => {
    const id = String((req.body || {}).run || '').slice(0, 60), c = runs.get(id);
    if (c) c.abort();
    else if (id) { stopEarly.add(id); if (stopEarly.size > 50) stopEarly.delete(stopEarly.values().next().value); }
    res.json({ stopping: !!c }); // false = it had just finished (or has not arrived yet)
  });
  app.post('/api/lookup', express.json({ limit: '4kb' }), async (req, res, next) => {
    const body = req.body || {};
    try {
      if (!body.web) {
        const vault = vaultMatches(db, body.query);
        if (vault.length) return res.json({ query: String(body.query || '').trim(), vault, people: null, spend: spendState() });
      }
      // The same words searched before: the kept answer, free, unless a new search was asked for (Search Again).
      const saved = body.fresh ? null : savedLookup(db, body.query);
      if (saved) await pictures(saved, true);
      if (saved) return res.json({ ...saved, saved: true, spend: spendState() });
      const r = await stoppableRun(body.run, () => lookupPerson(db, body.query));
      // A picture of each one found (server/lookup-photos.js, free); kept with the search so a past one shows it too.
      await pictures(r, false);
      rememberLookup({ query: r.query, people: r.people, note: r.note, searches: r.searches, pages: r.pages, usd: r.usd });
      const id = storeLookup(db, r, COMMIT);
      log(`lookup #${id}: ${r.people.length} people, ${r.searches} searches, ${r.pages || 0} pages, ${r.calls} calls, $${r.usd}`);
      res.json({ ...r, id, reader: aiSettings().reader_set, spend: spendState(), warning: pendingWarning() });
    } catch (err) {
      if (err instanceof AiStopped) { log(`lookup stopped by the owner, about $${err.usd}`); rememberLookup({ query: String(body.query || '').slice(0, 200), stopped: true }); return res.json({ stopped: true, usd: err.usd }); }
      if (err instanceof AiError) { rememberLookup({ query: String(body.query || '').slice(0, 200), error: err.message }); return res.status(400).json({ error: err.message }); }
      next(err);
    }
  });

  // Past searches: the list (newest first), one opened again (free, nothing re-searched), one removed.
  app.get('/api/lookups', (req, res) => res.json({ items: pastLookups(db) }));
  app.get('/api/lookups/:id', async (req, res) => {
    const r = pastLookup(db, Number(req.params.id));
    if (!r) return res.status(404).json({ error: 'That past search is gone.' });
    // A search kept before pictures were looked for (2026-12-10) gets them the first time it is opened, once.
    await pictures(r, true);
    res.json(r);
  });
  // Ask a Question under a kept search (owner 2026-12-13): paid (web search when needed), the answer kept with the search.
  app.post('/api/lookups/:id/ask', express.json({ limit: '4kb' }), async (req, res, next) => {
    const question = String((req.body || {}).question || '');
    try {
      const a = await stoppableRun((req.body || {}).run, () => askLookup(db, Number(req.params.id), question));
      log(`lookup #${req.params.id} question: ${a.searches} searches, $${a.usd}`);
      res.json({ ...a, spend: spendState(), warning: pendingWarning() });
    } catch (err) {
      if (err instanceof AiStopped) { log(`lookup #${req.params.id} question stopped by the owner`); rememberLookup({ query: `#${req.params.id}`, question: question.slice(0, 200), stopped: true }); return res.json({ stopped: true }); }
      if (err instanceof AiError) { rememberLookup({ query: `#${req.params.id}`, question: question.slice(0, 200), error: err.message }); return res.status(400).json({ error: err.message }); }
      next(err);
    }
  });
  // Birthday posts on social media for one person of a kept search (owner 2026-12-24, server/social.js): paid, kept with the
  // search. It can take two minutes, longer than a phone holds a connection: the POST only starts it, the GET says how it went.
  const hunts = new Map(); // "id:person" -> { running, run } | { error } | { stopped }
  app.post('/api/lookups/:id/social', express.json({ limit: '4kb' }), (req, res) => {
    const b = req.body || {}, id = Number(req.params.id), idx = Number(b.person) || 0, key = `${id}:${idx}`;
    if (hunts.get(key)?.running) return res.status(202).json({ running: true, run: hunts.get(key).run });
    hunts.set(key, { running: true, run: b.run });
    const said1 = (c) => { const k = c.back[c.back.length - 1], s = c.sure; return `${k.year}: ${k.posts} posts${k.reached ? '' : ' (did not reach that day)'}, ${k.comments} comments, X ${k.x}, ${k.found} wishes kept → ${c.date}, day ${s.day.level}, year ${s.year.level || 'not known'}, $${k.usd}${c.failed ? ` · FAILED: ${c.failed.join(' | ')}` : ''}`; };
    stoppableRun(b.run, () => (b.back ? birthdayYearBack(db, id, idx) : birthdayHunt(db, id, idx, String(b.handle || '')))).then(({ check: c }) => {
      hunts.delete(key);
      if (b.back) { log(`lookup #${id} social, a year back: ${said1(c)}`); rememberLookup({ query: `#${id}`, question: 'Social media, a year back', answer: said1(c), searches: 0, usd: c.back[c.back.length - 1].usd }); return; }
      const read = `Instagram ${c.handle ? `@${c.handle}${c.found ? ' (found)' : ''} ${c.read.instagram} posts, ${c.read.tagged} tagged` : `no account${c.account ? ` (${c.account})` : ''}`}, X ${c.read.x}${c.read.facebook === null ? '' : `, Facebook ${c.read.facebook}`}`;
      log(`lookup #${id} social: ${read}, ${c.lines} birthday lines, ${c.date || 'no date'}, $${c.usd}${c.failed ? ` · FAILED: ${c.failed.join(' | ')}` : ''}`);
      rememberLookup({ query: `#${id}`, question: 'Social media birthday posts', answer: `${read}, ${c.lines} birthday lines → ${c.date ? `${c.date} on ${c.site} (${c.what})` : 'no date'}${c.note ? ` · ${c.note}` : ''}${c.failed ? ` · FAILED: ${c.failed.join(' | ')}` : ''}`, searches: 0, usd: c.usd });
    }, (err) => {
      if (err instanceof AiStopped) { hunts.set(key, { stopped: true }); log(`lookup #${id} social stopped by the owner`); rememberLookup({ query: `#${id}`, question: 'Social media birthday posts', stopped: true }); return; }
      const said = err instanceof AiError ? err.message : 'Something went wrong on the server.';
      hunts.set(key, { error: said });
      log(`lookup #${id} social FAILED: ${err instanceof AiError ? said : err && err.stack ? err.stack : err}`);
      rememberLookup({ query: `#${id}`, question: 'Social media birthday posts', error: said });
    });
    res.status(202).json({ running: true, run: b.run });
  });
  app.get('/api/lookups/:id/social', (req, res) => {
    const id = Number(req.params.id), idx = Number(req.query.person) || 0, h = hunts.get(`${id}:${idx}`) || {};
    if (h.running) return res.json({ running: true });
    if (h.stopped) { hunts.delete(`${id}:${idx}`); return res.json({ running: false, stopped: true }); }
    if (h.error) { hunts.delete(`${id}:${idx}`); return res.json({ running: false, error: h.error }); }
    const r = pastLookup(db, id);
    if (!r || !r.people[idx]) return res.status(404).json({ error: 'That past search is gone.' });
    res.json({ running: false, person: r.people[idx], spend: spendState(), warning: pendingWarning() });
  });
  app.delete('/api/lookups/:id', (req, res) => {
    if (!deleteLookup(db, Number(req.params.id))) return res.status(404).json({ error: 'That past search is gone.' });
    res.json({ ok: true });
  });

  // Research a Group (server/research.js): a category searched on the web (paid), kept, and counted against the
  // vault (free). Nothing is saved to the vault here; the screen draws the charts and the owner taps Save to Vault.
  const aiFail = (res, next) => (err) => { if (err instanceof AiError) return res.status(400).json({ error: err.message }); next(err); };
  const interrupted = recoverResearch(db);
  if (interrupted) log(`research: ${interrupted} search(es) were running at the restart; what they found is kept`);
  app.get('/api/research', (req, res) => res.json({ running: researchRunning(), items: pastResearch(db), levels: askLevels(), cost: researchCost(db), summary_cost: summaryEstimate(db), spend: spendState() }));
  // Starts the search on the server and answers at once: the phone watches it (GET /api/research/:id), so leaving
  // the app or a dropped connection loses nothing.
  app.post('/api/research', express.json({ limit: '4kb' }), (req, res, next) => {
    // A category the owner already researched opens that research (to add to it) instead of starting a twin.
    const have = (req.body || {}).fresh ? null : findResearch(db, (req.body || {}).query);
    if (have) return res.json({ id: have, existing: true, spend: spendState() });
    try { res.json({ id: startResearch(db, (req.body || {}).query, { build: COMMIT, log, level: String((req.body || {}).level || 'quick') }), spend: spendState() }); } catch (err) { aiFail(res, next)(err); }
  });
  app.post('/api/research/:id/more', express.json({ limit: '2kb' }), (req, res, next) => {
    const id = researchId(req, res); if (id === null) return;
    const b = req.body || {};
    try { if (b.reopen) reopenResearch(db, id); else moreResearch(db, id, { log, angle: String(b.angle || ''), auto: !!b.auto, keep: !!b.keep }); res.json({ ok: true }); } catch (err) { aiFail(res, next)(err); }
  });
  // The plan's question answered, or What Counts written in the owner's words.
  app.post('/api/research/:id/answer', express.json({ limit: '4kb' }), (req, res, next) => {
    const id = researchId(req, res); if (id === null) return;
    try { answerResearch(db, id, req.body || {}, { log }); res.json({ ok: true }); } catch (err) { aiFail(res, next)(err); }
  });
  app.post('/api/research/:id/database', (req, res, next) => { const id = researchId(req, res); if (id === null) return; try { addFromDatabase(db, id, { log }); res.json({ ok: true }); } catch (err) { aiFail(res, next)(err); } });
  app.post('/api/research/:id/fits', (req, res, next) => { const id = researchId(req, res); if (id === null) return; try { checkFits(db, id, { log }); res.json({ ok: true }); } catch (err) { aiFail(res, next)(err); } });
  app.post('/api/research/:id/check', (req, res, next) => {
    const id = researchId(req, res); if (id === null) return;
    try { checkDates(db, id, { log }); res.json({ ok: true }); } catch (err) { aiFail(res, next)(err); }
  });
  app.post('/api/research/:id/close', (req, res) => { const id = researchId(req, res); if (id === null) return; closeResearch(db, id); res.json({ ok: true }); });
  const researchId = (req, res) => { const id = Number(req.params.id); if (!Number.isInteger(id) || !getResearch(db, id)) { res.status(404).json({ error: 'That research is gone.' }); return null; } return id; };
  app.get('/api/research/:id', (req, res) => { const id = researchId(req, res); if (id !== null) res.json({ ...getResearch(db, id), answer_key: keyOfResearch(db, id), cost: researchCost(db), check_each: CHECK_USD_EACH, summary_cost: summaryEstimate(db), spend: spendState() }); });
  app.get('/api/research/:id/shares', (req, res) => { const id = researchId(req, res); if (id !== null) res.json(researchShares(db, id)); });
  app.put('/api/research/:id/off', express.json({ limit: '20kb' }), (req, res) => { const id = researchId(req, res); if (id === null) return; setOff(db, id, req.body || {}); res.json({ ok: true }); });
  app.put('/api/research/:id/person/:ref', express.json({ limit: '4kb' }), (req, res, next) => {
    const id = researchId(req, res); if (id === null) return;
    try { const r = fixPerson(db, id, Number(req.params.ref), req.body || {}); if (!r) return res.status(404).json({ error: 'That person is not in this research.' }); res.json(r); } catch (err) { aiFail(res, next)(err); }
  });
  app.post('/api/research/:id/summary', express.json({ limit: '1kb' }), async (req, res, next) => {
    const id = researchId(req, res); if (id === null) return;
    try { const summary = await writeSummary(db, id, { again: !!(req.body && req.body.again) }); if (summary.usd) log(`research #${id} summary: $${summary.usd}`); res.json({ summary, spend: spendState(), warning: pendingWarning() }); } catch (err) { aiFail(res, next)(err); }
  });
  app.delete('/api/research/:id', (req, res) => { const id = researchId(req, res); if (id === null) return; deleteResearch(db, id); res.json({ ok: true }); });

  // Status, export, backup
  app.get('/api/status', (req, res) => {
    const report = statusReport(db);
    report.usage = usageReport(db, 40);
    report.lost_files = findLostFiles(db);
    report.disk = diskInfo();
    report.version = appVersion();
    report.commit = COMMIT;
    report.updates = deployGuard();
    report.positions = inputStats(db);
    report.positions.check = (({ tags, agree, disagree, unknown }) => ({ tags, agree, disagree, unknown }))(tagCheck(db));
    report.ai = aiSettings();
    res.json(report);
  });
  app.get('/api/export/tags.json', (req, res) => {
    res.setHeader('Content-Disposition', `attachment; filename="chart-vault-tags-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json(exportTags(db));
  });
  app.post('/api/backup/run', async (req, res, next) => {
    try { res.json(await runBackup(db, log)); } catch (err) { next(err); }
  });
  app.get('/api/backup/download', async (req, res, next) => {
    try { await streamZip(db, res); } catch (err) { next(err); }
  });

  // Is the auto-deploy script that cron runs the same as the repo copy?
  app.get('/api/deploy-guard', (req, res) => res.json(deployGuard({ logLines: 10 })));

  // Plain-text state for Claude (tools/report.mjs). Password required like everything else.
  app.get('/api/debug/snapshot', (req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(snapshot(db, { scope: String(req.query.scope || 'full'), id: req.query.id ? String(req.query.id) : null, commit: COMMIT, busy: isBusy(), version: appVersion() }));
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'That file is too big.' });
    log(`error ${req.method} ${req.url}: ${err && err.stack || err}`);
    if (res.headersSent) return res.destroy();
    res.status(500).json({ error: 'Something went wrong on the server. Nothing was changed.' });
  });
  return app;
}

let lastUpload = 0;
// Busy while a backup runs or a file arrived in the last 20 seconds.
function isBusy() { return isBackupRunning() || Date.now() - lastUpload < 20_000 || researchRunning() > 0 || cardsWriting() > 0 || asksRunning() > 0; } // a paid web search in flight is never thrown away by a deploy
function appVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(config.root, 'package.json'), 'utf8')).version; } catch { return '?'; }
}
function diskInfo() {
  try {
    const s = fs.statfsSync(config.dataDir);
    return { free_bytes: s.bavail * s.bsize, total_bytes: s.blocks * s.bsize };
  } catch { return null; }
}
