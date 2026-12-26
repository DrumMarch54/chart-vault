// "Write It" on a combination card that is not written yet (owner 2026-11-27: "in the app, I can just click something
// and do an API call to have it interpret ... one at a time ... use Fable on medium effort"). PAID, through the one door
// (server/ai.js callGemini, kind 'card' = Gemini 4 Neon on high since 2026-12-05, KIE first, Google as the backup; was
// Claude Fable 5.2 on medium); the price shows on the button before the tap
// and on the card after it, and lands in Settings → AI Reading under "Combination Cards".
// The model gets exactly what a writing chat reads: the playbook (.brain/numerology/combinations.md), the cards the owner
// graded (combination-cards-graded.md) and the writing brief (tools/combo-cards/BRIEF.md) as a cached system prompt, then
// the pair: both spots and what they are, the course's short points for each number in its spot, the course's words on
// the two numbers together, and each number's general guide. A card is written ONCE per pair (spots + numbers, never
// the person), kept in data/combo-cards-app-v11.json, and free on every chart with that pair after.
// v1.1 (owner 2026-11-30): the card is written in the plain-talk style, THE READING in place of By Position and My
// Reasoning (combinations.md "v1.1"); it can be written beside a card a chat wrote, so both can be compared.
import fs from 'node:fs';
import { callGemini, estimate, AiError, EFFORTS } from './ai.js';
import { bitsFor, guideFor, shortLabel, meaningFor } from './meaning.js';
import { judge } from './facts.js';
import { chartLabel } from './positions.js';
import { spotWhat } from './spot-what.js';
import { knowledgeIndex } from './knowledge.js';
import { validKey } from './combo-notes.js';
import { appCards, saveAppCard, appSets, saveAppSet, appOnes, saveAppOne } from './combo-store.js';
import { PAIRS } from './neighbors.js';
import { MADE_BY, DIAMOND_PARTS } from './connections.js';

const ROOT = new URL('../', import.meta.url);
const read = (rel) => { try { return fs.readFileSync(new URL(rel, ROOT), 'utf8'); } catch { return ''; } };
const ds = (n) => { n = Number(n); while (n > 9) n = String(n).split('').reduce((a, d) => a + Number(d), 0); return n; };
const fmt = (n) => (n > 9 ? `${n}/${ds(n)}` : String(n));

// --- what the model reads ---
let SYSTEM = null;
function system() {
  if (SYSTEM) return SYSTEM;
  SYSTEM = [
    'You write ONE combination card for a numerology app (Chaldean numerology, the Numerologist PRO course). The owner is a trained numerologist reading on a phone. Follow the writing brief, the playbook and every owner correction below to the letter; match the graded model cards in density and tone. Course words come only from the material given; your own reasoning goes in The Reading, built on them. Every claim carries its number in brackets. Write "they". Never the word "circle": a center\'s two numbers are "in the center". Two numbers a card. American English.',
    'VERSION 1.1 OVERRIDES the older parts below: the card has NO By Position and NO My Reasoning. In their place is THE READING (the playbook\'s section "v1.1: how a reading is WORDED", its four model readings are the model for wording; the graded cards are models for what to say, not for how to word it): 3 or 4 short plain paragraphs that read like someone talking. First the one number in its spot, then the other in its spot, then what the person actually does because both are there. No labels, no bullets, no "So:", no idioms, never "which is stronger" or "the main one": a sub vibration shows only in the wording ("a quieter wish to ..."). Each sentence must make sense to a stranger on one read. Every claim still carries its number in brackets.',
    'Return JSON only, in the schema given: phrases (exactly three, Title Case, best first), reading (the paragraphs, one string each), share ({ title: "What They Share" or "What Sets Them Apart", text }, or an empty title and text when nothing is shared or set apart), course ({ about: who or where the quote is about, text: the quote in double quotes }, or both empty when the material has no words on these two numbers together), best, worst, made (one line when the two make a third number in the chart, else empty), primary ("a" or "b": the more dominant position).',
    '=== WRITING BRIEF (tools/combo-cards/BRIEF.md) ===', read('tools/combo-cards/BRIEF.md'),
    '=== THE PLAYBOOK (.brain/numerology/combinations.md) ===', read('.brain/numerology/combinations.md'),
    '=== THE CARDS THE OWNER GRADED (.brain/numerology/combination-cards-graded.md) ===', read('.brain/numerology/combination-cards-graded.md'),
  ].join('\n\n');
  return SYSTEM;
}
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['phrases', 'reading', 'share', 'course', 'best', 'worst', 'made', 'primary'],
  properties: {
    phrases: { type: 'array', items: { type: 'string' } },
    reading: { type: 'array', items: { type: 'string' } },
    share: { type: 'object', additionalProperties: false, required: ['title', 'text'], properties: { title: { type: 'string' }, text: { type: 'string' } } },
    course: { type: 'object', additionalProperties: false, required: ['about', 'text'], properties: { about: { type: 'string' }, text: { type: 'string' } } },
    best: { type: 'string' }, worst: { type: 'string' }, made: { type: 'string' },
    primary: { type: 'string', enum: ['a', 'b'] },
  },
};

