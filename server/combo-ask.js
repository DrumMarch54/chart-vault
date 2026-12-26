// Ask About This Reading (owner 2026-12-05: "after it spits out the reading on that screen I would like to be able to
// ask questions"): questions under the reading of numbers picked by hand (public/picks.js), follow-ups included. The
// AI gets what the card's writer got (the course's points for each number in its spot, the course on them together,
// how they sit on the chart: combo-write.js cardRequest / setRequest), the card(s) on the screen, and the earlier
// questions and answers on this screen, so "and in love?" means this reading. Paid, through the one door
// (server/ai.js callGemini, kind 'text'); never called by a test. Not stored: the screen keeps the talk while it is open.
import { callGemini, estimate, AiError } from './ai.js';
import { cardRequest, setRequest, oneRequest, writtenFor, sideName, parseKey } from './combo-write.js';
import { chatCardFor } from './neighbors.js';
import { validPickKey } from './picks.js';

const MAX_QUESTION = 500;
const MAX_TURNS = 6; // earlier questions sent along; older ones drop off
const MAX_ANSWER = 2500; // each earlier answer, cut

const SYSTEM = `You answer the owner's questions about ONE reading: numbers picked together (or one number picked alone, in its spot) on a Chaldean five-chart numeroscope, as taught in the course whose material is given. The owner is a trained numerologist reading on a phone and may ask follow-up questions; earlier questions and answers on this screen are given.
- Stand on the material given: the course's points for each number in its spot, the course's words on the numbers together, and the reading card(s) already written. Every meaning you state must come from them or be reasoned from them; put the number(s) in brackets after each claim, like (13/4, 8). Say when the material does not cover what is asked.
- Keep the course's distinctions: a compound is not its digit (12/3 is not 3), a spot is not another spot. Never say "circle": a center's two numbers are "in the center". Write "they" for the person.
- Numbers are written like the course: 15/6, one-digit numbers plain. American English. Plain words, short paragraphs or a few bullets. No preamble, no disclaimer, no repeating the question.
- Length: 60 to 200 words unless the question asks for more.`;

const lines = (x) => (Array.isArray(x) ? x : x ? [x] : []).filter(Boolean);
// A card as plain text, chat-written (position, reasoning) or app-written (reading); field names are the card's own.
export function cardText(card) {
  if (!card) return '';
  const out = [];
  if (card.phrases && card.phrases.length) out.push(`Phrases: ${card.phrases.join(' · ')}`);
  for (const [k, title] of [['reading', 'The Reading'], ['position', 'By Position'], ['reasoning', 'My Reasoning']]) if (lines(card[k]).length) out.push(`${title}:\n${lines(card[k]).join('\n')}`);
  if (card.share && card.share.text) out.push(`${card.share.title || 'What They Share'}: ${card.share.text}`);
  if (card.course && card.course.text) out.push(`The course${card.course.about ? ` (about ${card.course.about})` : ''}: ${card.course.text}`);
  if (card.best) out.push(`At best: ${card.best}`);
  if (card.worst) out.push(`At worst: ${card.worst}`);
  if (card.made) out.push(`What they make: ${card.made}`);
  return out.join('\n');
}

export function comboContext(key) {
  if (!validPickKey(key)) return null;
  const sides = parseKey(key);
  // one number alone (owner 2026-12-26): what its short reading's writer read
  const { user } = sides.length === 1 ? oneRequest(key) : sides.length > 2 ? setRequest(key) : cardRequest(key);
  const cards = [[writtenFor(key), 'THE READING ON THE SCREEN'], [sides.length === 2 ? chatCardFor(key) : null, 'THE CARD WRITTEN BEFORE (also on the screen)']]
    .filter(([c]) => c).map(([c, t]) => `${t}\n${cardText(c)}`);
  return { text: [user, '', ...(cards.length ? cards : ['NO READING IS WRITTEN YET for these numbers: answer from the course material above.'])].join('\n\n'),
    label: sides.map(sideName).join(' + ') };
}

const clean = (s, max) => String(s || '').trim().replace(/\s+/g, ' ').slice(0, max);
export function historyOf(history) {
  return (Array.isArray(history) ? history : []).map((t) => ({ q: clean(t && t.q, MAX_QUESTION), a: clean(t && t.a, MAX_ANSWER) }))
    .filter((t) => t.q && t.a).slice(-MAX_TURNS);
}
export function comboAskRequest(key, question, history) {
  const q = clean(question, Infinity);
  if (!q) throw new AiError('Type a question first.');
  if (q.length > MAX_QUESTION) throw new AiError(`Keep the question under ${MAX_QUESTION} characters.`);
  const ctx = comboContext(key);
  if (!ctx) throw new AiError('Pick one to six numbers the app knows.');
  const past = historyOf(history);
  const user = [ctx.text, ...(past.length ? ['EARLIER ON THIS SCREEN', ...past.map((t) => `Q: ${t.q}\nA: ${t.a}`)] : []), `THE QUESTION\n${q}`].join('\n\n');
  return { user, label: ctx.label };
}
export const comboAskEstimate = (user) => estimate('text', { inputChars: SYSTEM.length + user.length, outputTokens: 700 });

export async function askAboutCombo(key, question, history) {
  const { user, label } = comboAskRequest(key, question, history);
  const r = await callGemini('text', { system: SYSTEM, user }, { estimateUsd: comboAskEstimate(user), what: `combo question ${label}` });
  if (r.finish === 'content_filter') throw new AiError('The AI declined to answer this.');
  if (!r.text) throw new AiError('The AI sent back an empty answer. Try again.');
  return { text: r.text, usd: r.usd, seconds: r.seconds };
}
