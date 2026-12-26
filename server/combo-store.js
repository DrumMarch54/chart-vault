// The combination cards written in the app (server/combo-write.js, paid, one per pair): data/combo-cards-app-v11.json.
// Read and written only here; server/neighbors.js shows them beside the cards the writing chats made.
// RESET 2026-11-30 (owner: "the paid calls I already did, I want them reset so that I can rewrite them with this new
// style"): the v1 paid cards stay in data/combo-cards-app.json as the backup, never read again; v1.1 cards start empty.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const file = () => path.join(config.dataDir, 'combo-cards-app-v11.json');
// A card written again another way (owner 2026-12-07: short, long, bullet points) takes the place of the one before;
// the one before is kept under `earlier` in the same file, newest first, never shown and never lost (it was paid for).
const whole = (f) => { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return { cards: j.cards || {}, earlier: j.earlier || {} }; } catch { return { cards: {}, earlier: {} }; } };
const put = (o, key, card) => { if (o.cards[key]) o.earlier[key] = [o.cards[key], ...(o.earlier[key] || [])]; o.cards[key] = card; return o; };
export const earlierCards = (key) => [...(whole(file()).earlier[key] || []), ...(whole(setFile()).earlier[key] || []), ...(whole(oneFile()).earlier[key] || [])];
export function appCards() { return whole(file()).cards; }
export function saveAppCard(key, card) {
  const { cards, earlier } = put(whole(file()), key, card);
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ earlier, about: 'Combination cards written in the app in the v1.1 style (server/combo-write.js), paid, one per pair. The v1 paid cards are the backup in combo-cards-app.json.', cards }, null, 1));
  fs.renameSync(tmp, file());
}

// SETS: three to six numbers picked by hand on a chart and read together (server/picks.js, owner 2026-12-04: "I want
// the ability to do three or four"). One paid card per set (spots + numbers, never the person): data/combo-sets.json.
const setFile = () => path.join(config.dataDir, 'combo-sets.json');
export function appSets() { return whole(setFile()).cards; }
export function saveAppSet(key, card) {
  const { cards, earlier } = put(whole(setFile()), key, card);
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = setFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ earlier, about: 'Cards for three or more numbers picked by hand on a chart (server/combo-write.js writeCard, paid, one per set).', cards }, null, 1));
  fs.renameSync(tmp, setFile());
}

// ONE number in its spot, read alone (server/combo-write.js `writeOne`, owner 2026-12-26: "just press one number ... and
// have you interpret that position"). One short paid reading per spot + number, never the person: data/combo-ones.json.
const oneFile = () => path.join(config.dataDir, 'combo-ones.json');
export function appOnes() { return whole(oneFile()).cards; }
export function saveAppOne(key, card) {
  const { cards, earlier } = put(whole(oneFile()), key, card);
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = oneFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ earlier, about: 'Short readings of ONE number in its spot, picked by hand on a chart (server/combo-write.js writeOne, paid, one per spot and number).', cards }, null, 1));
  fs.renameSync(tmp, oneFile());
}
