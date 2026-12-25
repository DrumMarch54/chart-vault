#!/usr/bin/env node
// The sentences of a person's English Wikipedia article that name a year: what the third pass of BRIEF.md reads to
// date a life event, without loading the whole article. Free, read-only.
//   node tools/people/wiki-lines.mjs "Ozzy Osbourne" 1982 2003      the sentences holding 1982, then those holding 2003
//   node tools/people/wiki-lines.mjs "Adam22" 2018 --max 20         more sentences per year (default 14)
// Prints the article's address first (for `sources`). No article: says so and exits 1.
const args = process.argv.slice(2), mi = args.indexOf('--max'), max = mi >= 0 ? Number(args.splice(mi, 2)[1]) || 14 : 14;
const [name, ...years] = args;
if (!name || !years.length) { console.error('usage: wiki-lines.mjs "<name>" <year> [<year> ...] [--max N]'); process.exit(2); }
const UA = { 'User-Agent': 'research-script/1.0' };
const get = async (url) => { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`Wikipedia answered ${r.status}`); return r.json(); };
const api = 'https://en.wikipedia.org/w/api.php?format=json&';
try {
  let title = name;
  const text = async (t) => { const j = await get(`${api}action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(t)}`); const p = Object.values((j.query && j.query.pages) || {})[0]; return p && p.extract ? { title: p.title, extract: p.extract } : null; };
  let page = await text(title);
  if (!page) { const s = await get(`${api}action=query&list=search&srlimit=1&srsearch=${encodeURIComponent(name)}`); const hit = s.query && s.query.search && s.query.search[0]; if (hit) page = await text(hit.title); }
  if (!page) { console.log(`NO ARTICLE for "${name}"`); process.exit(1); }
  console.log(`ARTICLE: ${page.title}  https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`);
  console.log(`OPENS: ${page.extract.slice(0, 260).replace(/\s+/g, ' ')}`);
  const sentences = page.extract.replace(/\n+/g, ' \n ').split(/(?<=[.!?])\s+(?=[A-Z"(\[])|\n/).map((s) => s.trim()).filter(Boolean);
  for (const y of years) {
    const hits = sentences.filter((s) => new RegExp(`\\b${y}\\b`).test(s));
    console.log(`\n== ${y}: ${hits.length} sentence${hits.length === 1 ? '' : 's'}${hits.length > max ? `, first ${max}` : ''}`);
    for (const s of hits.slice(0, max)) console.log(`- ${s.length > 420 ? s.slice(0, 420) + '…' : s}`);
  }
} catch (err) { console.log(`FAILED: ${err.message}`); process.exit(1); }