export const parseKey = (key) => key.split('|').map((side) => { const [spot, sum] = side.split('='); const [chart, position] = spot.split('.'); return { spot, chart, position, sum: Number(sum) }; });
const MADE = 'made.diamond'; // a diamond the owner made by hand from two picked numbers (server/picks.js)
const MADE_WHAT = 'a diamond the owner made BY HAND from two of the picked numbers: their digit sums written side by side. The chart does not draw it. Read it as a diamond: the structure holding both parents, the outer (first) digit expressing or defending the inner one';
export const sideName = (x) => (x.spot === MADE ? `Diamond Made by Hand ${fmt(x.sum)}` : `${chartLabel(x.chart).replace(/ chart$/i, ' Chart')} ${shortLabel(x.chart, x.position)} ${fmt(x.sum)}`);

// The course's words on the two numbers together, by family ("6 and 11/2", "12/3 + 9"), from the combination sources.
function pairWords(a, b) {
  const k = knowledgeIndex();
  const alt = (n) => [...new Set([n, ds(n)])].join('|');
  const re = new RegExp(`(?<![\\d/])(?:${alt(a)})(?:/\\d)?\\s*(?:and|\\+|&|with|beside|next to)\\s*(?:${alt(b)})(?:/\\d)?(?![\\d])|(?<![\\d/])(?:${alt(b)})(?:/\\d)?\\s*(?:and|\\+|&|with|beside|next to)\\s*(?:${alt(a)})(?:/\\d)?(?![\\d])`);
  const out = [];
  for (const c of k.chunks) {
    if (!/^(main-combo-guide|combos-number-notes|name-chart-mind-and-emotion-centers|name-numeroscopes-book|psyche-|relations-book|lecture-relationship)/.test(c.source)) continue;
    for (const para of String(c.text).replace(/\*\*/g, '').split(/\n+/)) if (para.length > 40 && re.test(para)) out.push(`[${c.title || c.source} > ${String(c.heading).split(' > ').pop()}] ${para.slice(0, 700)}`);
  }
  return [...new Set(out)].slice(0, 12).join('\n');
}
function numberIn(x) {
  const b = bitsFor(`${x.chart}.${x.position}:${x.sum}`);
  const g = guideFor(x.sum);
  const what = x.spot === MADE ? MADE_WHAT : spotWhat(x.chart, x.position);
  const lines = [`${sideName(x)}${what ? ` — what this spot is: ${what}` : ''}`];
  if (b) for (const gr of b.groups) lines.push(`  ${gr.title || 'Points'}: ${gr.points.map((p) => p.replace(/\*\*/g, '')).join(' | ')}`);
  else lines.push('  (the course has no short points for this number in this spot)');
  if (g) lines.push(`  The number in general: ${g.name}${g.alt ? ` (${g.alt})` : ''}. ${String(g.intro || '').replace(/\*\*/g, '').slice(0, 600)}`, ...(g.groups || []).slice(0, 4).map((x) => `  ${x.title}: ${x.points.slice(0, 5).join(' | ').replace(/\*\*/g, '').slice(0, 700)}`));
  return lines.join('\n');
}
// How two picked spots hang together on the chart, in words the model can use; '' = they are not next to each other.
const KIND = { circle: 'sit in the same center (main and sub vibration)', 'center-aura': 'are a center and the aura beside it', 'aura-name': 'are an aura and the name at its side',
  diamond: 'are the two parts of one diamond', primary: 'are two primary positions', 'heart-personality': 'are the little personality number and the little heart\'s desire',
  'psyche-stack': 'are a psyche chart\'s mental strategies and its life expression diamond', 'psyche-twins': 'are the same spot in the two psyche charts' };
