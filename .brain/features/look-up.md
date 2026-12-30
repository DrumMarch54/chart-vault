# Look Up Someone (built 2026-11-01)

(Moved verbatim from CLAUDE.md on 2026-12-05 to save tokens. Same force as CLAUDE.md: these are the owner's rules.)

- Home "Look Up" tile, or press and hold the app icon (manifest shortcut, `#/lookup`): type a name or describe someone.
  No microphone button anywhere (owner 2026-11-23: the keyboard's own speech-to-text does it); the box takes the cursor at once. `server/lookup.js`: the vault first, free
  (`vaultMatches`); then Claude Haiku 5.5 with the web search tool finds the birth name and date (`give_answer`, up to
  three people). Searches cost $0.01 each on top of tokens (`WEB_SEARCH_USD` in ai.js). A source is shown only if the
  search returned it; no source = "unsure". Nothing is saved until Save to Vault (`/api/quick/save` with `title` = the
  public name). Lookups are in the snapshot (LOOK UP SOMEONE). Screen: `public/lookup.js`.
- Businesses and organizations too (owner 2026-11-14): `kind: business` = the REGISTERED name (register first) and the DATE OF
  INCORPORATION (Module 12: the company's birth date; LLC/Inc./Corp. not counted, `chartName`). Every other name and date the
  sources give is laid out as tap-to-pick buttons (`names`/`dates`), never decided for the owner: a name with a legal ending
  both ways (`ending`, `with`), the founding AND registration dates, a year-only date listed (`partial`), where it is recorded
  (`register`). "Not right? Tell it more" re-searches.
- Same name, other person (owner 2026-11-22, "James Holmes shooter" ≠ a football player): every result carries `match`
  (fits / maybe / same_name) + `match_why` against every detail said; only `fits` can be sure; same_name results sit folded
  under "Others With This Name", never mixed with the ones that fit.
- Digging (owner 2026-11-22, "be clever"): up to 8 searches; past encyclopedias to social birthday posts ("bday",
  "happy birthday"), Find a Grave, obituaries, genealogy and court records. Every name and date lists where it was
  found (`from`, only a page the search returned); a person's lists always show, even with one choice.
- Birth dates it missed (owner 2026-12-21, "if it doesn't have their year, then you still need to show the information"): a
  birthday with no year (`MM-DD`, `no_year`) is a date like any other: shown under Born, fills the day and month boxes, the year
  is typed. A person with no full date gets ONE more dig (`DIG_SEARCHES`), the better answer kept; no second dig after 45 s
  (the phone's connection). The AI may open whole pages (`web_fetch`, free besides tokens). Haiku was not the problem:
  it had found Sean Gatz's March 31 and the answer form had no way to say it. Never let the form drop what was found.
- Audit of the first 100 real searches (2026-12-22; how to redo it: HISTORY that day). What it fixed, keep all of it:
  a date given only in the list is the card's date (`given`, never "date not found" above a date); a part of a date (year,
  month and year, day and month) is a BUTTON that fills its own boxes, so two parts combine; a note under three words is
  dropped (`noteOf`: "placeholder", "x", "no-op"), an empty answer with such a note is asked again; the second dig also runs
  for a person with no birth name or a business with no full date, on effort high; `known_as` is the bare name (no brackets);
  no fan nicknames among the names; the second dig is a FRESH conversation carrying only what was found (carrying the pages cost 12 cents: Haiku is 5x past 100,000 tokens); the AI is told today's date; pages opened are counted (`pages`, card + snapshot);
  Past Searches lists up to 1000 (100 hid the oldest); Ask a Question may open pages too. A dropped connection (phone
  locked, app in the background) no longer loses a paid search: the card fetches the kept answer (`recover` in public/lookup.js).
- Past Searches (owner 2026-11-16): every web search's whole answer is kept in `lookups` (migration 9, `storeLookup`);
  the Look Up screen lists them under the box, a tap opens one free (`#/lookup?past=<id>`, vault matches redone), hold to remove.
- Events too (owner 2026-12-08, "I should definitely be allowed to look up events"; it had answered "This is an event, not a
  person or business, so no people are listed"): `kind: event` = the event's name + the day it happened (the course: a name can
  be given to an event, biz-product-numeroscopes). Several events in one ask = one card each. Same card, words say Event name / Happened.
- From the home search (owner 2026-12-10, "a button I can click ... if I don't find what I'm looking for"): every name typed in
  the search box ends its drop-down with "Look Up “<name>” on the web" (`lookrow`, not a number), and a name search with no
  charts shows "Look Up “<name>” on the Web" under "No charts match." Both open `#/lookup?q=`, which searches at once
  (vault first, free; then the web). Enter in the search box never picks it: a web search costs money.
- A picture of each result (owner 2026-12-10, "whenever I use the lookup feature, it shows me an image of the person"):
  `server/lookup-photos.js`, free (Wikidata + Commons, the same rule as the chart photos: a picture ONLY when exactly one
  Wikidata item with the name was born / founded / happened on the result's date; a wrong face is worse than none). A person:
  their photo; a business: its logo on white (else its picture); an event: its picture. Found in about 1-2 s after the web
  search, kept with the search (`photos_checked`); an older past search gets its pictures the first time it is opened.
  Card: name + who at the top with the picture beside them (72 px square), tap = the whole picture with who made it and its
  licence, tap again closes; then the chart. No match: no square. Files kept in data/photos/ (found.json lists them).
  Snapshot: LOOK UP PHOTOS. This step asks only Wikidata and Commons; whoever still has none goes on to Web pictures (end of this file).
- Rapid fire (owner 2026-12-10, "type in one person's name and then immediately go and type another person's name"): every
  search is its own card in `$out`, newest on top, its words as the title ("“Theo Von”" + status: searching / Found: X /
  Already in your vault / Nobody found); a tap on the title folds it. The box empties at once and keeps the cursor; Search is
  never locked. A line under the box counts the searches still running. "Search the Web Anyway" re-runs in its own card;
  "Not right? Tell it more" starts a new card.
- Stop (owner 2026-12-29, "when I send it off, I should be able to stop it ... a button to stop it on the search tag or chip"): a
  Stop pill (turning ring + square) on everything sent off here: the search's own chip, a question ("Looking into it…"), the social
  media search. The phone names each one (`run`), `POST /api/lookup/stop` names it back; `stoppable` in ai.js carries the stop
  to every paid call inside, and no new one starts. A dropped connection NEVER stops anything (its answer is paid for and kept).
  Stopped = nothing kept, not even a half answer; the chip says about what was used, and Stop turns into Search Again. A stopped
  question goes back in its box. The AI service does not say what a cut-off call cost, so the call's estimate is counted; a social
  media reader run already started finishes in the background and its real cost is booked. Try it: `SLOW=6 node tools/dev-app.mjs`.
  Not built: Stop on the Ask tab's internet searches (server/research.js).
- Ask a Question (owner 2026-12-13, "something somewhere where I could actually ask a question ... about the date ... type it in
  the text box and then it goes and searches the web"; design B picked: `.brain/mockups/lookup-ask.html`): ONE box under the
  whole search (after the cards, above "Not right? Tell it more"), only on a web search that was kept (has an id). `askLookup` in
  server/lookup.js, `POST /api/lookups/:id/ask`: Claude (the lookup model) is handed everything the search found and the last
  six questions, searches the web only when it needs to (up to 4 searches, about 1 to 5 cents), answers facts only (no
  numerology). Sources shown = cited pages the search returned (or the kept search's own). Every answer kept in the search's
  result (`asks`, last 20) and its cost added to the search's; a past search opened again shows them free. Snapshot: QUESTION lines.
- Married women (owner 2026-12-19, "whenever I look up a woman who's been married, I'm always going to want to see her birth
  name and her ... updated name after she got married ... some women keep their last name and it sort of changes to a middle
  name"): the search always finds her FULL birth name, her full legal name after each marriage (`name_changes`: name, what =
  year + husband, how it changed, where found) and `name_story` (one plain line). The card lists Birth name / Married name /
  Goes by / Born, then the story in a yellow box; the name list offers every one (birth, married, the name she goes by), each
  its own chart. After Save to Vault, tapping another name makes the button save a new chart (same name under the picture =
  the same person). A middle part is never guessed. Same for anyone who legally changed their name.
- Countries (owner 2026-12-20, "I need to be able to search a country ... find the official registered name of the country and
  the official date it was registered or started ... all the dates, every date that might be relevant"; it had answered
  "Japan alone is a country, which is not a person, business ... so I left the list empty"): `kind: country` = the OFFICIAL
  name (English, plus the name in its own language and earlier official names with years) and EVERY start date as tap-to-pick
  buttons (founding / traditional founding, independence, unification, constitution signed and in force, republic proclaimed,
  UN admission; up to 12), never decided for the owner. Card words: Official name / Founded; picture = its flag (Wikidata P41).
- Result screen, layout A (owner 2026-12-22: "massive blobs of text ... less cluttered, but you also need to be showing all of the
  relevant information"; mockup `.brain/mockups/lookup-result.html`): ONE card (the best match): who, chart, then one row each for
  the name, the date, Sources and Notes, Already in Your Vault; a tap opens the choices in a sheet. No yellow boxes and no
  explaining paragraphs on the card or under the search bar: doubts, notes and pages live behind Sources and Notes, whose row
  says it in 3 words ("Check before saving"); Maybe / Same name is a pill. The date's typing boxes sit behind Fix the Date (open by
  themselves when only the year is missing). A married woman's names stay open on the card. Every other result is one row under
  it ("Goes With It" / "Also Found"); a tap brings it up. One box under all: Ask, or Search Again with a detail.
- The name is edited right above the chart (owner 2026-12-29: "I should be able to edit what's on the name line right there ... I don't
  want to have to click into a quick chart tool"; design A of `.brain/mockups/lookup-name-edit-sheet.png`): a box, "Name on the Chart",
  the chart redrawn with every letter; while the phone's keyboard is up the box sits at the top and the chart shrinks to fit above the
  keyboard (`room`). The foot of that box (owner 2026-12-30, "make it
  incorporate it in the most intuitive and intelligent way") says what the name is and "4 names ›", the whole foot one tap to pick another;
  typed by hand, "Put Back" takes its left side (a married woman's names stay open under the chart). The words there may shrink, the
  count never: a long line had pushed it off the screen and the whole page slid sideways. Dev sample: Walmart in Past Searches.
  Save to Vault saves what is typed, under the same person. The date boxes open right under the Born row.
- The chart here is a live one (owner 2026-12-29: "go full screen with it and click the positions to like read about what the positions
  mean"): the same taps as the Quick Chart (`chartTap` in app.js: tap = outline, tap again = its page, hold = pick numbers, a name = its
  own charts), and the arrows in its corner open it full screen with zoom (`fullChart`; ×, swipe down or Back closes it).
- One-word names (owner 2026-12-22, any kind): "Ozempic 0" and "Ozempic 14" (the day's octave), two buttons above the chart.
- Products (owner 2026-12-22, Ozempic had come back as its maker): `kind: product`, the product FIRST, its maker after it as a
  business with `related: "Its maker"`. Main date = first sold / released (the course's product numeroscopes use the release
  date, knowledge/raw/biz-product-numeroscopes-int.md "Release Date"); approved / announced days are choices.
- Same words again = the kept answer, free, with Search Again (`savedLookup`; only answers with `v` >= ANSWER_V that found
  somebody; bump ANSWER_V when the search itself gets better). `fresh: true` always pays.
- Only real names are choices (owner 2026-12-23, "Henry Ford I": "You shouldn't show the name if it's not actually an alternative name
  or a different spelling"): Wikipedia's box lists it under other names only to tell him from Henry Ford II. `realChoices` drops
  such a label and any death date, for new and kept searches; the prompt says the same.
- The picture stays with the chart (owner 2026-12-23, "when I saved it into the vault, there is no more picture ... on some
  charts there is no picture"): Save to Vault sends the card's picture (`&photo=<id>`), kept for the person's name in
  `person_photos` (migration 17, `server/chart-photo.js`). The chart sheet asks `GET /api/images/:id/photo`: the seed's
  picture, else the kept one, else ONE free search the first time the chart is opened (same Wikidata + Commons rule; "none"
  remembered 30 days, a failed search not at all). Never searched: no full date, a name to check, a chart tagged friend /
  family / me (a private person's name is sent nowhere). Snapshot: CHART PHOTOS. Still none: the web pictures below.
- Web pictures (owner 2026-12-23, "Add web pictures"; the owner took the risk "sometimes the wrong face"): `server/web-photos.js`,
  free, only for a result Wikidata + Commons gave no picture. It takes the share picture (`og:image`) of a page the search itself
  returned: no new search, up to 4 pages per result, profile and encyclopedia sites first (`HOSTS`).
  Keep these guards: the page's title must carry the result's name (whole, or first and last word); for a person a logo /
  placeholder / svg is skipped; nothing under 120 px; re-made as a JPEG, 480 px wide at most. The addresses come from the internet:
  https only, never a private or local address (checked again on every redirect), size and time caps (9 s for the whole step).
  A page over 1.5 MB is read up to there, not refused (YouTube channels).
  The credit always says "Picture from the web: <site> · may not be them", linked to the page; never drop that line.
  Looked for once per search (`web_photos_checked`); an older kept search gets its turn the next time it is opened.
  A vault chart (`chart-photo.js`): when its own Wikidata search finds none, the kept Look Up of the same name AND date lends its
  picture, or its pages are asked. No such Look Up = no web picture; the friend / family / me rule above still holds. "None" from
  before this (`source` 'search') is asked again; 'search2' waits the 30 days.
  Real sites tried 2026-12-23: YouTube, Wikipedia and Instagram gave pictures; TikTok, IMDb and Britannica did not. Snapshot: WEB PHOTOS.
- Birthday posts on social media (owner 2026-12-24, "go to their Instagram or their Facebook or any social media ... type in
  birthday or B day ... until you find someone wishing them a happy birthday"; `server/social.js`): a web search cannot see inside
  these sites (Pepino: 7 searches, handles found, no date), so a paid reader (Apify, `callReader` in ai.js) does it. The owner
  NEVER types or hunts a handle ("It's up to you to find that"): the app searches Instagram's users for the name and one small AI
  call picks theirs or none (a shared name alone is not enough). Then, at once: 30 own posts with comments + 20 posts that tag
  them + an X search (name beside birthday / bday). Facebook's public post search runs ONLY when that gave no full date (dearest
  a post). Only lines with a birthday word go to ONE small Haiku call, which says which are THEIR birthday (a searched line may
  be a namesake); the date joins `dates` with its post as `from`, never over a fuller date. A new search with no full date starts
  it by itself; else the card's "Search Social Media for Birthday Posts" (shown only while no full date). It runs in the
  background (`POST /api/lookups/:id/social` starts, `GET` says how it went: 1 to 3 min is longer than a phone holds a
  connection). Kept on the person (`social`, `ig`). Own key (`apify_key`) and own monthly cap (`reader_cap`, $2) in Settings ->
  AI Reading, under the app's cap too. 5 to 30 cents a person. Prices and field names were read off Apify's actor pages
  2026-12-24; no live run had been seen when this was written: check the first ones in the live report (LOOK UP SOMEONE lines).
  First live run (Pepino, 2026-12-24) found nothing, for two bugs: the AI's answer was cut off at 1,500 tokens and the app passed
  that off as "none clearly theirs" (now 8,000, and a cut-off answer says so); and Instagram's own search for "Pepino" showed only
  shops. The account is now looked for three ways at once (`findHandle`): a web search for the name + who they are + "instagram",
  every one-word name the Look Up found opened as an account, Instagram's user search; one AI call picks from all of them. A
  one-word everyday name is searched on X only through the account names ("pepino" is a cucumber).
  Second live run (Pepino, 2026-12-24) taught five rules: (1) the birthday is the LOCAL day of the FIRST wishes: a friend's post
  on Dec 17, 8 AM in Las Vegas beat nine comments stamped Dec 18; lines go to the AI oldest first with UTC and US Pacific times.
  (2) An account under a name the Look Up already found is picked unless something says it is somebody else; the AI also sees the
  newest posts. (3) Friends' accounts are searched on X beside the name; a one-word name is never searched there alone.
  (5) A post carries only its newest dozen comments: the two posts most about a birthday are opened in full (`birthdayPosts`,
  Pepino: the first wish and "Pepinos 41st!" = the year were in the hidden ones; Dec 17, 1985).
  (4) A reader run that times out still bills its rows: `callReader` picks them up by run ID. A second search that corrects the
  first takes the first date away. People of long ago (born before 1925, "4th-century") never start the search by themselves.
  The reader key is a PREPAID one bought at agi.apify.com with Stripe Link (owner: never the subscription): it dies 14 days after
  buying, the rest is lost; the owner approves each purchase in Link. The free Apify account ($5 a month) is separate.
  How We Got This Date (owner's design A, 2026-12-24, `.brain/mockups/birthday-proof.html`; "full transparency of what was done and
  how it was confirmed"): the card shows how sure the DAY and the YEAR are, each with a label; See the Proof lists every wish
  (who, when, their words, the post, the year's math), what was searched and the cost. The AI only names the lines
  (`proof_lines`, `ages`); the app counts and labels (`proofOf`, `sureOf`): Confirmed = two different years agree, Strong = three
  people (the day: on two posts), Likely = two people or many on one post, Check It = one, or ages that disagree. An age counts
  only when the words hold that number.
  "Check 2025 Too" (`birthdayYearBack`; owner: "an extra thing I can do, not automatic"): only by a tap, one year further back each
  time: his newest 200 posts (dates only), every comment on two posts of that day, X in those days, everything weighed again.
  Up to 60 cents; an account that posts too much to reach that day skips Instagram. Nothing found = the proof stays as it was.
  Not proven on a real person yet (2026-12-25): the first real tap is the test.
  Not built, owner asked what else exists: see `.brain/HISTORY.md` 2026-12-24 for the list and why people-finder sites are left out.
