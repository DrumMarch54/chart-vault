// Hard pairs, sets of three or more, illness, addiction and good signs: the list the owner approved on 2026-12-10
// ("Build it all"), every line from the Main Combo Guide (.brain/numerology/watch-pairs-approved.md is the same list).
// Shown on the chart sheet's Insights tab: the hard ones in Watch Out, the good ones under Good Signs. No AI, free.
//
// The owner's rules for WHEN a line counts (.brain/numerology/combinations.md, 2026-12-10):
//   - the numbers must be close together or tied by the chart's math ("they need to be in proximity or relationship to
//     each other"): two spots are linked when neighbors.js counts them as a combination (PAIRS, names side by side on a
//     line), or when one essence aura is made from the other (day + month = outer aura, day + year = inner aura,
//     month + year = dharma line). A set of three or more counts only when its spots form one linked group.
//   - illness and addiction lines are IN ("the illness thing should definitely be in there"), worded as the teacher's
//     themes, never a fact about the person.
//
// How a number in the list matches (the guide's own headings: "4 + 8 Combinations (and 13/4 + 8, 4 + 17/8, etc.)"):
//   a plain digit 1-9 is its whole family (8 = 8, 17/8, 26/8 ...); a compound like 15/6 is that number only.
//   (compounds 46-99 are diamonds and match only when named). When a more exact line hits the same spots, the looser
//   one of the same kind, or of the other side, gives way (see `beaten`).
//
//   pairRulesFor(rows) -> [{ kind, words, numbers: [text...], positions: [{ chart, position, n, sum, ds, label, chartLabel }] }]
//   rows: chart_values rows ({ chart, position, n, sum, ds }) of one chart.
import { PAIRS } from './neighbors.js';
import { positionLabel, chartLabel } from './positions.js';

