// What one number means in one position: the course's own words, for a number tapped on a drawn chart (the
// viewer and the Quick Chart). No AI, free, instant. Passages come from the knowledge index (knowledge/index.json,
// server/knowledge.js); the verdict from the balance lists (server/facts.js).
//
//   meaningFor({ chart, position, sum, pair, rel })
//     pair: the numbers that share a center's circle with this one (a mind center main vibration and its extra
//           vibrations). "7 and 13 in the mind center" in the course = main 7, extra 13: the owner's combo tags
//           agree (37 of 38 name the circle, none the auras; checked on the live vault 2026-10-19).
//     rel:  [{ position, sum }] the diamonds behind the tapped number on the same chart (the mental diamond
//           behind a mind center or an upper aura, the outer diamond behind the outer aura, ...). Diamonds are
//           not drawn, so they come with the number that makes them.
//     -> { chart, chartLabel, position, label, sum, ds, text, name, verdict, family,
//          passages: [{ source, title, heading, text }]   the course on this number IN THIS POSITION
//          nameChart: { label, text, passages } | null     a sub-chart center or aura: the name chart's words for it
//          pair: { with: [{ sum, text }], passages } | null  the circle's combination
//          related: [{ chart, position, label, sum, text, name, verdict, passages }] }
//     or null when the position is not in the catalog or the number is not 1-99.
//   countWith(db, chart, position, sum) -> how many vault charts hold that number in that position.
//
// Ranking (lower is better): a source written about this chart first (SOURCES), then the position's topic and
// its own words in the heading (W), then the number named in the heading. A heading or a paragraph that names
// another number too is about a pair or a case, not about this number alone: left out (it may come back under
// the pair). Passages about a NUMBER'S OWN diamond (the course's "small diamond of the number 7", "Big Diamond",
// the Diamond Method book) are never shown: they are about the number, not about a chart's diamond (owner 2026-10-19).
import fs from 'node:fs';
import { POSITIONS, positionLabel, chartLabel } from './positions.js';
import { knowledgeIndex } from './knowledge.js';
import { judge, familyOf, nameOf, fmt } from './facts.js';
import { wordsFor } from './subchart-words.js';
import { listedWordsFor } from './listed-words.js';
import { bookOf } from './books.js';
import { connectionsFor } from './connections.js';
import { neighborsFor } from './neighbors.js';
import { spotWhat } from './spot-what.js';
import { sortPair, pairPlace } from './pair-course.js';

const BY_KEY = new Map(POSITIONS.map((p) => [`${p.chart}.${p.key}`, p]));

// The topics (tools/build-knowledge.mjs TOPICS) that say a passage is about a position: first one counts most.
const ESSENCE = {
  day: ['dayVibration'], month: ['month'], year: ['year'], littleLp: ['lifePath'], bigLp: ['lifePath'],
  nexus: ['nexus', 'essenceDiamonds'], outerAura: ['auras', 'essenceDiamonds'], innerAura: ['auras', 'essenceDiamonds'], topAura: ['essenceDiamonds'],
  outerDiamond: ['essenceDiamonds'], innerDiamond: ['essenceDiamonds'], dharmaDiamond: ['essenceDiamonds'], target: ['essenceDiamonds'], challengeDiamond: ['essenceDiamonds'],
};
const RHOMBUS = {
  first: ['firstName'], middle: ['middleName'], last: ['lastName'], le: ['lifeExpression'], big: ['lifeExpression'], leDiamond: ['lifeExpression'],
  upperLeft: ['auras'], upperRight: ['auras'], lowerLeft: ['auras'], lowerRight: ['auras'],
  heart: ['mindCenter'], heartExtra: ['mindCenter'], mindDiamond: ['mindCenter'], heartSubDiamond: ['mindCenter'], solar: ['emotionCenter'], solarExtra: ['emotionCenter'], emotionDiamond: ['emotionCenter'], solarSubDiamond: ['emotionCenter'],
  publicDiamond: ['firstName', 'dayVibration'], spine: ['spine'], spineDiamond: ['spine'], pillar: ['pillar'], letters: [], mentalFlow: ['mindCenter', 'psyche'],
};
export function topicsFor(chart, position) {
  if (chart === 'essence') return ESSENCE[position] || [];
  let base = RHOMBUS[position] || [];
  if (chart === 'name' && position === 'lowerRight') base = ['loveAura', 'auras'];
  if (chart === 'outer' && position === 'first') return ['psyche'];           // the challenge number (psychic month)
  if (chart === 'inner' && position === 'first') return ['month', 'psyche'];
  if ((chart === 'outer' || chart === 'inner') && position === 'last') return ['year', 'psyche'];
  if (chart === 'vocation' || chart === 'personality') return [...base, chart];
  if (chart === 'outer' || chart === 'inner') return [...base, 'psyche'];
  return base;
}

