// The combination cards written in the app (server/combo-write.js, paid, one per pair): data/combo-cards-app-v11.json.
// Read and written only here; server/neighbors.js shows them beside the cards the writing chats made.
// RESET 2026-11-30 (owner: "the paid calls I already did, I want them reset so that I can rewrite them with this new
// style"): the v1 paid cards stay in data/combo-cards-app.json as the backup, never read again; v1.1 cards start empty.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const file = () => path.join(config.dataDir, 'combo-cards-app-v11.json');
export function appCards() { try { return JSON.parse(fs.readFileSync(file(), 'utf8')).cards || {}; } catch { return {}; } }
export function saveAppCard(key, card) {
  const cards = appCards(); cards[key] = card;
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ about: 'Combination cards written in the app in the v1.1 style (server/combo-write.js), paid, one per pair. The v1 paid cards are the backup in combo-cards-app.json.', cards }, null, 1));
  fs.renameSync(tmp, file());
}