export function tie(a, b) {
  const p = PAIRS.find(([x, y]) => (x === a.spot && y === b.spot) || (x === b.spot && y === a.spot));
  if (p) return KIND[p[2]] || 'sit close together';
  if (a.chart === b.chart && ['first', 'middle', 'last'].includes(a.position) && ['first', 'middle', 'last'].includes(b.position)) return 'are names on the same name line';
  return '';
}
// One picked number that the chart builds from two others that were picked too ("c is what a and b add up to").
function builtFrom(x, sides) {
  const has = (c, k) => sides.find((s) => s !== x && s.chart === c && s.position === k);
  if (x.spot === MADE) {
    for (const a of sides) for (const b of sides) if (a !== b && a !== x && b !== x && a.spot !== MADE && b.spot !== MADE && ds(a.sum) * 10 + ds(b.sum) === x.sum) return { parts: [a, b], how: 'written side by side (their digit sums), a diamond the owner made by hand' };
    return null;
  }
  const d = DIAMOND_PARTS.find((q) => q.chart === x.chart && q.position === x.position);
  if (d) { const parts = d.parts.map(([c, k]) => has(c, k)); if (parts.every(Boolean)) return { parts, how: 'written side by side (their digit sums)' }; }
  const made = MADE_BY[x.position] && DIAMOND_PARTS.find((q) => q.chart === x.chart && q.position === MADE_BY[x.position]);
  if (made) { const parts = made.parts.map(([c, k]) => has(c, k)); if (parts.every(Boolean)) return { parts, how: 'added together' }; }
  return null;
}
// The owner picks any numbers by hand (long press on the chart, owner 2026-12-04: "when I click two numbers that are far
// apart I still want to interpret it"): the playbook's "never two far apart" is about what the app OFFERS, not this.
const FAR = 'THE OWNER PICKED THESE BY HAND on the chart (press and hold). They do not sit next to each other and make no diamond or center together; the playbook\'s "never two far apart" does not apply to a hand pick. Read them as two forces in one person: what each spot is for the person, then how the one area of life meets the other. Do not invent a position relation they do not have.';

export function cardRequest(key) {
  const [a, b] = parseKey(key);
  const user = [`THE PAIR: ${sideName(a)} (a) + ${sideName(b)} (b).`, ...(tie(a, b) ? [] : [FAR]), '', 'EACH NUMBER IN ITS SPOT (the course\'s short points, then the number in general):', numberIn(a), numberIn(b), '',
    'THE COURSE ON THESE TWO NUMBERS TOGETHER (by family; it may be written for another place: say which in "about"):', pairWords(a.sum, b.sum) || '(nothing found)'].join('\n');
  return { a, b, user };
}
// --- a SET: three to six numbers picked by hand, one card for all of them (owner 2026-12-04) ---
const LETTERS = 'abcdef';
const SET_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['phrases', 'reading', 'share', 'course', 'best', 'worst', 'order'],
  properties: {
    phrases: SCHEMA.properties.phrases, reading: SCHEMA.properties.reading, share: SCHEMA.properties.share, course: SCHEMA.properties.course,
    best: { type: 'string' }, worst: { type: 'string' },
    order: { type: 'array', items: { type: 'string', enum: LETTERS.split('') } },
  },
};
export function setRequest(key) {
  const sides = parseKey(key);
  const L = (x) => `(${LETTERS[sides.indexOf(x)]})`;
  const ties = [];
  for (const x of sides) { const b = builtFrom(x, sides); if (b) ties.push(`${L(x)} is ${L(b.parts[0])} and ${L(b.parts[1])} ${b.how}: the chart builds it from those two, so read the three in one line, the two parents then what they make.`); }
  for (let i = 0; i < sides.length; i++) for (let j = i + 1; j < sides.length; j++) { const t = tie(sides[i], sides[j]); if (t) ties.push(`${L(sides[i])} and ${L(sides[j])} ${t}.`); }
  const together = [];
  for (let i = 0; i < sides.length; i++) for (let j = i + 1; j < sides.length; j++) {
    const w = pairWords(sides[i].sum, sides[j].sum).split('\n').filter(Boolean).slice(0, 4);
    if (w.length) together.push(`${fmt(sides[i].sum)} with ${fmt(sides[j].sum)}:`, ...w);
  }
  const user = [
    `THE SET: ${sides.length} numbers the owner picked by hand on one chart (press and hold), to be read TOGETHER: ${sides.map((x) => `${sideName(x)} ${L(x)}`).join(' + ')}.`,
    `THIS CARD IS FOR ${sides.length} NUMBERS, not two (owner 2026-12-04: "most times it's going to be just two but I want the ability to do three or four"). The brief's "two numbers a card" does not apply; every other rule holds. THE READING: one short plain paragraph for each number in its spot, the most dominant position first, then one or two paragraphs on what the person actually does because ALL of them are there: one picture, never the pairs in turn. Every claim carries its number in brackets. Say a named set from the playbook (the money triad, the world conqueror, the Hollywood combination) when the digits fit. phrases: three short phrases that hold the whole set. share: only what ALL of them share, or what sets one apart from the rest. order: every letter once, the most dominant position first.`,
    'HOW THEY HANG TOGETHER ON THE CHART:', ...(ties.length ? ties : ['None of them sit next to each other.']),
    'Spots that are not tied above were picked from different parts of the chart: read each as its own area of life in the same person; do not invent a position relation they do not have.', '',
    'EACH NUMBER IN ITS SPOT (the course\'s short points, then the number in general):', ...sides.map(numberIn), '',
    'THE COURSE ON EACH TWO OF THEM TOGETHER (by family; it may be written for another place: say which in "about"):', ...(together.length ? together : ['(nothing found)']),
  ].join('\n');
  return { sides, user };
}