// Sources written about each chart (knowledge/raw file slugs). A passage from one of these outranks the rest.
const PSY = /^(psyche-|psychic-disorders|nlm-psyche|nlm-outer-psyche|nlm-inner-psyche|nlm-25-26-psyche|lecture-psyche|lecture-interpretations-of-your-psyche|six-themes-book-part-1|name-chart-)/;
const SOURCES = {
  essence: /^(essence-|framework-(?!diamonds)|higher-self-|lecture-positions-in-the-essence|lecture-life-path|nlm-dharma|nlm-dvlp|nlm-day-month|nlm-higher-self|article-dharma|humanity-archetyping)/,
  name: /^(name-chart-|name-numeroscopes-book|name-numeroscope-|six-themes|lecture-name-chart|lecture-rules-for-pure|powerpoint-undernumeroscopes)/,
  vocation: /^(subnumeroscope-interpretation|subvibrations|vocation-chart-|sub-charts-overview|framework-vocation|lecture-vocation|lecture-vowels|powerpoint-undernumeroscopes)/,
  personality: /^(subnumeroscope-interpretation|subvibrations|personality-chart-|sub-charts-overview|framework-vocation|powerpoint-undernumeroscopes)/,
  outer: PSY, inner: PSY,
};
const BUSINESS = /^biz-/;
const TRANSCRIPT = /^(lecture-|facebook-questions|all-chart-videos)/;
const sourceFit = (chart, slug) => (SOURCES[chart] && SOURCES[chart].test(slug) ? 0 : BUSINESS.test(slug) ? 3 : TRANSCRIPT.test(slug) ? 2 : 1);
function sourceWeight(slug) {
  if (/^(book-|essence-codes|essence-book|subnumeroscope-interpretation|name-numeroscopes|subvibrations|psyche-book|guide-|main-combo-guide|number-notes|name-chart-|numbers-1-99-website|numbers-1-9-chart)/.test(slug)) return 3;
  if (/^(lecture-|biz-transcript-|facebook-questions|all-chart-videos)/.test(slug)) return 1;
  return 2;
}
// Which charts a source is written about (SOURCES), and which charts a passage names in its heading or opening.
// A passage about another chart (a vocation heart diamond on the name chart, a name chart aura on the essence's
// outer aura) is left out: the owner reads words in the context they were written for.
const sourceCharts = (slug) => Object.keys(SOURCES).filter((c) => SOURCES[c].test(slug));
const GROUP = { essence: 'essence', name: 'name', vocation: 'vocation', personality: 'personality', outer: 'psyche', inner: 'psyche' };
const CHART_WORDS = {
  vocation: /vocation|heart'?’?s desire/i,
  personality: /personality (?:chart|heart|solar|number|mind|emotion|diamond)|(?:big|little) personality/i,
  essence: /higher[- ]self|essence (?:chart|diamond)/i,
  psyche: /psyche|psychic/i,
  name: /name chart/i,
};
const namesOther = (hay, chart) => { const named = Object.keys(CHART_WORDS).filter((g) => CHART_WORDS[g].test(hay)); return named.length > 0 && !named.includes(GROUP[chart]); };
function otherChart(c, chart) {
  const by = sourceCharts(c.source).map((x) => GROUP[x]);
  if (by.length && !by.includes(GROUP[chart])) return true;
  return namesOther(`${String(c.heading).split(' > ').slice(-2).join(' ')} ${c.text.slice(0, 120)}`, chart);
}
// Sources about combinations: their passages belong under a pair, never under one number alone.
const COMBO_SOURCE = /^(main-combo-guide|combos-number-notes|nlm-charts-only-combos|name-numeroscope-guide-v2)/; // the guide v2 repeats the name numeroscopes book, all positions in one passage
// A number's OWN diamond (its symbol, not a chart's diamond): whole sources and headings about it.
const OWN_DIAMOND_SOURCE = /^(diamond-method|framework-diamonds|lecture-numbers-1-9-diamonds|lecture-diamond-unpacked|lecture-2026-part-\d+-diamonds-and-pyramids)/;
const OWN_DIAMOND = /\b(?:big|little|small) diamond\b|\bnumber \d+\s*[-–]\s*diamond\b|diamond of the number|number \d+ big diamond/i;
const ownDiamond = (c) => OWN_DIAMOND_SOURCE.test(c.source) || OWN_DIAMOND.test(c.heading) || OWN_DIAMOND.test(c.text.slice(0, 300));

