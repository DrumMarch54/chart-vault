// What the course says about two numbers together, WHEREVER it is written (owner 2026-12-07: press and hold two numbers
// and "it should pop up what information you have from the source material about that combination ... Yes, I understand
// it's for the mind center, but it will be useful. The combination document is really useful in general").
// The Main Combo Guide writes every pair by FAMILY ("2 + 6 Combinations (and 11/2 + 6, 2 + 15/6, etc.)") and by place
// (General, In the Mind Center, In an Aura ...): the whole family section is shown as written, each place under its own
// heading so the reader sees where a line belongs. Then the lines other course files open on the pair, each with its
// file, and the two numbers the pair makes side by side with their names from the owner's number guides. No AI, free.
//
//   pairCourse(a, b) -> { guide: { source, title, heading, groups: [{ title, points }] } | null,
//                         more: [{ text, from }], made: [{ text, name }] }
import fs from 'node:fs';
import { knowledgeIndex } from './knowledge.js';
import { guideFor } from './meaning.js';

const GUIDE = new URL('../knowledge/raw/main-combo-guide.md', import.meta.url);
const ds = (n) => { n = Number(n); while (n > 9) n = String(n).split('').reduce((a, d) => a + Number(d), 0); return n; };
const fmt = (n) => (n > 9 ? `${n}/${ds(n)}` : String(n));

// The guide's family sections: "### **2 + 6 Combinations (and ...)**" -> { '2+6': { heading, groups } }. Sections with
// three numbers or a word ("3 + 5 + 8", "6 + Unbalanced Numbers") are not a pair's own and are left out.
let FAMILIES = null;
function families() {
  if (FAMILIES) return FAMILIES;
  FAMILIES = new Map();
  let text = '';
  try { text = fs.readFileSync(GUIDE, 'utf8'); } catch { return FAMILIES; }
  let cur = null, group = null;
  for (const line of text.split('\n')) {
    const head = /^#{2,4}\s+\**(.+?)\**\s*$/.exec(line);
    if (head) {
      const m = /^(\d) \+ (\d) Combinations\b/.exec(head[1]);
      cur = m ? { heading: head[1], groups: [] } : null; group = null;
      if (m) FAMILIES.set(`${m[1]}+${m[2]}`, cur);
      continue;
    }
    if (!cur) continue;
    const b = /^(\s*)[-*•]\s+(.*\S)\s*$/.exec(line);
    if (!b) continue;
    const item = b[2];
    const title = b[1].length <= 2 ? /^\*\*(.+?):?\*\*:?$/.exec(item) : null;
    if (title) { group = { title: title[1].replace(/:$/, ''), points: [] }; cur.groups.push(group); continue; }
    if (!group) { group = { title: '', points: [] }; cur.groups.push(group); }
    group.points.push(item.replace(/(?<!\*)\*(?!\*)([^*]+)\*(?!\*)/g, '$1')); // *italics* read plain; **bold** stays
  }
  for (const f of FAMILIES.values()) f.groups = f.groups.filter((g) => g.points.length);
  return FAMILIES;
}

// Lines in the course's other files that open on the pair ("6 and 11/2 ...", "15/6 + 11/2"), by family.
const SOURCES = /^(combos-number-notes|name-chart-mind-and-emotion-centers|name-numeroscopes-book|psyche-|relations-book|lecture-relationship|main-combo-guide)/;
export function pairLines(a, b) {
  const k = knowledgeIndex();
  const alt = (n) => [...new Set([n, ds(n)])].join('|');
  const side = (x, y) => `(?<![\\d/])(?:${alt(x)})(?:/\\d)?\\s*(?:and|\\+|&|with|beside|next to)\\s*(?:${alt(y)})(?:/\\d)?(?![\\d])`;
  const re = new RegExp(`${side(a, b)}|${side(b, a)}`);
  const out = [], seen = new Set();
  for (const c of k.chunks) {
    if (!SOURCES.test(c.source)) continue;
    for (const para of String(c.text).replace(/\*\*/g, '').split(/\n+/)) {
      if (para.length <= 40 || !re.test(para) || seen.has(para)) continue;
      seen.add(para);
      out.push({ source: c.source, title: c.title || c.source, heading: String(c.heading).split(' > ').pop(), text: para });
    }
  }
  return out;
}

export function pairCourse(a, b) {
  a = Number(a); b = Number(b);
  const [x, y] = [ds(a), ds(b)].sort((p, q) => p - q);
  const f = families().get(`${x}+${y}`);
  const guide = f ? { source: 'main-combo-guide', title: 'Main Combo Guide', heading: f.heading, groups: f.groups } : null;
  const more = pairLines(a, b).filter((l) => !l.source.startsWith('main-combo-guide')).slice(0, 8)
    .map((l) => ({ text: l.text.replace(/^\s*[-*•]\s+/, '').slice(0, 700), from: `${l.title} · ${l.heading}`, source: l.source, heading: l.heading }));
  const made = [...new Set([x * 10 + y, y * 10 + x])].map((n) => ({ text: fmt(n), name: (guideFor(n) || {}).name || '' })).filter((m) => m.name);
  return { guide, more, made };
}

