# Find: Look Up and Ask (built 2026-12-21, one Ask box since 2026-12-23)

Owner's rules, same force as CLAUDE.md. Design: layout A of `.brain/mockups/ask-anything-sheet.html` (owner: "A", "Go").
It replaced the four tabs Look Up / My Vault / Groups / Both of 2026-12-21.

Why (owner 2026-12-23, asking for "successful businesses that have a name of twenty five"): "I don't want to get back massive
long blocks of text"; the pattern cards were "unnecessary, I don't need that information"; SpaceX has to be drawn as SpaceX;
"it doesn't need to recount everything every time I reopen the screen unless I explicitly tell it to"; "I want to be able to
look anything up or ask any sort of question ... laid out in a very intuitive way".

- ONE Home tile "Find". Two tabs: Look Up (`#/lookup`, unchanged, always Haiku, no Strength) and Ask (`#/ask`). A tab tap
  REPLACES the screen (`swap`): Back goes home in one step. `public/find.js`; the server side is `server/questions.js`.
- Ask: one box; Where to Look = My Vault / Internet / Both (`askPlace`); Strength folded in one row (`askLevel`, one choice for
  every place); the price or "Asks Before $2" on the button; Past Questions, one list for all three places.
- Keys: `a<id>` = an `asks` row (vault, or Both when `research_id` is set), `r<id>` = a `research` row. A research inside a Both
  question is never listed twice; removing the question removes its research.
- The SAME words in the same place open the saved answer, free. Only Search Again (`fresh`) pays; the old answer stays.
- Answer (`#/answer?q=KEY`): the question small; ONE big line; at most a few short lines; the charts that fit, each with its
  name, what fits and the date; then "More, Only If You Want It": What These Charts Share, Find More, Check the Dates, Save to
  Vault (none ticked), Change Who Is In. A long answer from before is its first sentence, the rest behind Read the Long Answer.
- NOTHING unasked for: no pattern card, no explanation, no recount and no paid step without its own button.
- A plain question ("when did Apple go public") is `mode: 'answer'`: one web-searched sentence with its page, no charts.

## A number in the question (`server/rules.js`, `runFit` in server/research.js)
- The AI NEVER adds up a letter. The plan says which spot and which number (`rules`: a position key, `name.total` or
  `birth.day/month/year`); the AI then lists well-known names, part by part, and the app adds up every one with its own engine
  and keeps the true matches. The first build let the AI do the sums: $1.43, a failed round, wrong charts.
- The chart is drawn from the name that fits (`match_name`): a business by its brand first, then the registered name; a person
  by the birth name first, then the known name. The registered name stays as a fact on the person's page.
- Only matches are then looked up for their date, always on Haiku. A page that changes the date or name is tested again; whoever
  stops fitting is unticked with the reason, never deleted. No page = No Date Found, never a guess.
- A spot the app cannot place is said on the screen; it never searches without the number.
- The $2 stop holds for every step (names and dates). A personal category keeps the careful way (a page for everyone).

## Counts
- What These Charts Share keeps its count (`research.counted`). After an app update the kept count opens at once and
  `warmCounts` counts it anew in the background, one a minute.

## Only what pertains (owner 2026-12-23: eleven PEOPLE with a 25 life expression under a question about businesses named 25)
- `vaultHalf` (server/questions.js): in a Both question with a number the app tests the vault itself with the internet half's
  rules; a business question looks only at charts the vault knows as a business (`field:business`). What the AI picked is never
  shown unchecked. An answer that says nothing was found shows no charts, wherever it looked.
