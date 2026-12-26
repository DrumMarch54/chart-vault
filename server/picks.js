// Numbers picked by hand on a drawn chart and read together (owner 2026-12-04: "I press and hold something ... then I
// select another number and it would pop something up interpreting both of them ... three of them at the same time,
// or maybe four"; "when I click two numbers that are far apart I still want to interpret it"). ANY spots, one to six
// (ONE number alone since 2026-12-26: "you could just press one number ... and have you interpret that position": a short
// reading of that number in that spot, server/combo-write.js `writeOne`, data/combo-ones.json);
// diamonds are not drawn, so the tray adds them from a list (`chartDiamonds`).
// A card depends only on the spots and their numbers, never on the person. Two numbers = the SAME cards as the number
// screen's With Its Neighbors (server/neighbors.js: a chat-written one, a paid one, or neither). Three or more = a set
// card (server/combo-write.js `writeCard`, paid, Claude Fable 5.2, kept in data/combo-sets.json). No call is made here.
//
//   keyOf([{ chart, position, sum }]) -> "essence.day=8|name.first=18|name.upperLeft=17" (sides sorted; one side = one number alone), or null
//   openPicks(picks) -> { key, title, sides, chat, paid, usd, effort, usdBy } · chartDiamonds(inputs) -> every diamond of the chart
import { POSITIONS, positionLabel, chartLabel, computeValues, normalizeInputs } from './positions.js';
import { shortLabel } from './meaning.js';
import { DIAMOND_PARTS } from './connections.js';
import { chatCardFor } from './neighbors.js';
import { parseKey, cardEstimate, writtenFor, ONE_EFFORT } from './combo-write.js';
import { earlierCards } from './combo-store.js';
import { EFFORTS, aiSettings } from './ai.js';
import { pairCourse } from './pair-course.js';

export const MAX_PICKS = 6;
// "made.diamond" is a diamond the owner made by hand from ANY two picked numbers (owner 2026-12-07: "if I just select a
// number and then any other number I select I should be able to make a diamond out of it"): their digit sums side by side.
export const MADE = 'made.diamond';
const SPOTS = new Set([...POSITIONS.map((p) => `${p.chart}.${p.key}`), MADE]);
const ds = (n) => { n = Number(n); while (n > 9) n = String(n).split('').reduce((a, d) => a + Number(d), 0); return n; };
const fmt = (n) => (n > 9 ? `${n}/${ds(n)}` : String(n));
const title = (s) => String(s).replace(/(^|[\s(+])([a-z])/g, (m, pre, c) => pre + c.toUpperCase());
const chartName = (chart) => title(chartLabel(chart).replace(/ chart$/i, ''));

export function keyOf(picks) {
  if (!Array.isArray(picks)) return null;
  const sides = new Set();
  for (const p of picks) {
    const spot = `${p && p.chart}.${p && p.position}`, sum = Number(p && p.sum);
    if (!SPOTS.has(spot) || !Number.isInteger(sum) || sum < 1 || sum > 99) return null;
    sides.add(`${spot}=${sum}`);
  }
  return sides.size >= 1 && sides.size <= MAX_PICKS ? [...sides].sort().join('|') : null;
}
export const validPickKey = (key) => typeof key === 'string' && keyOf(key.split('|').map((side) => { const [spot, sum] = side.split('='); const [chart, position] = String(spot).split('.'); return { chart, position, sum }; })) === key;

// What the screen calls a side: "First Name" on the name chart and the essence, "Vocation Mind Center" elsewhere.
const named = (x) => (x.spot === MADE ? { spot: x.spot, sum: x.sum, text: fmt(x.sum), chartLabel: 'Made by Hand', short: 'Diamond' } : { spot: x.spot, sum: x.sum, text: fmt(x.sum), chartLabel: `${chartName(x.chart)} Chart`,
  short: `${['name', 'essence'].includes(x.chart) ? '' : `${chartName(x.chart)} `}${title(shortLabel(x.chart, x.position))}` });
const labeled = (card) => (!card ? null : card.one ? { ...card, side: named({ spot: card.spot, sum: card.sum, ...spotOf(card.spot) }) } : card.spots ? { ...card, spots: card.spots.map((s) => named({ ...s, ...spotOf(s.spot) })) }
  : { ...card, a: named({ ...card.a, ...spotOf(card.a.spot) }), b: named({ ...card.b, ...spotOf(card.b.spot) }) });
const spotOf = (spot) => { const [chart, position] = spot.split('.'); return { chart, position }; };

export function openPicks(picks) {
  const key = keyOf(picks);
  if (!key) return null;
  // the screen names them in the order they were picked; the key (and so the card) does not depend on it
  const byId = new Map(parseKey(key).map((x) => [`${x.spot}=${x.sum}`, x]));
  const sides = [...new Set(picks.map((p) => `${p.chart}.${p.position}=${Number(p.sum)}`))].map((id) => named(byId.get(id)));
  const paid = writtenFor(key);
  const one = sides.length === 1;
  // the price at each thinking level: before the first write (usdBy) and for writing it again (again)
  const by = Object.fromEntries(EFFORTS.map((e) => [e, cardEstimate(key, e)]));
  return { key, sides, one, title: sides.map((s) => s.text).join(' + '), label: sides.map((s) => `${s.short} ${s.text}`).join(' + '),
    // two numbers: what the course says about the pair, wherever it is written (server/pair-course.js, owner 2026-12-07)
    course: sides.length === 2 ? pairCourse(sides[0].sum, sides[1].sum) : null,
    chat: sides.length === 2 ? labeled(chatCardFor(key)) : null, paid: labeled(paid),
    // every version paid for, newest first: the card shown, then the ones written before it (owner 2026-12-07)
    versions: paid ? [paid, ...earlierCards(key)].map(labeled) : [], usd: paid ? 0 : cardEstimate(key),
    // a reading written again is priced too (the form said "about 0¢" on a reading opened again)
    again: by,
    // the thinking level the Write It button starts on (Settings') and its price at each level (owner 2026-12-07)
    // (one number alone starts on Medium whatever Settings says: combo-write.js ONE_EFFORT)
    effort: one ? ONE_EFFORT : aiSettings().gemini_effort, usdBy: paid ? null : by };
}
export const labeledCard = labeled;

// Every diamond this chart has (they are not drawn), with the two numbers that make it: the tray's "Add a Diamond".
export function chartDiamonds(inputs) {
  const inp = normalizeInputs(inputs || {});
  if (!inp.name && !inp.day) return [];
  const vals = new Map();
  for (const v of computeValues(inp)) vals.set(`${v.chart}.${v.position}.${v.n}`, v);
  const out = [];
  for (const d of DIAMOND_PARTS) {
    for (let i = 0; vals.has(`${d.chart}.${d.position}.${i}`); i++) {
      const v = vals.get(`${d.chart}.${d.position}.${i}`);
      const parts = d.parts.map(([c, k]) => vals.get(`${c}.${k}.${k === 'middle' ? i : 0}`)).filter(Boolean);
      if (!(v.sum > 0) || parts.length !== 2) continue;
      out.push({ chart: d.chart, position: d.position, n: i, sum: v.sum, text: fmt(v.sum), chartLabel: `${chartName(d.chart)} Chart`,
        label: title(positionLabel(d.chart, d.position).replace(/\s*\([^)]*\)/g, '').trim()),
        parts: parts.map((p) => ({ chart: p.chart, position: p.position, n: p.n, sum: p.sum, text: fmt(p.sum), label: title(shortLabel(p.chart, p.position)) })) });
    }
  }
  return out;
}