// "8" | 8 = the family of 8; "15/6" = 15 exactly; "U" = 11, 12, 16 or 18 (the guide's "unbalanced numbers")
const N = (...xs) => xs;
export const RULES = [
  // ---- Hard pairs
  ['hard', N('12/3'), N('7', '16/7'), 'victim, anxiety, fiction mixed with reality'],
  ['hard', N('12/3'), N('15/6'), 'paranoia, drama, addiction'],
  ['hard', N('12/3'), N('4', '13/4'), 'black sheep, extremist'],
  ['hard', N('12/3'), N('5'), "used in someone else's message"],
  ['hard', N('12/3'), N('8'), 'doubts every action'],
  ['hard', N('12/3'), N('9', '18/9'), 'loud, clumsy, then rejected'],
  ['hard', N('12/3'), N('12/3'), 'deeply misunderstood, confusion'],
  ['hard', N('11/2'), N('3', '12/3'), 'feels inferior, compares'],
  ['hard', N('11/2'), N('4', '13/4'), 'odd and weak'],
  ['hard', N('11/2'), N('5'), 'people pleaser, talks from nerves'],
  ['hard', N('11/2'), N('6', '15/6'), "can't say no; with 15/6 hysterical"],
  ['hard', N('11/2'), N('7', '16/7'), 'oversensitive, anxiety'],
  ['hard', N('11/2'), N('8'), 'over-controls out of weakness'],
  ['hard', N('11/2'), N('17/8'), 'feels hunted'],
  ['hard', N('11/2'), N('9', '18/9'), '"Stress", burnout'],
  ['hard', N('10/1'), N('8'), 'cynical, bitter, harsh'],
  ['hard', N('10/1'), N('9'), 'megalomania'],
  ['hard', N('10/1'), N('16/7'), 'great idea, then doubt and a low'],
  ['hard', N('10/1'), N('U'), 'turns that number up'],
  ['hard', N('3'), N('4'), 'longs for something else, argues'],
  ['hard', N('3'), N('9'), 'harsh, bossy'],
  ['hard', N('4'), N('8'), 'inner war: speed up, then brake'],
  ['hard', N('4'), N('9'), 'harsh inner critic'],
  ['hard', N('4', '13/4'), N('4', '13/4'), 'infidelity', { only: [['name.lowerRight', 'name.solar']] }], // love life aura beside the emotion center
  ['hard', N('13/4'), N('9'), 'never satisfied, angry'],
  ['hard', N('13/4'), N('16/7'), 'fear of death'],
  ['hard', N('5'), N('5'), 'reckless, shallow'],
  ['hard', N('5'), N('8'), 'territorial, jealous'],
  ['hard', N('5'), N('9'), 'harsh talk, over-selling'],
  ['hard', N('15/6'), N('8'), '"psychopathy"'],
  ['hard', N('15/6'), N('9'), '"The Player"'],
  ['hard', N('15/6'), N('16/7'), 'nameless anxiety'],
  ['hard', N('16/7'), N('8', '17/8'), 'fear, guilt, fear of being seen'],
  ['hard', N('7', '16/7'), N('9'), 'overwork, denies pleasure'],
  ['hard', N('17/8'), N('9'), 'anger that cannot be hidden'],
  ['hard', N('8'), N('9'), 'warlike, closed'],
  // ---- Three or more together
  ['set', N('13/4'), N('6'), N('7'), '"perfect storm": impulsive, fear of being left'],
  ['set', N('8'), N('15/6'), N('16/7'), 'fear and anxiety for no clear reason'],
  ['set', N('8'), N('15/6'), N('9'), 'enjoys power over others'],
  ['set', N('15/6'), N('11/2'), N('16/7'), 'depression'],
  ['set', N('4'), N('8'), N('11/2'), 'allergies, migraines'],
  ['set', N('4'), N('8'), N('11/2'), N('15/6'), 'autoimmune disease'],
  // ---- Illness
  ['illness', N('15/6'), N('9', '18/9'), '"Cancer combination"'],
  ['illness', N('11/2'), N('9'), 'burnout, adrenal fatigue, kidney stones'],
  ['illness', N('11/2'), N('15/6'), 'eating disorders, emotional eating'],
  ['illness', N('11/2'), N('7'), 'migraines'],
  ['illness', N('4'), N('8'), 'fertility, joints, arthritis, accidents'],
  ['illness', N('4'), N('9'), 'stiffness, arthritis, lower back'],
  // ---- Addiction
  ['addiction', N('12/3'), N('15/6'), 'food, sugar, alcohol, cigarettes'],
  ['addiction', N('12/3'), N('16/7'), 'substance abuse, escapism'],
  ['addiction', N('12/3'), N('18/9'), 'alcohol to shut down emotions'],
  // ---- Good signs
  ['good', N('6'), N('7'), '"Hollywood combination": loved, popular, lucky'],
  ['good', N('3'), N('5'), N('8'), '"Money Triad"'],
  ['good', N('4', '13/4'), N('5'), N('8'), '"World Conqueror"'],
  ['good', N('1'), N('2'), 'creativity, luck, drive'],
  ['good', N('1'), N('3'), 'strategy, leadership, luck'],
  ['good', N('10/1'), N('6'), 'winning mentality, beauty, "cosmic" love'],
  ['good', N('10/1'), N('7'), 'cosmic intuition, charisma'],
  ['good', N('3'), N('5'), 'strong communication, networking'],
  ['good', N('3'), N('7'), 'intellect with intuition'],
  ['good', N('4'), N('6'), 'odd becomes original'],
  ['good', N('13/4'), N('5'), 'original ideas, said well'],
  ['good', N('13/4'), N('17/8'), 'genius, refined beauty'],
  ['good', N('5'), N('6'), 'popularity, loving communication'],
  ['good', N('5'), N('7'), 'lively, curious, open'],
  ['good', N('15/6'), N('7'), 'hypnotic charisma'],
  ['good', N('15/6'), N('17/8'), 'diva qualities, artistic talent'],
  ['good', N('7'), N('8'), 'great success: 8 grounds the 7'],
  ['good', N('16/7'), N('18/9'), '"Hustle": takes you far, by hard work'],
].map((r) => {
  const opts = typeof r[r.length - 1] === 'object' && !Array.isArray(r[r.length - 1]) ? r[r.length - 1] : {};
  const body = Object.keys(opts).length ? r.slice(0, -1) : r;
  return { kind: body[0], sides: body.slice(1, -1), words: body[body.length - 1], only: opts.only || null };
});
export const KINDS = ['hard', 'set', 'illness', 'addiction', 'good'];

const UNBALANCED = [11, 12, 16, 18];
const ds = (s) => { let n = Number(s); while (n > 9) n = String(n).split('').reduce((a, d) => a + Number(d), 0); return n; };
// how exactly a token names a number: 2 = this compound, 1 = the unbalanced group, 0 = a digit's family; -1 = no match
function fit(token, sum) {
  if (token === 'U') return UNBALANCED.includes(sum) ? 1 : -1;
  if (token.includes('/')) return Number(token.split('/')[0]) === sum ? 2 : -1;
  return sum <= 45 && ds(sum) === Number(token) ? 0 : -1; // a family is the digit and its compounds up to 45; 46-99 are diamonds
}
const sideFit = (side, sum) => Math.max(...side.map((t) => fit(t, sum)));