// EVERY VERSION OF A PAIR (owner 2026-12-10: "if it's a combination of 7 with 9, then I want to be able to see the
// combination for 16 and 9 as well ... 16 is another octave of 7 ... include everything said about the combination in the
// main combo doc"; design A, `.brain/mockups/combo-family.html`). The guide's whole family section, word for word, sorted
// by the version each point is about ("7 + 9", "16/7 + 9", "16/7 + 18/9"), each keeping the place it is written under.
// A point's version: a "(16/7 + 11/2)" in its place's title, a "**16/7 + 9:**" lead or a lone "**11/2 + 16/7**" line
// (which also holds for the lines after it), else the family's numbers the point names; a point naming none, or only one
// side, carries on the version of the point before it in the same place, else goes under "The Whole Family".
//
//   familyVersions(a, b) -> { source, title, heading, versions: [{ label, nums, places: [{ title, points }] }] } | null
const NUM = /(?<![\d/])(\d{1,2})(?:\/(\d))?(?![\d/])/g;
const LEAD = /^\*\*\s*(\d{1,2}(?:\/\d)?(?:\s*(?:or|\/)\s*\d{1,2}\/\d)?)\s*(?:\+|and|&)\s*(\d{1,2}(?:\/\d)?)\s*:?\s*\*\*\s*:?\s*/;
// The family's numbers a text names, per side, and the version they make ("15/6 + 7"): shared by the family screen
// and by the Together card's sorting (sortPair).
function namer(a, b) {
  const [x, y] = [ds(a), ds(b)].sort((p, q) => p - q);
  const roots = x === y ? [x] : [x, y];
  // the family's numbers named in a text, in the guide's own spelling ("16/7", "9"), per side
  const named = (text) => {
    const side = new Map(roots.map((r) => [r, []]));
    for (const m of String(text).replace(/\*\*/g, '').matchAll(NUM)) {
      const n = Number(m[1]);
      if (n < 1 || (m[2] && ds(n) !== Number(m[2]))) continue;
      if (!m[2] && n > 9 && !/^(1[0-9]|2[0-9]|3[0-9]|4[0-9])$/.test(m[1])) continue;
      const r = ds(n), list = side.get(r);
      if (!list) continue;
      const t = fmt(n);
      if (!list.includes(t)) list.push(t);
    }
    return side;
  };
  const labelOf = (side) => {
    if (x === y) { const l = side.get(x); return l.length >= 2 ? `${l[0]} + ${l[1]}` : l.length === 1 ? `${l[0]} + ${l[0]}` : null; }
    const p = side.get(x), q = side.get(y);
    if (!p.length || !q.length) return null;
    return `${p.join(' or ')} + ${q.join(' or ')}`;
  };
  return { x, y, named, labelOf };
}
export function familyVersions(a, b) {
  const { x, y, named, labelOf } = namer(a, b);
  const f = families().get(`${x}+${y}`);
  if (!f) return null;
  const versions = new Map();
  const put = (label, place, point) => {
    if (!versions.has(label)) versions.set(label, { label, places: [] });
    const v = versions.get(label);
    let pl = v.places.find((p) => p.title === place);
    if (!pl) { pl = { title: place, points: [] }; v.places.push(pl); }
    pl.points.push(point);
  };
  for (const g of f.groups) {
    const fromTitle = labelOf(named((/\(([^)]*\d[^)]*)\)/.exec(g.title) || [])[1] || ''));
    const place = fromTitle ? g.title.replace(/\s*\([^)]*\d[^)]*\)\s*$/, '') : g.title;
    let last = fromTitle;
    for (const raw of g.points) {
      const lone = /^\*\*([^*]+)\*\*:?$/.exec(raw.trim());
      if (lone && /\d/.test(lone[1]) && labelOf(named(lone[1]))) { last = labelOf(named(lone[1])); continue; }
      let point = raw, label = fromTitle;
      const lead = LEAD.exec(raw);
      if (lead) { label = labelOf(named(`${lead[1]} ${lead[2]}`)) || label; point = raw.slice(lead[0].length); }
      if (!label) label = labelOf(named(raw)) || last || 'The Whole Family';
      last = label;
      put(label, place, point);
    }
  }
  const rank = (l) => (l === 'The Whole Family' ? 1e6 : l.split(/\s*\+\s*|\s+or\s+/).reduce((s, t) => s * 100 + parseInt(t, 10), 0));
  const list = [...versions.values()].sort((p, q) => rank(p.label) - rank(q.label));
  return { source: 'main-combo-guide', title: 'Main Combo Guide', heading: f.heading, versions: list };
}