// HOW a card is written this one time (owner 2026-12-07: "sometimes I'll just want it to make a short interpretation ...
// or a medium or a large ... in bits or bullet points"): length, layout and a line of the owner's own. Medium +
// paragraphs with no line = the card as it was always written (nothing is added to the request).
// Tiny (owner 2026-12-10: "short was actually still too long")
export const LENGTHS = ['tiny', 'short', 'medium', 'long'];
export const LAYOUTS = ['paragraphs', 'bullets', 'bits', 'dodont', 'balance', 'qa', 'day'];
// The voice (owner 2026-12-07: "something more lofty"; no Literal: the course's own words are already on the screen above).
export const VOICES = ['plain', 'lofty', 'blunt'];
// Brainstorm (owner 2026-12-07): "use all the material and bring up things that aren't discussed already ... you come to
// those conclusions based on your reasoning and knowledge ... new angles and how things play out in life ... I would want
// everything to be from your reasoning for this mode". NOT unusual cases (owner: "That's not what I want").
export const MODES = ['course', 'brainstorm'];
const BRAINSTORM = 'MODE FOR THIS CARD: BRAINSTORM. The owner already has the course\'s own words on these numbers on the screen; do NOT restate them. Take everything given (what the spot is, each number in its spot, each number in general, the course on the two together) as your starting knowledge and REASON PAST IT: say what the material does not already say. New angles on what the two do together in this spot, and how it actually plays out in a life: work, money, love and family, friends, health and energy, the way they talk and decide, how they change with age. Every line is your own conclusion, reasoned from the numbers and what the spot is; it must follow from them, never be a random guess, and never an unusual or rare case. Nothing is marked as from the course: the whole card is your reasoning. Numbers in brackets still show which number each conclusion comes from. "course" in the answer: both fields empty.';
const VOICE = {
  lofty: 'VOICE FOR THIS CARD: LOFTY. Elevated and soulful, the language of purpose, the soul\'s lesson and the higher path; images are welcome. Still every claim from the material, its number in brackets, and each sentence must still make sense on one read. This overrides the plain-talk wording rule for this card only.',
  blunt: 'VOICE FOR THIS CARD: BLUNT. Straight and unsoftened, short sentences, say the hard part first and plainly, no cushioning words, no praise for its own sake. Still fair: in balance is said as plainly as out of balance. Every claim carries its number in brackets.',
};
// Layouts past the plain list (owner 2026-12-07): each item of "reading" keeps its own lead word so the screen can lay it out.
const LAYOUT_RULE = {
  dodont: (n) => `LAYOUT FOR THIS CARD: A DO / DON'T LIST, not paragraphs. Each item of "reading" starts with "Do: " or "Don't: " and is one plain sentence of advice for this person because of these numbers, its number in brackets. ${n} items, about half each, the Do items first.`,
  balance: (n) => `LAYOUT FOR THIS CARD: IN BALANCE VS OUT OF BALANCE, not paragraphs. Each item of "reading" starts with "In Balance: " or "Out of Balance: " and is one plain sentence, its number in brackets. ${n} items, half each, in pairs: each In Balance item followed by its Out of Balance mirror.`,
  qa: (n) => `LAYOUT FOR THIS CARD: QUESTIONS AND ANSWERS, not paragraphs. Each item of "reading" is "Q: <a question a person with these numbers would ask> A: <the answer in one to three plain sentences>", numbers in brackets in the answer. ${n} items.`,
  day: (n) => `LAYOUT FOR THIS CARD: A DAY IN THEIR LIFE. THE READING is ${n} short paragraphs that follow this person through one ordinary day (morning, work, people, evening) and show where each number comes out, its number in brackets at each place. A story, not a list of traits.`,
};
const COUNT = { tiny: '3', short: '4 or 5', medium: '6 to 8', long: '10 to 14' };
const DAY_PARAS = { tiny: '1', short: '2 or 3', medium: '4', long: '6 or 7' };
const SHAPE = {
  paragraphs: { tiny: 'THE READING is ONE paragraph of exactly 2 sentences: the one thing the person does because both are there. best and worst: under 8 words each. share: one short sentence. phrases: three, 2 to 4 words each.',
    short: 'THE READING is 2 short paragraphs, about 60 words in all: the one thing the person does because both are there, nothing else. best and worst: one short sentence each.',
    long: 'THE READING is 6 to 8 paragraphs: go deeper than usual. After the usual read, add how it shows at work, in love and close relationships, and under stress, one paragraph each. best and worst: two or three sentences each.' },
  bullets: { tiny: '3', short: '4 or 5', medium: '6 to 8', long: '10 to 14' },
  bits: { tiny: '3 or 4', short: '5 or 6', medium: '8 to 10', long: '12 to 16' },
};
export function styleOf({ length = '', layout = '', note = '', voice = '', mode = '' } = {}) {
  return { mode: MODES.includes(mode) ? mode : 'course', voice: VOICES.includes(voice) ? voice : 'plain', length: LENGTHS.includes(length) ? length : 'medium', layout: LAYOUTS.includes(layout) ? layout : 'paragraphs', note: String(note || '').replace(/\s+/g, ' ').trim().slice(0, 300) };
}
export function styleLines(opts) {
  const { length, layout, note, voice, mode } = styleOf(opts);
  const out = [];
  if (mode === 'brainstorm') out.push(BRAINSTORM);
  if (VOICE[voice]) out.push(VOICE[voice]);
  if (layout === 'bullets') out.push(`LAYOUT FOR THIS CARD: BULLET POINTS, not paragraphs. Each item of "reading" is ONE point: one plain sentence a stranger understands on one read, its number in brackets. ${SHAPE.bullets[length]} points, the most telling first. The rule against bullets in THE READING does not apply to this card.`);
  // Pithy Points (owner 2026-12-07: "the same reading, but ... the bullet points are way, way shorter and like distilled down into phrases or sentences or words")
  else if (layout === 'bits') out.push(`LAYOUT FOR THIS CARD: PITHY POINTS, not paragraphs. The same reading you would write, DISTILLED: each item of "reading" is 1 to 6 words, a word or a phrase, never a full sentence, no filler words, its number in brackets at the end. ${SHAPE.bits[length]} points, the most telling first; every point must say something a different point does not. The rule against bullets in THE READING does not apply to this card.`);
  else if (LAYOUT_RULE[layout]) out.push(`${LAYOUT_RULE[layout](layout === 'day' ? DAY_PARAS[length] : COUNT[length])} The rule against bullets in THE READING does not apply to this card.`);
  else if (SHAPE.paragraphs[length]) out.push(`LENGTH FOR THIS CARD: ${SHAPE.paragraphs[length]}`);
  if (layout !== 'paragraphs' && length === 'tiny') out.push('LENGTH FOR THIS CARD: TINY. Every item of "reading" 8 words or fewer. best and worst: under 8 words each. share: one short sentence. phrases: three, 2 to 4 words each.');
  else if (layout !== 'paragraphs' && length !== 'medium') out.push(`best and worst: ${length === 'short' ? 'one short sentence each' : 'two or three sentences each'}.`);
  if (note) out.push(`THE OWNER ADDS FOR THIS CARD (follow it where it does not break a rule above): ${note}`);
  return out.length ? ['', ...out].join('\n') : '';
}

