// Plain-text picture of what the app is doing, for Claude to read with
// tools/report.mjs. Never includes the password or the cookie secret.
import { pushReport } from './push.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { config, paths } from './config.js';
import { statusReport, getImage, usageReport } from './queries.js';
import { recentLogs } from './logbuf.js';
import { fullPathFor, thumbPathFor } from './storage.js';
import { deployGuard } from './deployguard.js';
import { getMyChart } from './mychart.js';
import { titleStats } from './titles.js';
import { inputStats, tagCheck, chartsWithoutInputs, getInputs, valuesFor, chartLabel } from './positions.js';
import { aiReport, redact } from './ai.js';
import { lookupReport } from './lookup.js';
import { researchReport } from './research.js';
import { askReport } from './ask.js';
import { listDeleted, findDuplicates } from './trash.js';
import { peopleReport, personFor } from './people.js';
import { photosReport } from './photos.js';
import { lookupPhotosReport } from './lookup-photos.js';
import { webPhotosReport } from './web-photos.js';
import { chartPhotosReport } from './chart-photo.js';
import { comboReport } from './combo-notes.js';
import { noteCount } from './notes.js';

const started = Date.now();
const fmtB = (b) => (b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round((b || 0) / 1e3) + ' KB');

function blank(text) {
  // Belt and braces: if the password ever shows up in a log line, hide it.
  if (!config.webToken) return text;
  return text.split(config.webToken).join('[password]');
}