// THE TOGETHER CARD, SORTED BY THE EXACT PAIR (owner 2026-12-22: "we're mixing info about the base digit sum combo with
// what's supposed to be in this example 16/7 combo 15/6"; design A, "Sounds good" 2026-12-25). The points and passages of
// a circle pair are stored once for the whole family (6 + 7 under every version). Each is sorted by the numbers IT names:
//   here       this chart's exact pair (or "15/6 or 6 + 7", which names it), and points that name no version at all
//   none       true when nothing is about the exact pair in this center: the card says so, in plain words
//   elsewhere  the Main Combo Guide's words on the exact pair in OTHER places, each under its place (shown when `none`)
//   others     the other versions, each under its own numbers (folded on the card)
// A point naming no numbers takes the version of the course passage it was written from (two of its long words in the
// passage), else of the point before it; with neither it belongs to the whole family and stays in view. Never reworded.
//   sortPair(a, b, place, bits, passages) -> { own, place, split, none, here: bits | null, elsewhere, others, passages }
const PLACES = { heart: 'Mind Center', solar: 'Emotion Center' };
export const pairPlace = (position) => PLACES[String(position).replace(/Extra$/, '')] || '';
export function sortPair(a, b, place, bits, passages = []) {
  const { x, y, named, labelOf } = namer(a, b);
  const mine = ds(a) <= ds(b) ? [fmt(Number(a)), fmt(Number(b))] : [fmt(Number(b)), fmt(Number(a))];
  const own = `${mine[0]} + ${mine[1]}`;
  // a version label is this chart's when each side lists this chart's number ("15/6 or 6 + 7" names 15/6 + 7)
  const isMine = (label) => { if (!label) return false; const [l, r] = label.split(' + ').map((t) => t.split(' or ')); return x === y ? (l.includes(mine[0]) && r.includes(mine[1])) || (l.includes(mine[1]) && r.includes(mine[0])) : l.includes(mine[0]) && r.includes(mine[1]); };
  const tail = (h) => String(h || '').split(' > ').pop();
  const ps = passages.map((p) => { const version = labelOf(named(tail(p.heading))) || labelOf(named(String(p.text).slice(0, 160))); return { ...p, version, exact: !version || isMine(version) }; });
  const words = (t) => new Set(String(t).toLowerCase().replace(/\*\*/g, '').match(/[a-z]{6,}/g) || []);
  const fromPassage = (t) => { const w = words(t); let best = null, hits = 1; for (const p of ps) { if (!p.version) continue; const pw = words(p.text); const n = [...w].filter((k) => pw.has(k)).length; if (n > hits) { hits = n; best = p.version; } } return best; };
  const here = [], others = new Map();
  for (const g of (bits && bits.groups) || []) {
    const keep = { ...g, points: [], ...(g.cites ? { cites: [] } : {}) };
    let last = null;
    g.points.forEach((t, i) => {
      const label = labelOf(named(t)) || fromPassage(t) || last;
      last = label;
      if (!label || isMine(label)) { keep.points.push(t); if (keep.cites) keep.cites.push(g.cites[i]); return; }
      if (!others.has(label)) others.set(label, { label, points: [], cites: [] });
      others.get(label).points.push(t); others.get(label).cites.push(g.cites ? g.cites[i] : null);
    });
    if (keep.points.length) here.push(keep);
  }
  const fam = familyVersions(a, b);
  const exact = fam ? fam.versions.filter((v) => isMine(v.label)).flatMap((v) => v.places) : [];
  const at = `In the ${place}`;
  // nothing of the stored points is about the exact pair: the guide's own words on it in this center, when it has them
  if (!here.length && place) { const pts = exact.filter((pl) => pl.title === at).flatMap((pl) => pl.points); if (pts.length) here.push({ title: '', points: pts }); }
  const none = !here.length && !ps.some((p) => p.version && p.exact);
  const elsewhere = exact.filter((pl) => pl.title !== at).map((pl) => ({ title: pl.title, points: pl.points }));
  const rank = (l) => l.split(/\s*\+\s*|\s+or\s+/).reduce((n, t) => n * 100 + parseInt(t, 10), 0);
  const list = [...others.values()].sort((p, q) => rank(p.label) - rank(q.label)).map((o) => ({ label: o.label, points: o.points, ...(o.cites.some(Boolean) ? { cites: o.cites } : {}) }));
  const split = list.length > 0 || ps.some((p) => !p.exact) || none;
  return { own, place, split, none, here: here.length ? { groups: here, sources: (bits && bits.sources) || [] } : null, elsewhere, others: list, passages: ps };
}
