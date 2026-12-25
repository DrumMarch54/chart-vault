#!/usr/bin/env node
// The days found for life events that had only a year or a month (BRIEF.md "Third pass", done again 2026-12-25 with
// wiki-lines.mjs): turns the researchers' answers into ONE more batch file for merge.mjs. A date is never guessed, so
// an answer is kept only when it names an event the seed really holds (same person, same year, same words), is a real
// date inside that year, says more than the seed already does, and agrees with a month the seed already holds.
//   node tools/people/add-dates.mjs <dir with out-*.json> <batch number> [--skip "Title|what starts with" ...]
//   then: node tools/people/merge.mjs. Run again after a merge = a NEW batch number (the seed then holds the earlier dates,
//   so the same number would be rewritten with only the new ones and the earlier dates would be lost).
import fs from 'node:fs';
import path from 'node:path';
import { keyOf } from '../../server/people.js';

const [dir, n, ...rest] = process.argv.slice(2);
if (!dir || !/^\d+$/.test(n || '')) { console.error('usage: add-dates.mjs <dir> <batch number> [--skip "Title|words" ...]'); process.exit(2); }
const skip = rest.filter((x) => x !== '--skip').map((s) => { const [t, w = ''] = s.split('|'); return [keyOf(t), w]; });
const seed = new Map(JSON.parse(fs.readFileSync(new URL('../../server/chart-people.json', import.meta.url), 'utf8')).map((p) => [keyOf(p.title), p]));
const real = (d) => { const m = /^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.exec(d); return !!m && (!m[3] || new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDate() === +m[3]); };
const out = new Map(), why = {}; let kept = 0, days = 0;
const no = (reason, line) => { (why[reason] = why[reason] || []).push(line); };
for (const f of fs.readdirSync(dir).filter((f) => /^out-\d+\.json$/.test(f)).sort()) {
  for (const p of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) {
    const key = keyOf(p.title), rec = seed.get(key);
    if (!rec) { no('no such person', p.title); continue; }
    for (const d of p.dates || []) {
      const line = `${p.title}: ${d.date} ${d.what}`;
      const ev = (rec.events || []).find((e) => e.year === d.year && e.what === d.what);
      if (!ev) { no('no such event (words or year differ)', line); continue; }
      if (!real(String(d.date)) || !String(d.date).startsWith(`${ev.year}-`)) { no('not a real date in the event\'s year', line); continue; }
      if (ev.date && (ev.date.length >= d.date.length || !d.date.startsWith(ev.date))) { no('the seed already says as much, or says another month', `${line} (seed: ${ev.date})`); continue; }
      if (skip.some(([t, w]) => t === key && d.what.startsWith(w))) { no('set aside by hand', line); continue; }
      if (!out.has(key)) out.set(key, { title: rec.title, kind: rec.kind, events: [], sources: [] });
      const o = out.get(key);
      if (o.events.some((e) => e.year === ev.year && e.what === ev.what)) continue;
      o.events.push({ year: ev.year, date: d.date, what: ev.what }); kept++; if (d.date.length === 10) days++;
      // the article is a source only when its own sentence gave the date (a search summary names its outlet in `said`)
      if (/^https:\/\/en\.wikipedia\.org\/wiki\//.test(p.source || '') && !/^web search|search result/i.test(d.said || '') && !o.sources.includes(p.source)) o.sources.push(p.source);
    }
  }
}
const file = new URL(`./out/batch-${n}.json`, import.meta.url).pathname;
fs.writeFileSync(file, `${JSON.stringify([...out.values()], null, 1)}\n`);
console.log(`${kept} dates kept (${days} to the day, ${kept - days} to the month) for ${out.size} people -> ${path.basename(file)}`);
for (const [reason, lines] of Object.entries(why)) { console.log(`\nleft out, ${reason}: ${lines.length}`); for (const l of lines) console.log(`  ${l.slice(0, 150)}`); }