const key = (r) => `${r.chart}.${r.position}#${r.n}`;
// The links between this chart's spots: neighbors.js's pairs, names side by side, and an essence aura with its parents.
export function linksOf(rows) {
  const bySpot = new Map();
  for (const r of rows) { const k = `${r.chart}.${r.position}`; if (!bySpot.has(k)) bySpot.set(k, []); bySpot.get(k).push(r); }
  const hasMiddle = (c) => (bySpot.get(`${c}.middle`) || []).length > 0;
  const links = new Map(), add = (a, b) => {
    if (key(a) === key(b)) return;
    for (const [x, y] of [[a, b], [b, a]]) { if (!links.has(key(x))) links.set(key(x), new Set()); links.get(key(x)).add(key(y)); }
  };
  const pairs = [...PAIRS.map(([a, b, kind]) => [a, b, kind]), ...[['day', 'outerAura'], ['month', 'outerAura'], ['day', 'innerAura'], ['year', 'innerAura'], ['month', 'topAura'], ['year', 'topAura']].map(([a, b]) => [`essence.${a}`, `essence.${b}`, 'made'])];
  for (const [a, b, kind] of pairs) {
    const [ac] = a.split('.'), [bc] = b.split('.');
    if (kind === 'diamond' && ac === bc && /\.(first|last)$/.test(a) && /\.(first|last)$/.test(b) && hasMiddle(ac)) continue;
    for (const x of bySpot.get(a) || []) for (const y of bySpot.get(b) || []) add(x, y);
  }
  for (const c of ['name', 'vocation', 'personality']) {
    const line = [...(bySpot.get(`${c}.first`) || []), ...(bySpot.get(`${c}.middle`) || []).sort((a, b) => a.n - b.n), ...(bySpot.get(`${c}.last`) || [])];
    for (let i = 1; i < line.length; i++) add(line[i - 1], line[i]);
  }
  return links;
}

// Every way to give each side of a rule its own spot so that the spots form one linked group.
function matchesOf(rule, rows, links) {
  const cand = rule.sides.map((side) => rows.map((r) => ({ r, f: sideFit(side, r.sum) })).filter((x) => x.f >= 0));
  if (cand.some((c) => !c.length)) return [];
  const out = [], seen = new Set();
  const linked = (picked) => {
    const ks = picked.map((p) => key(p.r)), inSet = new Set(ks), reach = new Set([ks[0]]), todo = [ks[0]];
    while (todo.length) for (const n of links.get(todo.pop()) || []) if (inSet.has(n) && !reach.has(n)) { reach.add(n); todo.push(n); }
    return reach.size === ks.length;
  };
  const walk = (i, picked) => {
    if (i === cand.length) {
      if (!linked(picked)) return;
      if (rule.only && !rule.only.some((spots) => spots.every((s) => picked.some((p) => `${p.r.chart}.${p.r.position}` === s)))) return;
      const id = picked.map((p) => key(p.r)).sort().join('|');
      if (seen.has(id)) return;
      seen.add(id);
      out.push({ picked, id });
      return;
    }
    for (const c of cand[i]) if (!picked.some((p) => key(p.r) === key(c.r))) walk(i + 1, [...picked, c]);
  };
  walk(0, []);
  return out;
}

const text = (r) => (r.sum < 10 ? String(r.sum) : `${r.sum}/${r.ds}`);

export function pairRulesFor(rows) {
  const links = linksOf(rows);
  const hits = [];
  for (const rule of RULES) for (const m of matchesOf(rule, rows, links)) hits.push({ rule, id: m.id, fits: m.picked.map((p) => p.f), picked: m.picked });
  // a more exact line on the same spots wins over a looser one of the same kind, or of the other side (good against
  // hard): 12/3 beside 9 reads "loud, clumsy", not "3 with 9"; 13/4 beside 17/8 reads "genius", not "4 with 8".
  // Illness and addiction lines stand beside the hard ones.
  const rival = (a, b) => a === b || (a === 'good' && b === 'hard') || (a === 'hard' && b === 'good');
  const exact = (h) => h.fits.reduce((a, b) => a + b, 0);
  const beaten = (h) => hits.some((o) => o !== h && o.id === h.id && rival(o.rule.kind, h.rule.kind) && exact(o) > exact(h));
  const out = [], once = new Set();
  for (const h of hits) {
    if (beaten(h)) continue;
    const id = `${KINDS.indexOf(h.rule.kind)}|${h.rule.words}|${h.id}`;
    if (once.has(id)) continue;
    once.add(id);
    out.push({ kind: h.rule.kind, words: h.rule.words, numbers: h.picked.map((p) => text(p.r)), positions: h.picked.map((p) => ({ chart: p.r.chart, position: p.r.position, n: p.r.n, sum: p.r.sum, ds: p.r.ds, label: positionLabel(p.r.chart, p.r.position), chartLabel: chartLabel(p.r.chart) })) });
  }
  return out.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}
