# Archetype lines (built 2026-10-21): words on a combination of numbers

(Moved verbatim from CLAUDE.md on 2026-12-05 to save tokens. Same force as CLAUDE.md: these are the owner's rules.)

- The owner's ask: "wholesome (24/6) expander (12/3)". `server/archetype-words.js` is the word bank: every number 1-99
  with its course title and alt title, bright adjectives and nouns, shadow adjectives and nouns, drafted by a Claude
  session from the guides' Balanced/Unbalanced headings; THE OWNER CORRECTS WORDS THERE (one line per number, `|`-separated).
  `server/archetypes.js`: the first number gives the adjective, the second the noun, a third is the crown (the dharma
  diamond over the higher self); `LINES` names the pairs drawn on every chart (Higher Self, Core and Reality, Name
  Chart, Mind and Emotion, Life Expression and Pillar, Outer Psyche, Inner Psyche); bright and shadow wordings rotate
  through the word lists. `GET /api/images/:id/archetypes`, `GET /api/archetypes/phrase?num=&pos=`.
- Screens: on the chart sheet they are the Insights tab's "Key Combinations" (reading.js `insights`, owner 2026-12-07:
  positions + numbers in gold, the words under them, tap = the combination card). Before that (`public/archetypes.js`): "Archetypes" cards (tap = the tool with those
  numbers); the Archetype Words tool (`#/archetype`, home Tools) with two or three number rows, an optional position
  per row for its label, Swap the Order, and each number's words. No AI; the course's titles only.