export function snapshot(db, { scope = 'full', id = null, commit = 'unknown', busy = false, version = '' } = {}) {
  const out = [];
  const line = (...a) => out.push(a.join(''));
  const s = statusReport(db);

  if (id !== null && id !== '') {
    const row = /^\d+$/.test(id) ? db.prepare('SELECT id FROM images WHERE id = ?').get(Number(id)) : db.prepare('SELECT id FROM images WHERE filename = ?').get(id);
    const img = row && getImage(db, row.id);
    if (!img) { line(`No chart with id or filename "${id}".`); return out.join('\n'); }
    const raw = db.prepare('SELECT * FROM images WHERE id = ?').get(img.id);
    line(`CHART ${img.id}: ${img.filename}`);
    line(`taken: ${img.taken_at || 'unknown'}   uploaded: ${img.uploaded_at ? `${img.uploaded_at} by build ${raw.uploaded_build || 'unknown'}` : 'no'}`);
    line(`file: ${img.has_file ? `${raw.stored_path} (${fmtB(img.size)}, ${img.width}x${img.height}, sha256 ${img.sha256})` : 'none yet'}`);
    if (img.has_file) line(`on disk: image ${fs.existsSync(fullPathFor(raw)) ? 'yes' : 'MISSING'}, thumb ${thumbPathFor(raw) && fs.existsSync(thumbPathFor(raw)) ? 'yes' : 'missing'}`);
    line(`name: ${img.title ? `"${img.title}"` : '(none)'} (source ${img.title_source || 'none'}${img.title_check ? ', owner still to check' : ''})`);
    line(`tags (${img.tags.length}): ${img.tags.map((t) => `${t.name}[${t.kind}${t.source === 'app' ? ',app' : ''}]`).join(', ')}`);
    const removed = db.prepare('SELECT t.name, r.removed_at FROM removed_tags r JOIN tags t ON t.id = r.tag_id WHERE r.image_id = ?').all(img.id);
    if (removed.length) line(`removed in app: ${removed.map((r) => `${r.name} (${r.removed_at})`).join(', ')}`);
    line(`phone paths: ${img.paths.join(' | ')}`);
    const inp = getInputs(db, img.id);
    if (!inp) line('inputs: none (name and date not read yet; no position search for this chart)');
    else {
      line(`inputs: ${inp.day ?? '?'}.${inp.month ?? '?'}.${inp.year ?? '?'} "${inp.name}" (source ${inp.source}, build ${inp.build || 'unknown'}, ${inp.updated_at})`);
      for (const c of valuesFor(db, img.id)) line(`  ${c.label}: ${c.values.map((v) => `${v.label}${v.n ? ' ' + (v.n + 1) : ''} ${v.text}`).join(' · ')}`);
    }
    const who = personFor(db, img.id);
    line(`person: ${who ? `${who.kind}, ${who.summary || ''} [${[...who.fields, ...who.flags].join(', ')}] fame ${who.fame ?? '?'}${who.checked ? '' : ' (from memory, not searched)'}${who.note ? ` NOTE: ${who.note}` : ''}` : 'no researched facts'}`);
    const rd = db.prepare('SELECT kind, question, model, usd, build, created_at, length(text) AS chars FROM readings WHERE image_id = ? ORDER BY id').all(img.id);
    line(`ai readings: ${rd.length ? rd.map((r) => `${r.kind}${r.question ? ` "${r.question}"` : ''} by ${r.model} build ${r.build || '?'} $${r.usd} ${r.chars} chars ${r.created_at}`).join(' | ') : 'none'}`);
    return redact(out.join('\n'));
  }

  line('CHART VAULT SNAPSHOT  ', new Date().toISOString());
  line(`version ${version} commit ${commit}  up ${Math.round((Date.now() - started) / 60000)} min  busy ${busy}`);
  line(`data dir ${config.dataDir}  backup dir ${config.backupDir}  port ${config.port}  schema ${db.pragma('user_version', { simple: true })}  password ${config.webToken ? 'set' : 'NOT SET'}`);
  const g = deployGuard({ logLines: scope === 'short' ? 3 : 15 });
  line(`auto-update: ${g.state} (${g.installed_path}), last check ${g.last_check_seconds_ago === null ? 'never' : `${g.last_check_seconds_ago}s ago`}. ${g.note}`);
  for (const l of g.log_tail) line('  deploy log: ', blank(l));
  line(`memory: this copy ${fmtB(process.memoryUsage().rss)}; server ${fmtB(os.freemem())} free of ${fmtB(os.totalmem())}`);
  if (s.disk) line(`disk free ${fmtB(s.disk.free_bytes)} of ${fmtB(s.disk.total_bytes)}`);
  const me = getMyChart();
  line(`My chart: ${me.day ? `${me.name || '(no name)'} ${me.day}.${me.month}.${me.year}` : 'not set'}`);
  line('');
  line('COUNTS');
  line(`charts with tags ${s.images}   uploaded ${s.uploaded}   missing screenshot ${s.missing_count}   archetype pics ${s.archetypes} (${s.archetypes_uploaded} uploaded)`);
  line(`distinct tags ${s.tags}   image-tag links ${s.links}   added in app ${s.added_in_app}   removed in app ${s.removed_in_app}`);
  line(`screenshot bytes ${fmtB(s.bytes)}   lost files (recorded but not on disk) ${s.lost_files ? s.lost_files.length : 0}`);
  const ts = titleStats(db);
  line(`chart names: ${ts.named} named (${ts.by_owner} by the owner)   ${ts.unnamed} without a name   ${ts.to_check} waiting for the owner to check   people with a note ${noteCount(db)}`);
  const deleted = listDeleted(db), dups = findDuplicates(db);
  line(`deleted charts (in the trash, restorable) ${deleted.length}   possible duplicates: ${dups.groups.length} groups (${dups.groups.filter((g) => g.why === 'same picture').length} same picture), ${dups.kept} kept on purpose`);
  for (const d of deleted.slice(0, 10)) line(`  deleted ${d.deleted_at} build ${d.build || '?'} ${d.filename} "${d.title || ''}" ${d.reason ? `(${d.reason})` : ''}`);
  line('');
  const used = usageReport(db, scope === 'short' ? 15 : 60);
  line(`WHAT YOU USE MOST (${used.length} names; counts only, never what was typed)`);
  for (const u of used) line(`  ${u.name} ${u.count}  last ${u.last_at}`);
  if (!used.length) line('  nothing counted yet');
  line('');
  line('LAST IMPORT ', s.last_import ? `${s.last_import.imported_at} build ${s.last_import.build || 'unknown'} ${s.last_import.filename}: rows ${s.last_import.rows}, images ${s.last_import.images_in_file}, new images ${s.last_import.new_images}, new tags ${s.last_import.new_tags}, new links ${s.last_import.new_links}, skipped removed ${s.last_import.skipped_removed}` : 'none');
  line('LAST BACKUP ', s.last_backup ? `${s.last_backup} ${s.last_backup_result}` : 'none');
  line('');
  const recentUp = db.prepare('SELECT id, filename, uploaded_at, uploaded_build, size FROM images WHERE uploaded_at IS NOT NULL ORDER BY uploaded_at DESC LIMIT 10').all();
  line('RECENT UPLOADS');
  for (const r of recentUp) line(`  ${r.uploaded_at} build ${r.uploaded_build || 'unknown'} #${r.id} ${r.filename} ${fmtB(r.size)}`);
  if (!recentUp.length) line('  none');
  const recentTags = db.prepare(`SELECT it.created_at, i.id, i.filename, t.name FROM image_tags it JOIN images i ON i.id = it.image_id JOIN tags t ON t.id = it.tag_id
    WHERE it.source = 'app' ORDER BY it.created_at DESC LIMIT 10`).all();
  const recentRemoved = db.prepare(`SELECT r.removed_at, i.id, i.filename, t.name FROM removed_tags r JOIN images i ON i.id = r.image_id JOIN tags t ON t.id = r.tag_id
    ORDER BY r.removed_at DESC LIMIT 10`).all();
  line('RECENT TAG EDITS IN APP');
  for (const r of recentTags) line(`  ${r.created_at} added "${r.name}" to #${r.id} ${r.filename}`);
  for (const r of recentRemoved) line(`  ${r.removed_at} removed "${r.name}" from #${r.id} ${r.filename}`);
  if (!recentTags.length && !recentRemoved.length) line('  none');
  line('');
  const ps = inputStats(db), check = tagCheck(db);
  line('POSITION SEARCH (name + date read for a chart -> every position computed; see server/positions.js)');
  line(`charts with inputs ${ps.with_inputs} of ${ps.charts} (full date ${ps.with_date}; by source ${Object.entries(ps.by_source).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'})   without inputs ${ps.without_inputs}   stored numbers ${ps.values}`);
  line(`owner's position tags checked against the computed charts: ${check.tags} tags, agree ${check.agree}, DISAGREE ${check.disagree}, unknown code ${check.unknown}`);
  line(`DRAWN CHARTS: ${ps.with_inputs} charts are drawn by the app from their name and date (grid, viewer, Compare); ${ps.without_inputs} still show the screenshot and wait for the owner (Settings -> Charts Still Showing the Screenshot). Remind the owner.`);
  if (scope !== 'short') {
    for (const d of check.disagreeing.slice(0, 200)) line(`  disagree: #${d.id} ${d.filename} tag "${d.tag}"`);
    const none = chartsWithoutInputs(db);
    line(`CHARTS WITHOUT INPUTS (${none.length})`);
    for (const r of none) line(`  #${r.id} ${r.filename}${r.has_file ? '' : ' (no file)'}`);
  }
  line('');
  for (const l of peopleReport(db)) line(l);
  for (const l of photosReport(paths.photos)) line(l);
  for (const l of lookupPhotosReport()) line(l);
  for (const l of webPhotosReport()) line(l);
  for (const l of chartPhotosReport(db)) line(l);
  for (const l of comboReport()) line(l);
  line('');
  for (const l of aiReport()) line(l);
  line(`NOTIFICATIONS: ${pushReport()}`);
  for (const l of lookupReport(db)) line(redact(l));
  for (const l of researchReport(db)) line(redact(l));
  for (const l of askReport(db)) line(redact(l));
  const rc = db.prepare("SELECT count(*) c, sum(kind = 'reading') r, sum(kind = 'answer') a, round(sum(usd), 4) usd FROM readings").get();
  line(`stored readings: ${rc.r || 0} readings, ${rc.a || 0} answers, $${rc.usd || 0} all time`);
  line('');
  const n = scope === 'short' ? 20 : 300;
  line(`LAST ${n} LOG LINES`);
  for (const l of recentLogs(n)) line('  ', blank(l));

  if (scope !== 'short') {
    line('');
    const byMonth = new Map();
    for (const m of s.missing) { const k = (/^Screenshot_(\d{6})/.exec(m.filename) || [])[1] || 'other'; byMonth.set(k, (byMonth.get(k) || 0) + 1); }
    line(`MISSING SCREENSHOTS BY MONTH (${s.missing_count})`);
    for (const [k, v] of [...byMonth.entries()].sort()) line(`  ${k} ${v}`);
    line('');
    line('MISSING SCREENSHOT FILENAMES');
    for (const m of s.missing) line('  ', m.filename);
    if (s.lost_files && s.lost_files.length) { line(''); line('LOST FILES'); for (const f of s.lost_files) line('  ', f); }
    line('');
    const topTags = db.prepare('SELECT t.name, t.kind, count(it.image_id) c FROM tags t JOIN image_tags it ON it.tag_id = t.id GROUP BY t.id ORDER BY c DESC LIMIT 40').all();
    line('TOP 40 TAGS');
    for (const t of topTags) line(`  ${t.name} [${t.kind}] ${t.c}`);
    line('');
    const imports = db.prepare('SELECT * FROM imports ORDER BY id DESC LIMIT 10').all();
    line('IMPORT HISTORY');
    for (const i of imports) line(`  ${i.imported_at} build ${i.build || 'unknown'} ${i.filename}: +${i.new_images} images, +${i.new_tags} tags, +${i.new_links} links, skipped ${i.skipped_removed}`);
    line('');
    const newest = db.prepare('SELECT id, filename, taken_at, (stored_path IS NOT NULL) f FROM images ORDER BY (taken_at IS NULL), taken_at DESC, id DESC LIMIT 15').all();
    line('NEWEST 15 CHARTS (what Browse shows first)');
    for (const r of newest) line(`  #${r.id} ${r.filename} ${r.taken_at || ''} ${r.f ? 'file' : 'NO FILE'}`);
    line('');
    line('FOLDERS');
    for (const d of [paths.images, paths.thumbs, config.backupDir]) {
      try { line(`  ${d}: ${fs.readdirSync(d).filter((f) => !f.startsWith('.')).length} entries`); } catch { line(`  ${d}: missing`); }
    }
  }
  return redact(out.join('\n'));
}