// --- ONE number in its spot, read alone (owner 2026-12-26) ---
// "you could just press one number ... and have you interpret that position. Like it just needs to be a straight to the
// point, common sense reasoning of what that particular archetype means in that particular context. So you have to take
// into account what the position means, you have to know how to interpret a chart ... use your reasoning to fit it into
// context and to just put it into words ... anywhere from like just a sentence long to a few sentences long."
// Its own short system prompt (what every position is, how the owner reads a chart, the playbook's parts on positions
// and on wording), not the pair cards' big one. Written once per spot + number, never the person: data/combo-ones.json.
// Thinking starts on Medium whatever Settings says (a sentence or two should not take a minute and a half); the
// "Write It Again" form on the screen can raise it.
export const ONE_EFFORT = 'medium';
export const ONE_SECTIONS = ['Position grammar', 'The owner\'s own lines', 'The owner\'s corrections', 'v1.1: how a reading is WORDED'];
// one "## heading" section of a rules file, up to the next "## "; '' when the heading is gone (test/picks.test.js holds each)
export function section(md, heading) {
  const i = `\n${md}`.indexOf(`\n## ${heading}`);
  if (i < 0) return '';
  const j = md.indexOf('\n## ', i + 3);
  return md.slice(i, j < 0 ? undefined : j).trim();
}
let ONE_SYSTEM = null;
export function oneSystem() {
  if (ONE_SYSTEM) return ONE_SYSTEM;
  const playbook = read('.brain/numerology/combinations.md');
  ONE_SYSTEM = [
    'You write ONE short reading for a numerology app (Chaldean numerology, the Numerologist PRO course, the five-chart numeroscope): what ONE number means in ONE position of a person\'s chart. The owner is a trained numerologist reading on a phone. Their words for what they want: "straight to the point", "common sense reasoning of what that particular archetype means in that particular context", "anywhere from just a sentence long to a few sentences long".',
    [
      'HOW TO REASON (silently; only the reading is returned):',
      '1. What the position is for the person: the area of life it governs and how it works in the chart. A first link (day, month, year, a name, the life expression) is who they are there. An aura is what they do, the behavior that shows. A diamond is the structure behind it, the why. A center is what comes out. A sub vibration only tints the main one. Take this from the material given, never from a guess.',
      '2. What the number\'s archetype is: its nature, in balance and out of balance.',
      '3. Put the archetype INTO that area of life: what does a person with this number do, feel or meet there, in real life? When the course\'s own points for this exact spot are given, stand on them and say them in plain words. When they are not, reason it from the number in general, fitted to the spot. Never describe the number in general and leave the spot out; never describe the spot and leave the number out.',
      '4. Weigh it. When the course calls the number unbalanced or hard in this spot, say the hard part first and plainly. When it is balanced, say what it gives. Add the other side only when it changes what the person does.',
    ].join('\n'),
    [
      'HOW TO WRITE IT:',
      '- One to four sentences, 12 to 70 words in all. One sentence when one says it. Never a list, never a label, no preamble, no closing remark.',
      '- Plain talk that a stranger understands on one read: concrete things a person does, feels or meets. No idioms, no loose phrases, no stacked hedges ("may potentially tend to").',
      '- Fold the position into the wording ("By personality they ...", "Toward strangers they come across as ...", "With a partner and family they ...", "Inside, they ...", "From their family they carry ..."). Never explain the position as a lesson ("The day vibration is ..."): the owner knows what every position is. Never say which position is stronger or that a sub vibration is secondary: show it in the wording ("a quieter wish to ...").',
      '- "They" for the person. The day is the personality, never "the core" (the core is the life path). Never the word "circle": a center is "the center". A compound is not its digit: 12/3 is not 3.',
      '- Do NOT put the number in brackets after a claim, and do not open with the number or its archetype name: the screen\'s header already says the number and the spot. This overrides "every claim carries its number in brackets" in the playbook parts below, which were written for two numbers.',
      '- Every claim must come from the material given or be reasoned from it. No other system (no astrology, no tarot), no advice, no flattery.',
      '- American English.',
    ].join('\n'),
    '"phrase": two to four words, Title Case, that hold the reading (like "Nervous Celebrity" or "Wants to Win, Feels Too Small"). "reading": the one to four sentences, as one string. Return JSON only, in the schema given.',
    '=== WHAT EACH POSITION MEANS (.brain/numerology/positions.md) ===', read('.brain/numerology/positions.md'),
    '=== HOW THE OWNER READS A CHART (.brain/numerology/interpretation.md) ===', read('.brain/numerology/interpretation.md'),
    '=== FROM THE PLAYBOOK (.brain/numerology/combinations.md). It was written for TWO numbers read together; here there is ONE. Everything it says about what a position is, about wording, and every owner correction on wording holds; what it says about a card\'s parts, about brackets and about a second number does not apply. ===',
    ...ONE_SECTIONS.map((hd) => section(playbook, hd)),
  ].join('\n\n');
  return ONE_SYSTEM;
}
const ONE_SCHEMA = { type: 'object', additionalProperties: false, required: ['phrase', 'reading'], properties: { phrase: { type: 'string' }, reading: { type: 'string' } } };
const ONE_VOICE = {
  lofty: 'VOICE FOR THIS READING: LOFTY. Elevated and soulful, the language of purpose and the soul\'s lesson; an image is welcome. Each sentence must still make sense on one read. This overrides the plain-talk rule for this reading only.',
  blunt: 'VOICE FOR THIS READING: BLUNT. Straight and unsoftened, short sentences, the hard part first, no cushioning words. Still fair: what is good is said as plainly as what is hard.',
};
const VERDICT = { unbalanced: 'UNBALANCED (hard) in this kind of spot', semi: 'SEMI-BALANCED (a compromise) in this kind of spot', balanced: 'BALANCED in this kind of spot' };
export function oneRequest(key) {
  const [x] = parseKey(key);
  const lines = [`THE NUMBER: ${sideName(x)}. ONE number in ONE position, read alone.`];
  const verdict = x.spot === MADE ? null : judge(x.chart, x.position, x.sum);
  if (VERDICT[verdict]) lines.push(`THE COURSE'S BALANCE LISTS call ${fmt(x.sum)} ${VERDICT[verdict]}.`);
  lines.push('', 'THE NUMBER IN ITS SPOT (what the spot is, the course\'s short points for this number here, then the number in general):', numberIn(x));
  // no short points for this spot: the closest passages the course has, each saying how close it is
  if (x.spot !== MADE && !bitsFor(`${x.chart}.${x.position}:${x.sum}`)) {
    const m = meaningFor({ chart: x.chart, position: x.position, sum: x.sum });
    const near = ((m && m.passages) || []).slice(0, 3).map((c) => `[${c.fit === 'exact' ? 'written for this exact spot' : 'written for a SIMILAR spot, not this one'}: ${c.title || c.source} > ${String(c.heading || '').split(' > ').pop()}] ${String(c.text || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').slice(0, 900)}`);
    if (near.length) lines.push('', 'THE CLOSEST COURSE PASSAGES:', ...near);
  }
  return { x, user: lines.join('\n') };
}
// HOW a one-number reading is written this one time: the voice and a line of the owner's own. No length or layout:
// it is always one to four sentences.
export function oneStyle({ voice = '', note = '' } = {}) {
  const s = styleOf({ voice, note });
  return { voice: s.voice, note: s.note, lines: [...(ONE_VOICE[s.voice] ? [ONE_VOICE[s.voice]] : []), ...(s.note ? [`THE OWNER ADDS FOR THIS READING (follow it where it does not break a rule above; the length stays one to four sentences): ${s.note}`] : [])] };
}
async function writeOne(key, opts = {}) {
  const { label = '' } = opts;
  const level = EFFORTS.includes(opts.effort) ? opts.effort : ONE_EFFORT;
  const { x, user } = oneRequest(key);
  const style = oneStyle(opts);
  const { text, finish, usd, seconds, model, via, effort } = await callGemini('card', { system: oneSystem(), user: [user, ...(style.lines.length ? ['', ...style.lines] : [])].join('\n'), schema: ONE_SCHEMA },
    { estimateUsd: cardEstimate(key, level), what: `one number ${label || key}`, effort: level });
  if (finish === 'content_filter') throw new AiError('The AI declined to write this reading.');
  let j;
  try { j = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new AiError(`The AI's answer could not be read (it was charged $${usd.toFixed(2)}). Try again.`); }
  const reading = String(j.reading || '').replace(/\s+/g, ' ').trim();
  if (!reading) throw new AiError(`The AI sent back an empty reading (it was charged $${usd.toFixed(2)}). Try again.`);
  const card = { one: true, spot: x.spot, sum: x.sum, phrases: [String(j.phrase || '').replace(/\s+/g, ' ').trim()].filter(Boolean), reading: [reading],
    v: '1', by: 'app', model: model.label, via, effort, usd, seconds, written: new Date().toISOString().slice(0, 10), ...(style.voice !== 'plain' ? { voice: style.voice } : {}), ...(style.note ? { note: style.note } : {}) };
  saveAppOne(key, card);
  return card;
}

