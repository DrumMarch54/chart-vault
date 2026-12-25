# The paid tool's 23 personal reports, read chart by chart (2026-12-25). Research only: nothing built.

Why: the owner wants every tapped spot to show what the official material says about THAT number in THAT spot.
NotebookLM (notebook 4db99faf-219b-470c-9a12-f9e501cf1894) cannot be opened from a cloud session (Google sign-in),
so the reports themselves were read: Drive "Class PDF > Charts", the four Merged Charts PDFs (ids in
hub-scan-2026-10-21.md section 5), `curl` by link, `pdftotext -layout` to m1.txt..m4.txt, then
`node tools/report-catalog/catalog.mjs <dir>` (every section, the numbers it covers) and
`node tools/report-catalog/overlap.mjs <dir>` (how much of each section's words knowledge/raw already holds).

## The main finding
The paid tool prints the GENERAL description of the number ("NUMBER: 36 / ARCHETYPE: ...", the website 1-99 text)
for most spots. For those spots the official material has no spot-specific words, so the app showing the general
guide there is what the tool does too. Spot-specific words exist only for the spots in the next list.

## Spots where the report has words written for the spot
In the store already (the app's docs are the same text): name chart mind and emotion center (main vibration, sub
vibration, the combination), love / friends / associates aura ("Number N as the love life aura"), pillar, spine
("N as spine number"); psyche childhood, teenage, twenties, challenge number, pillar; higher life path ("How to
awaken higher life path number N").
NOT in the store (new words, to be added after the owner's go):
- Little life path: "YOUR LIFE PATH NUMBER IS N / This is the core number of the soul" (about 7% in the store).
- Dharma number: "I. YOUR DHARMA NUMBER IS N / Fusion of the conscious and subconscious mind ..." (4%).
- Year: "YOUR YEAR DIGIT SUM IS N" (1-9) and "YOUR YEAR VIBRATION IS N" (15, 17, 19, 20, 22-25, 27, 28). The app
  shows only six borrowed Forecasting-book lines for the year today.
- Month: "YOUR MONTH VIBRATION IS N" ("The number 5 as your month energy means ...", 1-3, 5-9, 11, 12; 32%).
- Day vibration: "More in depth with the N aspect of N" and "The N vibration and career choice" (11-23%).
- Name chart diamonds, one short paragraph per number: mind, emotion, love life, friends, associates, brand, spine
  diamond (17-32%); about 20 numbers each.
- Brand aura: only 9 numbers, partly general (66%).
- What each spot IS (the intro before the number): outer influence, inner influence, soul archetype, target number,
  psyche mental / emotional strategies, adult potential, vocation and personality spots. For `server/spot-what.js`.

## Spots where the report prints only the general number text
Higher self: outer diamond, inner diamond, dharma diamond, soul archetype (nexus), target number, outer influence,
inner influence. Psyche: mental strategies, emotional strategies, adult potential, big psyche life expression.
Vocation: big and little heart's desire, mind diamond, emotion diamond, middle name diamonds, pillar.
Personality: big and little personality, mental charisma, emotional charisma, pillar.
Name: first name, middle name, surname, life expression (plus "How to awaken the power of life expression N").

## Limits
23 reports = only the numbers those 23 people have (the lists per section are in catalog.mjs's output). A number no
report has needs another report or the course book. The reports' names for spots (Outer Influence, Soul Archetype,
Mental Charisma) should go into lingo.md when this is built.
