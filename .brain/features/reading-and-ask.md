# Reading a chart (built 2026-10-16): facts, AI reading, Ask the Vault

(Moved verbatim from CLAUDE.md on 2026-12-05 to save tokens. Same force as CLAUDE.md: these are the owner's rules.)

- `server/facts.js`: the rules from the Hub, free and instant (nexus, repeated numbers, unbalanced and
  karmic numbers by position, center balance, 4-8 tension, rarity, weaving pairs; `BALANCE` is the one
  list; `chartScores` / `rankCharts` give "worst charts" and "most influenced by N"). No AI in it.
- `knowledge/`: the Hub as text (`knowledge/raw/`, one file per Drive doc), indexed per number and
  topic by `tools/build-knowledge.mjs` into `knowledge/index.json` (rebuild after adding a document).
  `server/knowledge.js`: `coreText()` (how to read) and `contextFor(values)` (the course on this chart's
  numbers). The AI gets course words only, cited by source; never a guessed meaning.
- `server/reading.js`: Claude Opus 5.5 writes a reading from the numbers, the facts and the course passages;
  stored in `readings` (migration 7) with the owner's choices: Length (Short = straight to the point /
  Normal / In Depth), Focus (Everything, Nexus, Mind and Emotion, Pain Points, Strengths, Name Chart, Psyche,
  Career and Money, Love, Business) and a free note. Same choices again = the stored one, free; "Write
  Again" pays for a new one; every reading is kept. The request is cache-friendly: system (style + core)
  and the chart block are byte-stable and marked for reuse; the choices and the question come last. Questions about
  a chart are stored under it. `server/ask.js`: Claude Haiku 5.5 answers "Ask the Vault" with tools that run
  the app's own searches and ranks (`find_charts`, `rank_charts`, `chart_numbers`, `find_people`,
  `show_charts`); the answer carries the ids to show. Both go through `server/ai.js`.
- Screens: `public/reading.js` (viewer sheet "Reading", `#/ask`, Settings → `#/ai` for the key and cap,
  the cap banner on home). Owner's cap: $8 a month; warn in the app at 80 % and at the cap. The key is
  shown as "ends in …xxxx" only. The dev app has a FAKE model (`tools/dev-app.mjs`); `test/ai.test.js`
  proves the key never leaks and the cap blocks. Measured 2026-10-16: a reading about 25-40 cents (about 50k tokens in,
  mostly course passages); a question about a chart about 3 cents while cached; a vault question about a cent. Never call the model from a test or a tool.

- GEMINI (owner 2026-12-05, "switch everything over to the Neon 4"): readings, questions about a chart and Ask About This go
  through `callGemini` (Gemini 4 Neon, KIE first, Google backup). The thinking level is ONE setting for every Gemini call,
  Settings → AI Reading → Gemini thinking level (Low / Medium / High / Extra High, default High, `gemini_effort` in
  data/ai.json); the price before the tap adds its thinking tokens (`THINK_TOKENS`). Ask the Vault, Look Up and Research a
  Group stay on Claude (cost ~30x on Gemini high, and their web search is Claude's); the research summary and who-fits check too.

- SINCE 2026-12-23 the Ask screen is `public/find.js` (`find.md`, which wins where they differ). A vault answer is ONE sentence of
  at most 25 words, then at most three short lines; only charts that fit EVERYTHING asked; none fits = say so, show nothing.
  `find_by_kind` = a kind of person, with a number when asked.

- ASK THE VAULT, KEPT (owner 2026-12-07: could not read what was typed, an answer failed, and after backing out
  "there was no way to go back to that question"). Rules:
  - The question box is a tall box that grows with the words (`.askq`, 19 px), Ask is its own full-width button under it.
    Never a one-line box beside a button. A half-typed question survives leaving the screen (`askDraft`, this session).
  - Every question is a row in `asks` (migration 13) from the moment it is sent and is answered in the background
    (`startAsk`): running -> done (answer + chart ids) or failed (the reason in screen words). The screen only reads the
    row (`GET /api/asks/:id` every 1.5 s while running), so leaving loses nothing. Coming back opens the one still
    thinking, else the one open last. Past Questions lists them all; a failed one has Ask Again and Edit the Question;
    Hold to Remove deletes one. A restart marks a thinking one failed (`recoverAsks`). A deploy waits for one (`isBusy`).
  - A tool call's chart and position go through `resolveSpot`: a label is taken for its key, an unknown key is REFUSED
    with the keys to use. Never let an unknown key through: it matches nothing and reads as "no charts" (the 52/7 case:
    18 charts hold it, the answer said none). The last turn (`MAX_TURNS`) may not call tools, so there is always an answer.
  - "What do they share / the theme of": tool `what_they_share` = the app's own group count (`sharesOf`) + kinds of people.
    The answer comes from that only; never a number's meaning from the model's own knowledge.
  - BIRTH DATE (owner 2026-12-16, "celebrities born on the 17th" came back with a written tool call and no charts): tool
    `find_by_birth` (day / month / year, any of them) filters the whole vault by the typed date. A `show_charts(...)` the model
    writes as words is taken as the charts to show and cut from the answer (`takeWrittenShow`); never shown to the owner.
  - The snapshot's "ASK THE VAULT" lines show the last five questions with status and reason.
  - STRENGTH (owner 2026-12-07: "I should be able to adjust the model ... I may want to do something big"): three buttons
    under the question box, remembered on the phone (`askLevel`): Quick (Haiku 5.5, low effort, about 1 cent), Deep
    (Opus 5.5, medium, 10 to 30 cents), Deepest (Fable 5.2, high, 25 to 75 cents). `ASK_LEVELS` in server/ask.js is the one
    list; the screen reads it from `GET /api/asks`. The Ask button always shows the price of the pick. Deep and Deepest
    may search longer and answer in full. The row keeps its `level` (migration 14). Prices are an estimate from the
    measured Quick question; the real cost shows on each answer.

- HARD PAIRS AND GOOD SIGNS (owner 2026-12-10, "Build it all"): `server/pair-rules.js` holds the approved list
  (`.brain/numerology/watch-pairs-approved.md`, from the Main Combo Guide): hard pairs, three or more together, illness,
  addiction, good signs. `GET /api/images/:id/pairs`. A line counts only when its numbers are linked: neighbors.js's pairs,
  names side by side, or an essence aura with its two parents ("in proximity or relationship"). A plain digit is its family
  up to 45; a compound is itself; the more exact line wins over a looser one of the same kind or the other side.
  Insights: Good Signs under Key Combinations; Hard Pairs / Three or More / Illness / Addiction under Watch Out, one row per
  line, "In N places" opens the places, a tap opens the combination card. Illness lines are IN, worded as themes.
