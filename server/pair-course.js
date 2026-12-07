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