// The words a heading uses for a position. Its own word fits best (0); another position's word (a "friends aura"
// passage on the public aura, "outer diamond" on the outer aura, "heart diamond" on the mind center) means the
// passage is about that other position (2); neither, 1.
const W = {
  upperLeft: /brand|public|top left|upper left/i, upperRight: /friends|top right|upper right/i, lowerLeft: /associates|bottom left|lower left|twenties/i, lowerRight: /love|bottom right|lower right|childhood/i,
  heart: /\bMV\b|main vibration|heart (?:center|centre)|mind (?:center|centre)|\bHC\b|\bMC\b/i, heartExtra: /\bSV\b|sub ?vibration|extra vibration|secondary/i,
  solar: /\bMV\b|main vibration|solar plexus(?! diamond)|emotion(?:al)? (?:center|centre)|\bSP\b|\bEC\b/i, solarExtra: /\bSV\b|sub ?vibration|extra vibration|secondary/i,
  mindDiamond: /heart diamond|mental diamond|mind diamond/i, emotionDiamond: /solar plexus diamond|emotional? diamond/i,
  heartSubDiamond: /sub ?diamond|sub ?vibration diamond/i, solarSubDiamond: /sub ?diamond|sub ?vibration diamond/i,
  leDiamond: /name line diamond|life expression diamond/i, publicDiamond: /public diamond/i, spineDiamond: /spine diamond/i,
  first: /first name|challenge|psychic month/i, middle: /middle name/i, last: /last name|surname|family name/i,
  le: /life expression(?! diamond)|heart'?’?s desire|personality number|\bLE\b/i, big: /big (?:life expression|heart|personality)|\bBLE\b/i, pillar: /pillar/i, spine: /spine(?! diamond)/i,
  day: /day vibration|\bDV\b/i, month: /\bmonth/i, year: /\byear/i, littleLp: /(?<!big |higher )life path|\bLP\b/i, bigLp: /big life path|higher life path|\bHLP\b|\bBLP\b/i,
  outerAura: /outer aura/i, outerDiamond: /outer diamond|\bOD\b/i, innerAura: /inner aura/i, innerDiamond: /inner diamond/i,
  topAura: /dharma line|top aura|dharma number/i, dharmaDiamond: /dharma diamond/i, nexus: /nexus|\bDVLP\b|DV-LP|DV\/LP/i, target: /target/i, challengeDiamond: /challenge diamond/i,
};
function wordFit(position, heading) {
  const own = W[position];
  if (own && own.test(heading)) return 0;
  return Object.keys(W).some((p) => p !== position && W[p].test(heading)) ? 2 : 1;
}
// A position's HOME: the documents written about that one position (the owner's scrape docs, and the course
// sections NotebookLM's position map names, .brain/numerology/position-sources.md). A passage from one that names
// the number in its heading is the spot's own words: shown first, whatever its topic words or book. The Superdates
// book is a business book everywhere else, but its appendix sections "Day Vibration N", "Life Path N" and "DVLP N"
// are the course's own per-number texts for the day, the life path and the nexus (owner's map, 2026-10-20); its
// "Outer Diamond" and "Target Number" entries are two digits side by side (day 1, month 2 = "12"), not a sum, so
// they are not this app's numbers and stay out.
const HOME = [
  { keys: ['outer.lowerRight', 'inner.lowerRight'], source: /^psyche-(?:report-)?childhood-aura/ },
  { keys: ['outer.lowerLeft', 'inner.lowerLeft'], source: /^psyche-(?:report-)?twenties-aura/ },
  // The paid tool's personal reports (tools/psyche-reports, owner 2026-11-27: prefer the course's own words for a psyche
  // spot). The report's psyche chart is the OUTER psyche chart; the teenage aura (day + year) is the same number on both.
  { keys: ['outer.upperRight', 'inner.upperRight'], source: /^psyche-report-teenage-aura/ },
  { keys: ['outer.first'], source: /^psyche-report-challenge-number/ },
  { keys: ['outer.pillar'], source: /^psyche-report-pillar/ },
  { keys: ['outer.heart'], source: /^psyche-report-heart-centre/ },
  { keys: ['outer.first'], source: /^nlm-outer-psyche-challenge/ },
  { keys: ['outer.first'], source: /^nlm-psyche-example-15-6-and-5-challenge/, heading: /Outer Challenge/ },
  { keys: ['inner.first'], source: /^nlm-psyche-example-15-6-and-5-challenge/, heading: /Inner Challenge/ },
  { keys: ['inner.first'], source: /^higher-self-month-positions/, heading: /^Month Vibration \d+/ }, // the inner psyche's challenge number is the month vibration
  { keys: ['outer.solar', 'inner.solar'], source: /^psyche-solar-plexus-codes/, heading: /^Code \d/ },
  { keys: ['essence.month'], source: /^higher-self-month-positions/, heading: /^Month Vibration \d+/ },
  { keys: ['essence.topAura', 'essence.dharmaDiamond'], source: /^higher-self-dharma-fusion/, heading: /^Dharma Number \d+/ },
  { keys: ['essence.topAura'], source: /^nlm-dharma$/, heading: /DHARMA NUMBER IS \d+/ }, // NotebookLM's per-number dharma notes (audit 2026-11-27)
  { keys: ['essence.day'], source: /^biz-superdates-int/, heading: /^Day Vibration \d+$/ },
  // Life paths (owner 2026-12-05): the Superdates book's "Life Path N" is the energy of a DAY ("This is a day for deep
  // thought"), not a person's life path: never shown for a person's life path. The Essence book's per-number life path
  // texts (little life path 10-27) and the paid tool's "How to Awaken Higher Life Path Number N" are.
  { keys: ['essence.littleLp', 'essence.bigLp'], source: /^essence-book/, full: /^LIFE PATH NUMBERS > \d+\/\d: /, kindOn: ['essence.bigLp'] },
  { keys: ['essence.bigLp'], source: /^report-higher-life-path/ },
  { keys: ['essence.nexus'], source: /^biz-superdates-int/, heading: /^DVLP \d+$/ },
];
const homeEntry = (chart, position, c) => HOME.find((h) => h.keys.includes(`${chart}.${position}`) && h.source.test(c.source) && (!h.full || h.full.test(String(c.heading))) && (!h.heading || String(c.heading).split(' > ').some((seg) => h.heading.test(seg))));
const homeOf = (chart, position, c) => Boolean(homeEntry(chart, position, c)); // "Day Vibration 1 > Winner Mentality, Luck, Flow, Shine"

