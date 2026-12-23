// Number rules (owner 2026-12-23: "successful businesses that have a name of twenty five"): a question that names a
// number in a spot of the chart. The AI only says WHICH spot and WHICH number (the plan, server/research.js); the app
// does every sum itself with its own engine. The first build let the AI add letters up by hand: $1.43, a failed round,
// and charts drawn from a name that did not make the number.
//   rule = { key, number, ds }   key: a position ("essence.littleLp", "name.first") or one of OWN below.
//   ds true = the digit sum ("a 7 name" = 25/7, 16/7 ...); false = exactly that number (25 = 25/7 only).
import { CHARTS, POSITIONS, computeValues, positionLabel } from './positions.js';
import { AiError } from './ai.js';

// Spots a question names that are not one position: the whole name added up, and the plain calendar date.
const OWN = { 'name.total': 'Name', 'birth.day': 'Born on Day', 'birth.month': 'Born in Month', 'birth.year': 'Born in Year' };
// Positions of the name chart (and its two sub-charts) that a name alone makes; the others there need the day too.
const NAME_ONLY = new Set(['first', 'middle', 'last', 'anyName', 'le', 'big', 'lowerLeft', 'lowerRight', 'solar', 'solarExtra', 'solarSubDiamond', 'emotionDiamond', 'leDiamond', 'letters']);
const SEARCHABLE = POSITIONS.filter((p) => !p.hidden || p.pick);
const KEYS = new Map([...Object.entries(OWN), ...SEARCHABLE.map((p) => [`${p.chart}.${p.key}`, p.label])]);

// The list the plan picks from.
export const RULE_CATALOG = [
  'name.total = the whole name added up, letter by letter ("a name of 25", "name number 25/7", "adds up to 25")',
  'birth.day / birth.month / birth.year = the plain calendar date ("born on the 17th", "born in May", "born in 1971")',
  ...CHARTS.map((c) => `${c.label}: ${SEARCHABLE.filter((p) => p.chart === c.key).map((p) => `${p.chart}.${p.key} = ${p.label}`).join('; ')}`),
].join('\n');

// The plan's rules, checked. An unknown spot is refused, never dropped: a lost rule would show charts that do not fit.
export function cleanRules(list) {
  return (Array.isArray(list) ? list : []).slice(0, 4).map((r) => {
    const key = String((r && r.key) || '').trim(), number = Number(r && r.number);
    if (!KEYS.has(key)) throw new AiError(`The app could not tell which part of the chart “${key.slice(0, 40)}” is. Ask again and name the spot, like “name”, “life path” or “day”.`);
    if (!Number.isInteger(number) || number < 1 || number > 9999) throw new AiError('The app could not read the number in the question. Ask again with a number like 25.');
    return { key, number, ds: !!(r && r.ds) && number < 10 && !key.startsWith('birth.') };
  });
}
export const needsDate = (rules) => rules.some((r) => { const [c, k] = r.key.split('.'); return !(r.key === 'name.total' || (['name', 'vocation', 'personality'].includes(c) && NAME_ONLY.has(k))); });
export const needsName = (rules) => rules.some((r) => ['name', 'vocation', 'personality'].includes(r.key.split('.')[0]));

const digitSum = (n) => (n < 10 ? n : digitSum([...String(n)].reduce((a, c) => a + Number(c), 0)));
const titled = (t) => t.replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const shown = (sum) => (sum < 10 ? String(sum) : `${sum}/${digitSum(sum)}`);
const dateParts = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? { year: +m[1], month: +m[2], day: +m[3] } : null; };

// Does this name and date make every rule? null = no; else the label for under the chart ("Name 25/7").
export function fitOf(rules, name, date) {
  const d = dateParts(date);
  const values = computeValues({ name: name || '', day: d ? d.day : '', month: d ? d.month : '', year: d ? d.year : '' });
  const labels = [];
  for (const r of rules) {
    if (r.key.startsWith('birth.')) { if (!d || d[r.key.slice(6)] !== r.number) return null; continue; }
    // The whole name: two words or more add up as the big life expression, one word is that word.
    const spots = r.key === 'name.total' ? (values.some((v) => v.chart === 'name' && v.position === 'big') ? ['name.big'] : ['name.first']) : [r.key];
    const hit = values.find((v) => spots.includes(`${v.chart}.${v.position}`) && (r.ds ? v.ds === r.number : v.sum === r.number));
    if (!hit) return null;
    const [c, k] = r.key.split('.');
    labels.push(`${OWN[r.key] || titled(positionLabel(c, k).replace(/ \(.*\)$/, ''))} ${shown(hit.sum)}`);
  }
  return { label: labels.slice(0, 2).join(' · ') };
}
// The first of these names that makes every rule, with its label: the chart is drawn from THAT name ("SpaceX", never
// "Space Exploration Technologies" when only the short one makes 25). null = none does.
export function firstFit(rules, names, date) {
  for (const name of [...new Set(names.filter(Boolean))]) { const f = fitOf(rules, name, date); if (f) return { name, ...f }; }
  return null;
}
