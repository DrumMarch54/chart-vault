# Life Events Across the Vault (Find → Events)

Owner 2026-12-10: "search the vault or search the internet for ... events and people's life ... see what they were in in the
yearly rows for the destiny rhythms during a particular event". 2026-12-25: "Fix these" (each row shows its destiny period and
year row), "Do it." (counted across the vault), then picked design B of `.brain/mockups/life-events-sheet.png` ("b").
Files: `server/events.js` (`allEvents`, `searchEvents`, `EVENT_KINDS`), `GET /api/events`, `routes.events` in `public/find.js`,
`test/events.test.js`.

## Rules
- FREE: no AI, no outside call. The events are the researched ones on each person's record (`events[]`, `died`); a date is
  never guessed here. An event before the birth year is left out.
- The third tab of Find: Look Up / Ask / Events. A strip of kinds (tap again = every event), a words box (every word must be in
  the event or the person's name), then two tabs: Events · N and Patterns.
- An event card (design B): name, date · age, the event (two lines), the period pill ("8 Saturn"), where in the period
  ("Middle of the Period"), the row's dates and what the row is made from, then ALL SIX numbers of the year row (Human Self and
  Psychic Self: Num., Aura, Shad.), written as the Year Rows popup writes them. A tap opens that person's Year Rows AT the event
  (`openEvent` → `yearRowsFor(img, ev)`); an event the record does not list (the day of death) joins the popup's list.
- The period and the rows are the Year Rows popup's own math (`periodsThrough`, `yearRows`), from the BIRTH-NAME chart: the
  longest name that is not a one-word study name ("MrBeast 16").
- Known to the day = the one row holding the day. Known to the month or the year = the period, and the card says why there is
  no year row. Never pick a row for a month.
- Died is EXACT: the person's own date of death (the dated event that says so, else one added from `died`). "His mother died"
  is not a death. Every other kind is the event's own words (`EVENT_KINDS`), a help for searching, never a fact about the person;
  a wrong word match is fixed in the kind's pattern.
- Patterns: every destiny period number, then the year row numbers (the Num. column of the Human Self; 9 and 9/9 are one
  number), each count beside CHANCE: the count if each event had fallen on any year of that same person's life so far (a year
  row: any day of that same year). A person born in a 9 year is in a 9 period all their life; without the yardstick that reads
  as a finding. No words about what a count means: the owner reads it.
- A tapped line shows only those events ("Only 5 Mercury Period: 40 of 231", Show All); the counts stay those of the whole search.
- Measured on the live vault 2026-12-25: 1,672 events, 396 people, 772 known to the day; 336 ms for everything, kept in memory
  until a person or a chart changes.

## Not built yet (owner 2026-12-10: "Yeah all of it sounds good")
Add an Event by hand; Find Life Events on the web for one person (about 1 to 3 cents each); filling the year-only dates.