const TWO_FORMS = /^name-numeroscopes-book/;

// Which spot a passage is about (owner 2026-11-28: "I don't know exactly what I'm looking at"): 'exact' = the course
// wrote it for this number in THIS spot (the spot's home document, or the spot's own word in the heading, on this
// chart's own documents); 'kind' = a similar spot (any aura, the name line, the digit sum, the name chart's words on a
// sub-chart or psyche spot). The number screen says which, in a box above the words.
const NAME_ONLY = /^(name-chart-|name-numeroscope)/;
export function fitOf(chart, position, c) {
  const heading = String(c.heading || '');
  if (/digit sum of/i.test(heading)) return 'kind';
  const h = homeEntry(chart, position, c);
  if (h) return h.kindOn && h.kindOn.includes(`${chart}.${position}`) ? 'kind' : 'exact'; // the Essence book's life path text on the BIG life path: a similar spot
  if (chart !== 'name' && NAME_ONLY.test(c.source || '')) return 'kind';
  return wordFit(position, heading) === 0 ? 'exact' : 'kind';
}
const withFit = (chart, position, list) => list.map((p) => ({ ...p, fit: fitOf(chart, position, p) }));
const reduce = (n) => { while (n > 9) n = String(n).split('').reduce((a, d) => a + Number(d), 0); return n; };
const numRe = (n) => new RegExp(`(?<![\\d/.:])${n}(?![\\d])`);
// Every number a heading names ("15 and 12 in the mind center" -> 15, 12; "12/3" is one number). Only the heading's
// own line counts, and a numbered part, step or case is not a number ("Appendix 1", "Module 12").
const HEAD_NUMS = /(?<![\d/.:])(\d{1,2})(?:\/\d)?(?![\d])/g;
const headNums = (heading) => [...new Set([...String(heading).split(' > ').pop().replace(/\b(?:appendix|part|step|module|chapter|theme|lesson|week|section|case|example|video)\s+\d+/gi, '').matchAll(HEAD_NUMS)].map((m) => Number(m[1])))];
// A paragraph that opens on two numbers together ("11/2 and 7 in a heart center create ...") is about that pair.
const PAIR_OPEN = /(?<![\d/.:])(\d{1,2})(?:\/\d)?\s*(?:and|\+|&|with)\s*(\d{1,2})(?:\/\d)?(?![\d/])/i;
const paragraphs = (text) => String(text).split(/\n{2,}/);
const openingPair = (p) => { const m = PAIR_OPEN.exec(p.replace(/\*\*/g, '').slice(0, 110)); return m ? [Number(m[1]), Number(m[2])] : null; };
// The text of a passage without the paragraphs that are about a pair not made of these numbers.
// Lists ("- **13/4 + 16/7:** ...") are filtered line by line the same way.
const fits = (p, allowed) => { const pr = openingPair(p.replace(/^\s*[-*•]\s*/, '')); return !pr || pr.every((x) => allowed.has(x)); };
function keepOnly(text, allowed) {
  const out = paragraphs(text).filter((p) => fits(p, allowed)).map((p) => p.split('\n').filter((l) => !/^\s*[-*•]\s/.test(l) || fits(l, allowed)).join('\n'));
  return out.join('\n\n').replace(/(^|\n)\s*-{3,}\s*(?=\n|$)/g, '').trim();
}
const words6 = (text) => { const w = text.toLowerCase().match(/[a-z']+/g) || []; const out = new Set(); for (let i = 0; i + 6 <= w.length; i++) out.add(w.slice(i, i + 6).join(' ')); return out; };
const overlaps = (a, b) => { if (!a.size || !b.size) return false; let n = 0; for (const s of a) if (b.has(s)) n++; return n / Math.min(a.size, b.size) > 0.5; };
const byKey = (a, b) => { for (let j = 0; j < a.key.length; j++) if (a.key[j] !== b.key[j]) return a.key[j] - b.key[j]; return 0; };

// A passage as the screen shows it: the course file, its heading, the text, and (for a course book with page
// marks) the book's short name and the page(s) the words are on, so every card can be checked in the book.
function card(c) {
  const b = bookOf(c.source);
  return { source: c.source, title: c.title, heading: c.heading, text: c.text, ...(b ? { book: b.book } : {}), ...(c.page ? { page: c.page, pageEnd: c.pageEnd || c.page } : {}) };
}
// Take passages in rank order (text already trimmed), skipping near-duplicates and the ones already shown.
function take(list, limit, taken) {
  const out = [];
  for (const c of list) {
    if (out.length >= limit) break;
    if (!c.text || taken.ids.has(c.id) || /^lecture-name-cleanse/.test(c.source)) continue; // never the Name Cleanse lecture (owner 2026-11-27)
    const sh = words6(c.text);
    if (sh.size < 3 && c.text.length < 60) continue;
    if (taken.shingles.some((s) => overlaps(s, sh))) continue;
    taken.ids.add(c.id); taken.shingles.push(sh); out.push(card(c));
  }
  return out;
}

// The short points for a page (knowledge/bits.json): written by a Claude session from the course text, the course's
// words shortened. Key "chart.position:n" or "chart.position:n+partner". Missing file or key = no points.
// A hand-written set may carry "cites" beside "points" (one per point, { book, page } or null): the book page the
// point was shortened from, shown on the point (2026-10-21).
// The file: { sets: { id: { sources, groups } }, pages: { "chart.position:n": id } } (one set per distinct text, many
// pages share one). The older shape { bits: { key: { sources, groups } } } is read too.
let BITS = null;
function loadBits() {
  if (BITS) return BITS;
  try {
    const d = JSON.parse(fs.readFileSync(new URL('../knowledge/bits.json', import.meta.url), 'utf8'));
    const sets = { ...(d.sets || {}) }, pages = { ...(d.pages || {}) }, more = { ...(d.more || {}) };
    for (const [key, b] of Object.entries(d.bits || {})) { sets[`bits/${key}`] = b; pages[key] = `bits/${key}`; }
    BITS = { sets, pages, more };
  } catch { BITS = { sets: {}, pages: {}, more: {} }; }
  return BITS;
}
// A page's points, then the set (or list of sets) "more" names for it (the Diamond Method's path to integration on a day
// page, the name-change booklet's rules on a sub-chart page): its groups come after the page's own.
// The Name Cleanse lecture's groups are never shown (owner 2026-11-27: "just remove all of it").
const CLEANSE = /^hand\/(?:cleanse|path)\//; // and the Diamond Method's path to integration on a day page (owner 2026-11-28: leave it out)
export function bitsFor(key) {
  const { sets, pages, more } = loadBits();
  const list = [pages[key], ...[].concat(more[key] || [])].filter((id) => id && !CLEANSE.test(id)).map((id) => sets[id])
    .map((b) => b && { ...b, groups: b.groups.filter((g) => g.title !== 'Name Cleanse') }).filter((b) => b && b.groups.length);
  if (!list.length) return null;
  const copy = (g) => ({ title: g.title, points: g.points.slice(), ...(g.cites ? { cites: g.cites.map((c) => (c ? { ...c } : null)) } : {}) });
  // several sets with the same heading ("When Choosing a Name" from the booklet and from the lecture) are one card
  const groups = [];
  for (const g of list.flatMap((b) => b.groups.map(copy))) {
    const same = groups.find((x) => x.title === g.title);
    if (!same) { groups.push(g); continue; }
    if (same.cites || g.cites) same.cites = [...(same.cites || same.points.map(() => null)), ...(g.cites || g.points.map(() => null))];
    same.points.push(...g.points);
  }
  return { groups, sources: [...new Set(list.flatMap((b) => b.sources || []))] };
}
// A circle pair: either order, and an extra vibration's page uses its center's pair ("7 and 13" is one pair).
const pairBits = (chart, position, n, p) => { const base = position.replace(/Extra$/, ''); return bitsFor(`${chart}.${base}:${n}+${p}`) || bitsFor(`${chart}.${base}:${p}+${n}`); };

// One heading's whole text: the index cuts a long section into several passages; the page shows it as one card.
function wholeSection(k, i, allowed) {
  const c = k.chunks[i], same = (j) => k.chunks[j] && k.chunks[j].source === c.source && k.chunks[j].heading === c.heading;
  let a = i, b = i;
  while (same(a - 1)) a--;
  while (same(b + 1)) b++;
  const parts = [];
  for (let j = a; j <= b; j++) { const t = allowed ? keepOnly(k.chunks[j].text, allowed) : k.chunks[j].text.trim(); if (t && !/→\s*[-+]?\d+\s*pts/.test(t)) parts.push(t); }
  return { id: `${c.source}#${a}`, source: c.source, title: c.title, heading: c.heading, text: parts.join('\n\n'), page: c.page, pageEnd: k.chunks[b].pageEnd || c.page };
}

// The passages ranked for number n in one position (the specific ones only), each heading's text whole.
function forPosition(k, chart, position, n, taken, { limit = 4 } = {}) {
  const topics = topicsFor(chart, position);
  const alone = new Set([n]);
  const scored = [];
  for (const i of k.about.get(n) || []) {
    const c = k.chunks[i];
    const home = homeOf(chart, position, c);
    if (!home && (ownDiamond(c) || COMBO_SOURCE.test(c.source) || otherChart(c, chart))) continue;
    // a pair or a case: not about n alone. The Name Numeroscopes book writes one entry for two forms of one number
    // ("AURA 5 AND 14/5", "5 AND 14/5 IN THE HEART CENTER"): that is about n (audit 2026-11-27).
    if (headNums(c.heading).some((x) => x !== n && !(TWO_FORMS.test(c.source) && reduce(x) === reduce(n)))) continue;
    // A home passage is about n by its heading: its paragraphs stay whole ("a 9 energy amplified by the super-ego
    // (1 and 8)" is not a pair paragraph). Elsewhere a paragraph that opens on another pair is cut.
    const text = home ? c.text.trim() : keepOnly(c.text, alone);
    if (!text || /→\s*[-+]?\d+\s*pts/.test(text)) continue;
    const has = (t) => c.topics.includes(t);
    const topicFit = topics.length ? (has(topics[0]) ? 0 : 2) + (topics.length > 1 && !has(topics[1]) ? 1 : 0) : 2;
    const wf = wordFit(position, c.heading);
    const named = numRe(n).test(c.heading) ? 0 : /\d/.test(c.heading) ? 2 : 1;
    const sf = sourceFit(chart, c.source);
    // Specific = about this position: its topic, the number in the heading, and either a source written about this
    // chart or the position's own word in the heading. A business book (dates, brands) is never specific here.
    // The love life aura's own topic comes first, but the course's words for the number as ANY aura are its words too
    // (the book's "AURA 17/8"; the other three auras already took them: audit 2026-11-27).
    const topicOk = topics.length && (has(topics[0]) || (topics[0] === 'loveAura' && has('auras')));
    const specific = home || (topicOk && named === 0 && wf < 2 && (wf === 0 || sf === 0) && !BUSINESS.test(c.source));
    scored.push({ c: { ...c, text }, specific, key: [home ? 0 : 1, sf + topicFit + wf, named, text.length < 200 ? 1 : 0, -sourceWeight(c.source), i] });
  }
  scored.sort(byKey);
  const seen = new Set(), whole = [];
  for (const sc of scored) {
    if (!sc.specific) continue;
    const w = wholeSection(k, sc.key[sc.key.length - 1], sc.key[0] === 0 ? null : alone);
    if (seen.has(w.id) || !w.text) continue;
    seen.add(w.id); whole.push(w);
  }
  return take(whole, limit, taken);
}

// A center's circle: the course on n together with one of its partners ("7 and 13 in the mind center"), from the
// heading or from a paragraph that opens on the pair. The exact numbers rank above their digit sums.
function forPair(k, chart, position, n, partners, taken) {
  const topics = topicsFor(chart, position);
  const out = [];
  const seen = new Set();
  for (const p of partners) {
    const exact = new Set([n, p]);
    const loose = new Set([n, p, reduce(n), reduce(p)]);
    const isPair = (pr, set) => pr && pr.every((x) => set.has(x)) && (set === exact ? (pr.includes(n) && pr.includes(p)) || (n === p && pr[0] === n && pr[1] === n) : (pr.some((x) => x === n || x === reduce(n)) && pr.some((x) => x === p || x === reduce(p))));
    for (const num of new Set([n, p, reduce(n), reduce(p)])) for (const i of k.about.get(num) || []) {
      if (seen.has(i)) continue; seen.add(i);
      const c = k.chunks[i];
      if (ownDiamond(c) || BUSINESS.test(c.source) || /^relations-book/.test(c.source) || otherChart(c, chart)) continue;
      const head = String(c.heading).split(' > ').pop();
      const hm = PAIR_OPEN.exec(head);
      const hp = hm ? [Number(hm[1]), Number(hm[2])] : null;
      let text = '', exactness = 1;
      if (isPair(hp, exact) || isPair(hp, loose)) { text = wholeSection(k, i, loose).text; exactness = isPair(hp, exact) ? 0 : 1; }
      else {
        const ps = paragraphs(c.text).filter((q) => isPair(openingPair(q), loose) && !namesOther(q.slice(0, 160), chart));
        if (!ps.length) continue;
        text = ps.join('\n\n'); exactness = ps.some((q) => isPair(openingPair(q), exact)) ? 0 : 1;
      }
      // The point-scoring tables ("15/6 + 9 in vocation chart solar plexus → -10 pts") are a tool, not a reading.
      if (!text || text.length < 60 || namesOther(text.slice(0, 160), chart) || /→\s*[-+]?\d+\s*pts/.test(text)) continue;
      if (topics.length && !c.topics.includes(topics[0])) continue; // "13/4 near 16/7 in an aura" is not the mind center
      const own = 0;
      const wf = wordFit(position.replace(/Extra$/, ''), c.heading);
      if (wf === 2) continue; // about another position ("15 as the love life aura" is not the emotion center)
      out.push({ c: { ...c, text }, key: [exactness + own + wf, sourceFit(chart, c.source), -sourceWeight(c.source), i] });
    }
  }
  out.sort(byKey);
  return take(out.map((s) => s.c), 3, taken);
}

// The owner's own number guides and Number Notes, one entry per number (server/number-guide.json, GENERATED by
// tools/make-number-guide.mjs): what the number is wherever it sits, shown under the spot's own words (owner
// 2026-11-23). Never mixed into a spot's words: it is its own card.
let GUIDE = null;
export function guideFor(n) {
  if (!GUIDE) { try { GUIDE = JSON.parse(fs.readFileSync(new URL('./number-guide.json', import.meta.url), 'utf8')).numbers || {}; } catch { GUIDE = {}; } }
  return GUIDE[n] || null;
}
// Look Up a Number (home tool, owner 2026-12-10): one number in general, with no chart and no spot. The same words
// as "N in General" on the number screen; null for a number outside 1 to 99.
export function numberLookup(n) {
  if (!(Number.isInteger(n) && n >= 1 && n <= 99)) return null;
  return { sum: n, text: fmt(n, reduce(n)), name: nameOf(n), guide: guideFor(n) };
}
// A position's name on the screen: the catalog's label without its bracket ("Public aura (upper left)" -> "Public
// aura"); the nexus keeps its course name.
export const shortLabel = (chart, position) => (position === 'nexus' ? 'Nexus' : positionLabel(chart, position).replace(/\s*\([^)]*\)/g, '').trim());
function head(chart, position, n) {
  const ds = reduce(n);
  return { chart, chartLabel: chartLabel(chart), position, label: positionLabel(chart, position), short: shortLabel(chart, position), what: spotWhat(chart, position), sum: n, ds, text: fmt(n, ds), name: nameOf(n), verdict: judge(chart, position, n), family: familyOf(chart, position), guide: guideFor(n) };
}
const okNum = (n) => Number.isInteger(n) && n >= 1 && n <= 99;
const known = (chart, position) => { const p = BY_KEY.get(`${chart}.${position}`); return p && !p.hidden; };

// The books' own words for a position first (the sub-chart guide and book, server/subchart-words.js), then the
// passages ranked for it. General descriptions of a number are NOT shown (owner 2026-10-19: only what the course
// says about the number in that spot; the general layer comes later, on purpose).
// The list documents' entries (server/listed-words.js: the problem-areas docs, the psyche pillars, the aura scoring)
// come last: short, and the owner's own notes on a number in that spot.
function forSpot(k, chart, position, n, taken, limit) {
  const book = take(wordsFor(chart, position, n), limit, taken);
  const listed = listedWordsFor(chart, position, n);
  const own = [...book, ...forPosition(k, chart, position, n, taken, { limit: limit - book.length })];
  const lp = chart === 'essence' && LIFE_PATHS.has(position) && !own.some((p) => fitOf(chart, position, p) === 'exact') ? lifeLessons(k, n, taken) : [];
  return [...own, ...lp, ...take(listed, listed.length, taken)];
}
// A life path with no text written for it (owner 2026-12-05, pick A: "Higher Life Path 43" is in no file): the number
// book's own lines on the number as a life path, life lesson or birth-date (essence) number, as a similar spot. Only
// those paragraphs of the number's own chapter; the rest of the chapter is About N in General.
const LIFE_PATHS = new Set(['littleLp', 'bigLp']);
const NUMBER_BOOK = /^book-(?:1-9|10-45|46-99-part-\d)$/;
const LESSON = /life path|life lesson|as (?:an?|the|your)(?: [a-z,]+){0,3} essence number/i;
// "Life path number: 13/4" in a famous person's entry under 48/3 is that person's life path, not 48's
const otherLp = (t, n) => [...t.matchAll(/life path(?: number)?(?: is|:)?\s*(\d{1,2})/gi)].some((m) => Number(m[1]) !== n);
function lifeLessons(k, n, taken) {
  const seen = new Set(), parts = [];
  let first = null;
  for (const i of k.about.get(n) || []) {
    const c = k.chunks[i];
    const nums = String(c.heading).split(' > ').filter((seg) => !/^THE NUMBER \d+s$/i.test(seg.trim())).flatMap((seg) => headNums(seg)); // "THE NUMBER 7s" is the book's part
    if (!NUMBER_BOOK.test(c.source) || !nums.includes(n) || nums.some((x) => x !== n)) continue;
    for (const q of paragraphs(c.text)) {
      const t = q.trim();
      if (t.length < 80 || !LESSON.test(t) || /as its essence number|as a name, this vibration/i.test(t) || seen.has(t) || !fits(t, new Set([n])) || otherLp(t, n)) continue;
      seen.add(t); parts.push(t); first = first || c;
    }
  }
  if (!first) return [];
  return take([{ id: `${first.source}#lp${n}`, source: first.source, title: first.title, heading: first.heading, text: parts.join('\n\n'), page: first.page, pageEnd: first.pageEnd }], 1, taken);
}
// On the vocation and personality charts the name chart's words for the same CENTER come after their own (owner:
// "I want that information there, but the specific description takes precedence"). Not for auras: a name chart
// aura is the brand, friends, associates or love aura, which a sub-chart aura is not.
const NAME_TWIN = new Set(['heart', 'heartExtra', 'solar', 'solarExtra']);

//   inputs ({ day, month, year, name }, with n = the repeat and at = the numeroscope a tapped day sits on): the
//   connected diamonds come from server/connections.js (what makes this number, what it helps make), each with its
//   role and its two parts. Without inputs, `rel` is used as given (role unknown).
export function meaningFor({ chart, position, sum, pair = null, rel = null, n: rep = 0, at = 'name', inputs = null } = {}) {
  const n = Number(sum);
  if (!known(chart, position) || !okNum(n)) return null;
  const k = knowledgeIndex();
  const base = head(chart, position, n);
  const partners = (Array.isArray(pair) ? pair : []).map(Number).filter(okNum);
  const conn = inputs ? connectionsFor({ chart, position, n: Number(rep) || 0, at, inputs, sum: n }) : null;
  const rels = conn
    ? conn.filter((c) => okNum(c.sum)).map((c) => ({ ...c, parts: c.parts.map((p) => ({ chart: p.chart, position: p.position, short: shortLabel(p.chart, p.position), sum: p.sum, text: fmt(p.sum, reduce(p.sum)) })) }))
    : (Array.isArray(rel) ? rel : []).map((r) => ({ chart, position: String(r.position), sum: Number(r.sum), role: null, parts: null })).filter((r) => known(chart, r.position) && r.position !== position && okNum(r.sum));
  if (k.missing) return { ...base, passages: wordsFor(chart, position, n).map(card), nameChart: null, pair: null, related: [], missing: true };
  const taken = { ids: new Set(), shingles: [] };
  const passages = withFit(chart, position, forSpot(k, chart, position, n, taken, 4));
  const bits = bitsFor(`${chart}.${position}:${n}`);
  const twin = (chart === 'vocation' || chart === 'personality') && NAME_TWIN.has(position) && known('name', position);
  const nameChart = twin ? { ...head('name', position, n), bits: bitsFor(`name.${position}:${n}`), passages: withFit('name', position, forPosition(k, 'name', position, n, taken, { limit: 2 })) } : null;
  // A sub-chart's circle: its own course words first, then the name chart's words on the same pair in the same center.
  const pairWords = partners.length ? [...forPair(k, chart, position, n, partners, taken), ...(twin ? forPair(k, 'name', position, n, partners, taken) : [])].slice(0, 3) : [];
  const pbits = partners.map((p) => pairBits(chart, position, n, p) || (twin ? pairBits('name', position, n, p) : null)).filter(Boolean);
  const pairOne = (p) => pairBits(chart, position, n, p) || (twin ? pairBits('name', position, n, p) : null);
  const pairOut = partners.length ? { with: partners.map((p) => ({ sum: p, text: fmt(p, reduce(p)) })), bits: pbits.length ? { groups: pbits.flatMap((b) => b.groups), sources: pbits.flatMap((b) => b.sources) } : null, passages: pairWords } : null;
  const related = rels.map((r) => ({ ...head(r.chart, r.position, r.sum), role: r.role, n: r.n || 0, parts: r.parts, bits: bitsFor(`${r.chart}.${r.position}:${r.sum}`), passages: withFit(r.chart, r.position, forSpot(k, r.chart, r.position, r.sum, taken, 2)) }));
  // With Its Neighbors (owner 2026-11-27): every number this one makes a combination with, its chat-written card and its
  // paid one. A circle partner (the other number in the same center) also carries the course's words on the pair.
  const lab = (spot) => { const [c, q] = spot.split('.'); return { short: shortLabel(c, q), chartLabel: chartLabel(c) }; };
  // a written card's two sides with the names the screen shows (a paid card comes back after a reopen too)
  const named = (c) => (c ? { ...c, a: { ...c.a, ...lab(c.a.spot), text: fmt(c.a.sum, reduce(c.a.sum)) }, b: { ...c.b, ...lab(c.b.spot), text: fmt(c.b.sum, reduce(c.b.sum)) } } : null);
  const nb = inputs ? neighborsFor({ chart, position, n: Number(rep) || 0, at, inputs, sum: n }) : null;
  const neighbors = (nb || []).map((x) => ({
    kind: x.kind, chart: x.spot.chart, position: x.spot.position, n: x.spot.n, sum: x.spot.sum, text: fmt(x.spot.sum, reduce(x.spot.sum)), ...lab(`${x.spot.chart}.${x.spot.position}`), key: x.key,
    card: named(x.card), paid: named(x.paid),
    // the course's words on the two numbers of one center (owner 2026-12-05: shown above the reading, card or not)
    // ... sorted by the exact pair: this chart's own first, the other versions apart (sortPair, owner 2026-12-22)
    pairWords: x.kind === 'circle' && pairOut ? { ...pairOut, sorted: sortPair(n, x.spot.sum, pairPlace(position), pairOne(x.spot.sum), pairWords) } : null,
  }));
  return { ...base, bits, passages, nameChart: nameChart && nameChart.passages.length ? nameChart : null, pair: pairOut, related, neighbors };
}

export function countWith(db, chart, position, sum) {
  const r = db.prepare('SELECT COUNT(DISTINCT image_id) AS n FROM chart_values WHERE chart = ? AND position = ? AND sum = ?').get(chart, position, Number(sum));
  return r ? r.n : 0;
}
