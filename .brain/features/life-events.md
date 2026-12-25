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

## A person's own events (owner 2026-12-25 "Do it."; `server/person-events.js`, table `person_events`)
- Three places, ONE list (`mergeEvents`): the researched record, the owner's own (Add an Event), the web's (Find Life Events
  on the Web). The person is the name under the picture, so every chart of theirs shows them; Find → Events counts them too
  (someone with no researched record, a family member, is a person there by that name).
- The researched events are never reworded or removed. A row with the same year and words as one only gives it its day.
- Add an Event: what happened + the year (month and day may stay empty). A day that is not real is refused in plain words.
- Find Life Events on the Web: ONE paid search for ONE person through `callModel` (the cheap model, 2 searches at most,
  about 2 cents, refused at the cap). Kept ONLY with a date to the month or the day AND a page the search itself returned;
  no page, no event. Only for a person the vault has a researched record for (a public figure): never a family member.
- The owner's own and the web's can be removed (hold); the log says what was removed.
- `GET/POST /api/images/:id/events`, `POST /api/images/:id/events/find`, `DELETE /api/person-events/:id`; `test/person-events.test.js`.
- On screen (owner picked design A of `.brain/mockups/life-events-add-sheet.png`, 2026-12-25): the Year Rows popup's Life
  Events card, opened from a chart (`yearRowsFor` reads `GET /api/images/:id/events`). Under the list: "+ Add an Event" (a
  sheet: what, year, month, day) and "Find More on the Web" with its price ON the button (only for a person with a researched
  record). An added row says Added by You / Found on the Web; tapped, its gold card shows the page and Hold to Remove. The card
  shows even with no events ("No events yet."). A Quick Chart's Year Rows (no saved person) has no buttons.

## Filling the missing days (free, by a session; `tools/people/wiki-lines.mjs`, `add-dates.mjs`)
BRIEF.md's third pass again, cheaper: `wiki-lines.mjs "<name>" <years>` prints only the sentences of the person's Wikipedia
article that name those years; a researcher answers with the date and the words that state it; `add-dates.mjs` keeps an answer
only when the seed holds that exact event, the date is real, inside the event's year, says more than the seed and agrees with a
month the seed already has; then `merge.mjs`. Most events without a day are vague ("rose to fame") or not on Wikipedia.