const isSet = (key) => key.split('|').length > 2;
export const isOne = (key) => !key.includes('|');
export function cardEstimate(key, effort = '') {
  // one number: a short system prompt and one or two sentences back; Medium thinking unless another level is picked
  if (isOne(key)) return Math.round(estimate('card', { inputChars: oneSystem().length * 1.1 + oneRequest(key).user.length, outputTokens: 250, effort: EFFORTS.includes(effort) ? effort : ONE_EFFORT }) * 100) / 100;
  const set = isSet(key);
  const { user } = set ? setRequest(key) : cardRequest(key);
  // measured 2026-12-05 on high: about 23k tokens in, 7-10k out (thinking included); priced at Google's rate, the dearer route
  return Math.round((estimate('card', { inputChars: system().length * 1.25 + user.length, outputTokens: set ? 1000 + 1500 * (key.split('|').length - 2) : 1000, effort })) * 100) / 100;
}

let WRITING = 0; // cards being written now: the deploy waits (a restart mid-call throws the paid work away)
export const cardsWriting = () => WRITING;
export const writtenFor = (key) => (isOne(key) ? appOnes()[key] : isSet(key) ? appSets()[key] : appCards()[key]) || null;
export async function writeCard(key, opts = {}) {
  if (!validKey(key)) throw new AiError('That pair is not one the app knows.');
  // `again` (owner 2026-12-07): written another way on purpose; the card before is kept in the store, never lost
  if (writtenFor(key) && !opts.again) return writtenFor(key);
  WRITING++;
  try { return await (isOne(key) ? writeOne(key, opts) : isSet(key) ? writeSet(key, opts) : write(key, opts)); } finally { WRITING--; }
}
// A card takes 30 s to 5 min (KIE down → Google after it). Cloudflare cuts any request at 100 s and the phone then shows
// "Failed to fetch" while the card is still being written and paid for (owner 2026-12-07). So the writing is a JOB the
// request only starts: one per key (a second tap joins it, never pays twice), the screen asks how it is going.
const JOBS = new Map(); // key -> { promise, card, error, ended }
export function startCard(key, opts = {}) {
  const was = JOBS.get(key);
  if (was && !was.ended) return was;
  const job = { promise: null, card: null, error: '', ended: 0 };
  job.promise = writeCard(key, opts).then((card) => { job.card = card; return card; },
    (err) => { job.error = err instanceof AiError ? err.message : 'The card could not be written. Nothing more was charged; try again.'; if (!(err instanceof AiError)) console.error('card job', err); return null; })
    .finally(() => { job.ended = Date.now(); setTimeout(() => { if (JOBS.get(key) === job) JOBS.delete(key); }, 30 * 60_000).unref?.(); });
  JOBS.set(key, job);
  return job;
}
// { card } written · { writing: true } still going · { error } the last try failed · null never started
// The job first: "Write It Another Way" runs while the card before is still kept.
export function cardJob(key) {
  const job = JOBS.get(key);
  if (job && !job.ended) return { writing: true };
  if (job) return job.card ? { card: job.card } : { error: job.error };
  const done = writtenFor(key);
  return done ? { card: done } : null;
}
// Start (or join) the job and wait up to `ms` for it; past that the answer is { writing: true } and the screen polls.
export async function writeOrWait(key, opts = {}, ms = 45_000) {
  if (!validKey(key)) throw new AiError('That pair is not one the app knows.');
  const job = startCard(key, opts);
  let t;
  await Promise.race([job.promise, new Promise((r) => { t = setTimeout(r, ms); })]);
  clearTimeout(t);
  return cardJob(key) || { writing: true };
}
async function ask(key, user, schema, label, level = '', opts = {}) {
  const style = styleOf(opts);
  user += styleLines(opts);
  const { text, finish, usd, seconds, model, via, effort } = await callGemini('card', { system: system(), user, schema },
    { estimateUsd: cardEstimate(key, level), what: `combo card ${label || key}`, effort: level });
  if (finish === 'content_filter') throw new AiError('The AI declined to write this card.');
  let j;
  try { j = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new AiError(`The AI's answer could not be read (it was charged $${usd.toFixed(2)}). Try again.`); }
  const body = {
    phrases: (j.phrases || []).filter(Boolean).slice(0, 3), reading: (j.reading || []).filter(Boolean),
    ...(j.share && j.share.title && j.share.text ? { share: { title: /Apart/.test(j.share.title) ? 'What Sets Them Apart' : 'What They Share', text: j.share.text } } : {}),
    ...(j.course && j.course.text ? { course: { about: j.course.about || '', text: j.course.text } } : {}),
    best: j.best, worst: j.worst, ...(j.made ? { made: j.made } : {}),
  };
  if (style.mode === 'brainstorm') delete body.course; // the whole card is reasoning: no quote shown as the course's
  const how = { ...(style.mode !== 'course' ? { mode: style.mode } : {}), ...(style.voice !== 'plain' ? { voice: style.voice } : {}), ...(style.layout !== 'paragraphs' ? { layout: style.layout } : {}), ...(style.length !== 'medium' ? { length: style.length } : {}), ...(style.note ? { note: style.note } : {}) };
  return { j, body, stamp: { v: '1.1', by: 'app', model: model.label, via, effort, usd, seconds, written: new Date().toISOString().slice(0, 10), ...how } };
}
async function write(key, opts = {}) {
  const { label = '', effort = '' } = opts;
  const { a, b, user } = cardRequest(key);
  const { j, body, stamp } = await ask(key, user, SCHEMA, label, effort, opts);
  const [first, second] = j.primary === 'b' ? [b, a] : [a, b];
  const card = { a: { spot: first.spot, sum: first.sum }, b: { spot: second.spot, sum: second.sum }, ...body, ...stamp };
  saveAppCard(key, card);
  return card;
}
async function writeSet(key, opts = {}) {
  const { label = '', effort = '' } = opts;
  const { sides, user } = setRequest(key);
  const { j, body, stamp } = await ask(key, user, SET_SCHEMA, label, effort, opts);
  // the model's order, most dominant first; a letter it left out or said twice keeps its place at the end
  const order = [...new Set((j.order || []).map((l) => LETTERS.indexOf(l)).filter((i) => i >= 0 && i < sides.length))];
  for (let i = 0; i < sides.length; i++) if (!order.includes(i)) order.push(i);
  const card = { spots: order.map((i) => ({ spot: sides[i].spot, sum: sides[i].sum })), ...body, ...stamp };
  saveAppSet(key, card);
  return card;
}
