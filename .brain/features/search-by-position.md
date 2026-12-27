# Search by position (built 2026-10-15)

(Moved verbatim from CLAUDE.md on 2026-12-05 to save tokens. Same force as CLAUDE.md: these are the owner's rules.)

- A chart's typed name and date live in `chart_inputs`; every number of every
  position the engine computes from them lives in `chart_values`
  (`server/positions.js`, the one list of positions and of what each tag code
  means). `server/chart-inputs.json` is the seed, by filename: loaded at startup
  for charts that have none, never over an owner fix. Add new reads there.
- The owner's position tags are the quality gate: `tagCheck` (snapshot and
  Status) says how many agree. A disagreeing tag = a misread name or date;
  look at the picture, fix on the chart page ("Wrong? Fix") or in the seed.
- Changing the engine: tap "Recompute every chart" on Status (or POST
  /api/positions/recompute). Values are never edited by hand.
- Two numbers ("4 meets 9", `num=4+9`) search a combination: the two parts of a center or a diamond
  (`PARTS` in positions.js, `comboSql`), either way round; a one-digit part is the digit sum. The name line
  diamond exists only for a first + last name (no middle name); the engine stores nothing for it otherwise.
- What made a number (owner 2026-11-16, "35/8 where the 3 comes from 12/3", "a pure 3"): with two numbers the picker shows
  "Plain 3 Only" (`!3`, a 3 that is no 12/3) and "Making 35/8 / 53/8" (`12+5@35`: the diamond itself is 35, so 53 never
  counts). Only diamonds make a number (`MADE_BESIDE`, digit sums side by side); a center's circle never does.
  `parseNumber` also reads "35 from 12" and "36/9 from 12/3 and 15/6" (a one-digit part there is plain).
- Several positions at once (owner 2026-10-17, "day 8 AND first name 15"): a search is a list of conditions,
  pairwise in the address (`?pos=essence.day&num=8&pos=name.first&num=15`, `conditionsSql`); the grid shows one
  chip per condition (tap = change it, × = drop it) and "+ Another number", which reopens the picker with the
  conditions kept and every count narrowed to them (`/api/positions/counts?num=&fixed=pos:num,…`).
- Higher Self Diamond (owner 2026-11-07, the owner's own name): the day's digit sum = the dharma diamond's digit sum
  (dharma 78 = 15/6, day 6/15/24), so the higher self chart reads like one number's diamond. Search by Position's
  "Higher Self Diamond" row → `#/?pattern=hsd`; whole-chart shapes live in `PATTERNS` (server/queries.js).
- Search by Position SCREEN (owner 2026-11-25, "almost unusable" before): `public/positionmap.js`, one screen (`#/position`,
  `#/combo` is the same route). A BLANK numeroscope (the app's own drawing, numbers off): tap a small chart to zoom, tap a
  spot, a sheet asks the number (Exactly 12/3 or Any 3; Any 4 or A Plain 4 Only). A picked number sits on its spot at the
  chart's own size and ink on a gold mark. A spot already searched opens to change it (Change It / Remove), never twice.
  A CENTER with sub vibrations is ONE sheet whichever number is tapped: Main Vibration + Sub Vibration, one or both;
  both = Exactly Like This (two conditions) or Either Way Round (the combination). Any one of several subs counts.
  "Pick From a List": six chart buttons, spots grouped two to a row, Diamonds last with what makes them, Higher Self
  Diamond under Essence. Settings -> Search by Position Chart: Names on the Spots (default) or Clean Chart.
- Any Name (owner 2026-12-01): `anyName` (first, a middle or last name) is hidden from a chart's own lists but searchable
  (`pick`): a name spot's sheet has "First Name Only / Any of the Names"; the list has "Any Name" under The Name Line.
- Position RESULTS (owner 2026-11-25: the search was said three times): "‹ N Charts", one row per spot (tap = change on
  the search screen, × = drop), "+ Add Another Spot"; no search box, no size buttons, two across on a phone. Numbers read
  "Any 4", "Plain 4", never "digit sum". Back: results -> search screen (spots kept) -> where it was opened from
  (`showPositionResults` pushes, `editPositionSearch` steps back, `fromPos` in history.state).
- Thumbnail rings (owner 2026-12-02, "catch my eye as I scroll"): every position search's results ring the matched numbers
  on each drawn thumbnail (`matchedSpots` in positions.js -> `spots` on /api/images -> `ringSpots` in app.js). A diamond is
  not drawn, so the two numbers that MAKE it get a DASHED ring; a combination rings both its parts solid.
- A number searched ANYWHERE (`*.*` or `chart.*`, one condition, no combo) lists the charts holding it the most first,
  the count (`hits`) on each thumbnail, counted like the Reading's repeats (`NOT_A_REPEAT` in positions.js, one list
  with facts.js); `hitsOf` in queries.js orders the list and the viewer's prev/next alike.
- The position search in the phone's Back history (owner 2026-10-21, 2026-11-25): search screen, then results one step
  further; every other move inside uses `swap`; `inFlow`/`flowFromApp`/`leaveFlow` in route().
- Similar Charts (owner 2026-10-19): viewer ⋮ → "Similar Charts" (`#/similar/<id>?by=`), `server/similar.js`
  scores every other chart by positions holding the same number (same position, repeat and sum; hidden helper
  positions excluded), per chart; chips rank by every chart or one; a row opens Compare. No AI, no guesswork.
  Each row's line NAMES what is alike in the course's words (`gistOf`, `positionName`, `lingo.md`): the biggest
  matching structure only ("Outer Psyche Life Expression Diamond", never "half the outer psyche"), Title Case.
  Owner's rule 2026-10-19: anything on a screen about a position uses the position's course name.
- Whole Name Pyramid (owner 2026-10-17): every name run together with no spaces as one word, pyramid only
  (`openWord(..., { wholeName: true })`); "Pyramid" beside the name in the viewer's sheet, in the viewer's ⋮ menu
  and in the Quick Chart's ⋮ menu.
- Clear (owner 2026-12-14, picked over a swipe on the boxes): a × beside the ⋮, shown only when something is typed;
  one tap empties day, month, year and name (and the person link); the × becomes "Undo" in the same spot until
  anything is typed. Never a pop-up bar (owner: it covered the boxes).
- The Quick Chart keeps what was typed on the device (`quickDraft`) and brings it back on the next visit;
  "My Chart" overwrites it.
- From anywhere on the phone (owner 2026-12-27): highlight a word, Share, Chart Vault (manifest `share_target`, `/?shared=`),
  or copy it, press and hold the app icon, "Chart What I Copied" (`/?paste=1`). The word fills the name, the date is empty.
  `NumberTools.sharedWord` takes off a browser's quote marks and page address, never changes spelling. The word is not sent
  to the server (sw.js answers from the cache). A word handed over wins over "coming back after a while goes home".
- Open in Quick Chart (owner 2026-11-25): chart sheet "Quick Chart" button and viewer ⋮ hand the chart's name and date
  over through `quickDraft` (as Look Up and Research do); the vault's chart is never changed.
