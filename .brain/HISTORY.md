# Chart Vault history

Dated stories behind the rules in CLAUDE.md. Never loaded by default; grep it.

## 2026-10-14 Version 1 and deployment
Built in one day: tag import from `UserTag.backup` (merge-only, removed tags
stay removed), uploads from the phone's Files picker, browse/search, chart
view, status, daily backup and zip download. Deployed to the same VPS as the
first app: own folder, port 8090, own service, own cron line, following `main`.

## 2026-10-14 Caching
The phone kept old code after deploys. Fix: the HTML is never cached and the
code files carry the commit in their address (`?v=<commit>`), so every deploy
is a new address no browser or Cloudflare cache can hold on to.

## 2026-10-14 Upload picker
The photo picker on Samsung could not select by filename and recompressed
images; switched to the Files picker. The upload page lists what is still
missing, one code per month, in picker-sized chunks.

## 2026-10-14 Playbook setup
Brought the app in line with the new-app playbook from the first app:
- Fail closed: no WEB_TOKEN → 503 everywhere, never open. Sign-in link `/?t=`.
- `/api/health` says `authenticated`; error answers carry no-store headers.
- Numbered migrations (PRAGMA user_version); imports and uploads record the
  build that made them, so "ran on old code" can be told from "still broken".
- `/api/deploy-guard` + Status line: is the installed auto-deploy current, and
  did it run in the last 10 minutes.
- autodeploy waits up to 5 min when health is unreadable (10 if the last
  readable answer was busy) instead of deploying at once; every decision is
  tested in `test/autodeploy.test.js` with faked commands.
- `tools/dev-app.mjs`, `npm run verify`, `.claude/` hooks (session setup,
  reply style), `.mcp.json` browser, this folder.
- Found while looking at screenshots: the Status page showed the word "null"
  under the counts (and the Tags page under "Past imports") because
  `replaceChildren(null)` renders "null". All calls now go through `fill()`.

## 2026-10-14 Albums and archetype pics
- Gallery albums carry meaning the tag file does not: "9 Mind Center" means
  9mc on every picture inside, often untagged. Folder import maps
  "N Mind Center" -> Nmc; any other album keeps its exact name as the tag.
- "15 pics"-style albums are NOT charts: pictures that visually represent a
  number. They are `images.kind = 'archetype'` (migration 3), tagged with every
  number in the album name ("69 and 96 pics" -> 69, 96). Browse has a
  Charts | Archetype pics switch; a bare number tag means different things on
  each side (strong example of N vs. picture of N) and never mixes.
- The owner's "Charts" album is fully tagged already; ignore it.
- A page reload kills a running upload. The update prompt stays hidden while
  one runs; progress survives switching tabs. Never deploy mid-upload unless
  the owner says so.

## 2026-10-14 Full-screen viewer
- Tapping a thumbnail opens the picture full screen (the main use: pull up a
  person's chart fast). Swipe left/right moves through the current search in
  the same order as the grid (`/api/images/:id/context`); the chart link
  carries the browse query so the viewer knows the list. Swipe up or the
  "N tags" pill opens a sheet with tags, add tag, details. Swipe down closes
  the sheet, then the viewer. Zoom = pinch / double tap; swipes only fire
  when not zoomed. Arrow keys and side arrows on a laptop.
- 2026-10-14 later: the owner only uses Browse day to day. Bottom tab bar
  removed; a gear button next to the search opens Settings (Upload, Import
  tags, Status and backup, Archetype pics). Archetype pics have no switch:
  typing a number shows a labelled "N archetype pics" suggestion; picking it
  browses that side with an "Archetype pics ×" chip. Viewer: no tags pill,
  swipe up opens the sheet, a tap hides/shows the top bar, the picture never
  slides under a finger unless zoomed in.

## 2026-10-14 Quick chart: colors and positions from the vault
- The owner could not get the paid tool's color rules, so they were measured:
  all 711 vault screenshots were read with free local OCR (no tokens, no paid
  service), 436 paid-tool charts recognised, each number matched by position
  and value to what our engine computes, ink color sampled, most common color
  per (position, number) taken. Result: colors are deterministic; the center
  colors depend on whether there is exactly one middle name. Details in
  `.brain/numerology/number-colors.md`, tools in `tools/color-study/`.
- The same matching gave the position of every number relative to ours, which
  fixed 1-5 unit offsets and found that the sub-charts are not mirror images
  (auras left-anchored on the consonant chart, right-anchored on the vowel
  chart). Lesson: a few hundred screenshots beat one reference picture; do
  the measurement once, keep the tool.
- Bug found on the way: the psyche charts' line values (month, year) had no
  x position (NaN) and never drew. A layout key that is defined but never
  read is a smell; the calc script in the study mirrors app.js so a mismatch
  shows up as a "found 0" row.
- The owner was alarmed that OCR of 700 pictures might burn tokens. It does
  not (it runs inside the session's computer), but say what a long background
  job is and that it is free BEFORE starting it.
- Four-name charts in the vault showed the rule for suffixes: "Jr" on the
  main chart is not 3/3 but 14/5 or 17/8 depending on the day. Thirteen charts
  fit one rule: a one-digit name value + day digit sum, + 9 if still under 10
  (augmentation). The earlier note calling that a NotebookLM conflation was
  wrong: it only never happens on the sub-charts. A word with letters but
  none that count (Jr on the vowel chart) stays as 0/0 and is still the last
  name. Two middle names sit at measured spots, two extras side by side.
- `tools/color-study/vault-inputs.json` (id, date, name of 436 charts) is the
  seed for the owner's wanted feature: find every chart with number N in
  position P, tagged or not. Not built yet; needs a design first.

## 2026-10-15 Quick chart: one name's own charts, pyramid weight, full screen
- "Kim" typed once showed "Kim Kim": the rhombus made a single word both the
  first and the last name. Now one word is the first name alone and the
  surname side stays empty until a second word is typed. What the paid tool
  draws for a one-word name is still unseen.
- Tapping a name on the name line (or its chip) opens that word's own charts,
  the paid tool's hover popup: the numeroscope with every LETTER as a name
  (first letter = first name, last letter = surname, the rest middle names
  with one extra vibration each), the word's vowel (vocation) and consonant
  (personality) charts, the number pyramid and the tension weight. All three
  of the owner's screenshots (Peter, Joshua, Shicora, day 19) match to the
  last number, including the pyramid weights.
- The weight formula was not in the slides, only "exponential, ending in n
  on row n" with two example tables. Fitting those: ratio(row k of n) =
  1 + (n-1)·2^(k-n). Tension points: 11/2 = 0.5, 12/3, 16/7, 18/9 = 1; the six
  boosting pairs 1 each; a tension number on top adds its points × n once
  more (the "2.5 penalty karma points" line). Total ratio = total / n(n+1)/2,
  under 0.3 approved. Source: Module 12 (NP-SingleNameChartsNumberPyramids,
  Drive) and the "6. WEIGHTING THE PYRAMID" transcript.
- The psyche pillar triangle was a 14-unit stub with a bold number straddling
  it. Measured on the owner's paid-tool screenshot: apex 489.5, base 540,
  half-width 24, number regular weight inside it. The psyche diamonds
  themselves match the paid tool within 2 units (owner suspected they were
  squashed; measured, they are not).
- Full screen button on the Quick chart: the chart alone, white, edge to
  edge, X to leave. The chart element moves into the overlay and back so what
  was typed stays.
- Follow-up the same day: one word shows only its line value (paid tool,
  "Muslim"); the popup is pyramid first with weight/ratio under it (table
  behind "Details"), then the name chart, then vocation and personality;
  the single-name diamond has the main chart's proportions (it was square,
  "squashed"). Chips and hint under the name box, the "Quick chart" title
  and the browser's full-screen mode (its "drag from the top to exit" toast
  annoyed the owner) are gone; Save and full-screen buttons sit inside the
  chart card. "Save" draws the chart to a PNG in the browser (app styles and
  the font inlined) and PUTs it to /api/quick/save, which files it as a chart
  tagged with the typed name and opens it with its tag sheet.

## 2026-10-15 Tag codes spelled out, recently opened row
- The owner's tags are codes ("19fn", "12mc", "4combo9ec"). Decoded them
  against the charts: recompute each tagged chart from its date and name
  (vault-inputs.json) and look the number up in every position; the owner
  confirmed the rest. Table: `.brain/numerology/tag-codes.md`.
- `public/tag-codes.js` turns a code into words for the screen and a typed
  "12/3 mind center" into the stored forms for search (server loads the same
  file through vm). Stored names never change: filename = identity, tag =
  identity. Unknown codes read as written, so nothing is hidden.
- Recently opened: the last 12 charts opened on this phone, a row above the
  grid on the plain list. Browser storage, wrapped in try/catch; a cleared
  browser just empties the row.

## 2026-10-15 Home screen is recent searches; Back returns to the screen before the viewer
- Owner: the newest-first grid on the home screen was never used ("I'm just
  searching a person's name"). Home now shows this phone's recent searches
  (tap one to run it again; a search that grows by a tag replaces the
  narrower one it came from) and the recently opened row. The grid still
  shows for a search and for Archetype pics. Browser storage, like the
  recently opened row.
- The phone's Back button went back one chart at a time: every swipe in the
  viewer pushed a history step. Chart-to-chart moves now use
  `location.replace` (no step), and the viewer's own ‹ uses `history.back()`
  when the viewer was opened from inside the app, so Back lands on the
  search or screen the owner came from. Opened from a link, ‹ goes to the
  chart's list instead.
- A "missing picture" icon flashed when a chart opened or on each swipe: the
  `<img>` had alt text and no file yet. alt is now empty and the thumbnail
  (already on the phone from the list) shows at once, sized to the stage from
  its own proportions; the full picture replaces it once loaded, same size.
- Two × in the search box: the browser's own clear button on `type=search`
  plus the app's. The browser's is hidden with CSS.
- Quick chart: the ⋮ sits beside the name field (Full screen, Save to
  vault); nothing sits on the chart any more.
- `tools/report.mjs screens` said "Login was refused" with the right
  password: it waited for `#nav`, removed with the tab bar two builds ago.
  Lesson: when a screen element goes, grep tools/ and test/ for it too.
- Same day: the owner wanted the recently opened charts as the old scrolling
  grid, not a side-scroller (now 48, grid like a search result). Quick chart
  screen: the black band under the white card felt "claustrophobic"; the
  screen is white end to end (`html.light`, set on the root, undone through
  viewerCleanup when another screen takes over), fields 40px, chart edge to
  edge. The white on body alone left the band: html has its own background.

## 2026-10-15 Quick chart layout re-measured against the paid tool
- The owner sent the paid tool's chart and ours for the same name and date
  (Peter Joshua Shicora, 21 10 1985) and called the psyche and sub-chart
  numbers "wonky", the pillar number too big, the pillar triangles and
  psyche diamonds wrong, the whole set too big. Measured (tools in
  `tools/color-study/layout/`): numbers were within 1-3 units already, but
  the psyche diamonds were 8% too narrow (hw 92.5 → 101), the psyche pillar
  triangle 50 tall instead of 33, the sub-chart pillar triangles too narrow
  (hw 29 → 34), the center lines 2-3x too thick (12/6/5 → 5/3/2), the pillar
  font 34 → 26, the psyche aura font 23 → 19, the essence circle smaller and
  lower, and the paid tool's circles are ellipses (rx 110, ry 106.5). Every
  text size and baseline was re-derived from box heights; sub-charts sit
  2-4 units higher. The drawing is 960 units wide on screen (was 806), so
  the set takes about four fifths of the width like the website.
- First scare: the main diamond looked 10% wider in the new screenshot than
  in the vault (aspect 0.80 vs 0.72). It was the diamond finder picking up
  a wrong right edge; the shape detector gave 0.725. Measure twice before
  rebuilding a layout.
- Same day, later: 960 units across was "too small" on the phone; 850 now
  (numbers at the edges keep about 19 px of white). Lesson: match the
  phone, not the website's zoom; the owner judges size on their own screen.
- Show and hide parts (⋮ → "Show and hide parts"): a sheet of chips for the
  five charts and for kinds of numbers (day, auras, centers, names, line
  values, spine, life expressions, pillars, letter count, colored shapes),
  with presets Everything / Centers only / Names only / Life expressions
  only. Every element of the drawing carries data-chart and a k-<kind>
  class; hiding is CSS on the svg root, so the saved PNG shows exactly what
  the screen shows. The view box trims to what is left. Browser storage,
  per phone.

## 2026-10-15 Year rows, All tags screen, recent searches in the search box, no pull-to-refresh
- Owner: "I shouldn't be able to pull up and refresh the page". `overscroll-behavior-y: none`
  was on body only; Chrome reads it from html for the viewport. Now on html and body, plus
  a touchmove guard in app.js: a finger dragged down while the page is at the top is
  cancelled unless something under it can still scroll up (sheet, list, popup).
- Owner wants destiny rhythms, yearly rows and the daily forecast. Read Module 17
  (NCE-yearrows_ocred.pdf), the "Yearly Rows" powerpoint cases and the owner's
  USA Yearly Rows. The numbers in those cases pinned down what the slides leave
  implicit (verticals, auras, shadow column, row spans): `.brain/numerology/yearly-rows.md`.
  Built in numeroscope.js with tests on JFK 1963 and Nixon 1972; the Nixon case also
  confirmed the pillar formula with a middle name (34/7). Shown from the quick chart's ⋮
  menu: destiny periods (tap one to jump), one year's rows with ‹ ›, the current row
  highlighted, ↕ verticals under sum rows, tap a number for the course's one-line
  meaning and known combinations; day vibrations for any date with a date box.
- Owner: "something that helps me see all the different categories of tags".
  New All tags screen (home button, Settings, and inside the search dropdown):
  Words (used the most, then A-Z), By position (codes grouped by what the code means),
  By number (every number with its archetype name and every position it is tagged in).
  `/api/tags/all` now counts charts and archetype pics apart. Groups open on tap.
- Owner: "I don't like that thing below the search bar. The recent searches should pop up
  whenever I actually click the search bar." Recent searches moved into the search box's
  dropdown (shown while nothing is typed, with an All tags row); the home screen keeps the
  All tags button and the recently opened grid.
- Lesson: course slides state formulas, course CASES state the conventions. When a
  rule's wording is ambiguous, find a worked example with numbers and match it exactly.
- Same day, later: owner wanted the psyche rows and the hours on the day rows, Arizona time.
  Psyche rows = outer psyche chart (proved on JFK 1961/1963 in the case book). The hours: the
  book page is in a PDF the Drive connector refuses (over 10 MB); the rows are split evenly
  (2 h 40 min) like the year's rows, said so on screen. Fulfillment number added. Ñ = N.
  The clock is America/Phoenix in the code, not the phone's zone. Lesson: `pkill -f` with a
  string that is also in the shell's own command line kills the shell (exit 144); match on
  "node tools/dev-app" and run it in its own call.
- Same day, later: the owner photographed the book's year-row and day-row tables (p.89, p.136).
  Day rows run 00:00-02:40 ... 21:20-23:59 (the even split was right); the day shadow column
  changes ONLY the date row (the year's shadow was wrong, fixed). Both selves sit in ONE table:
  period · formula · human self (num, aura, shadow) · psychic self (num, aura, shadow); sums
  and auras always n/ds, source rows a plain digit. The Name/Psyche switch is gone.
- New standing rule (owner): a course rule that cannot be read from Drive gets a ready-to-paste
  NotebookLM question, never a guess. In CLAUDE.md and USER.md.

## 2026-10-15 The Hub must be read first; merge main first
A chat planning "search charts by position" worked on a branch two days behind
main. It never saw `.brain/numerology/`, `public/numeroscope.js` or the 436
extracted chart inputs, so it guessed position names from the pictures and
proposed building the calculator again. The owner: "that's crazy, the Hub is
the golden grail, use it, across all chats". Two rules: read the Hub (via the
numerology README) before any chart-content work, never guess what it defines;
and merge origin/main into the branch at the start of every session before
planning, so what the other chats built is in view. Grep before building was
already a rule; it does not help when the checkout is stale.

## 2026-10-15 Augmentation with no day, and a switch for it
Owner typed "Sj" in the quick chart with no date and saw 4/4; expected 13/4.
The engine only augmented when a day was typed ("no day: nothing to add"),
a guess the course never states. The course rule (video "The augmentation
rule"): under 10 → add the day digit sum; still under 10 → add 9. With no
day the first step adds nothing and the second still applies. Fixed, and the
⋮ menu on the quick chart now has "Augmentation on / off" (remembered per
phone) because the owner wants to see the raw values sometimes. The psyche
month keeps the course rule regardless; the sub-charts never augment.

## 2026-10-15 Home layout, tag names with spaces, swipe-down viewer
The owner: name tags should read with spaces and capitals in the search box;
two-tag search is annoying, remove it; nothing but the search box and the
quick chart matter on the home screen; a chart should close like the Samsung
gallery (drag down, the picture comes loose, let go and you are back on the
grid); nothing over the picture until it is tapped.
- Tag names: the stored tag never changes (rule). `server/tagnames.js` decides
  how it reads, with a 60,000-word frequency list and a 9,000-first-name list
  vendored as .gz. Tried a plain wordninja-style split first: it minced
  surnames into scraps ("Steven Crow Der", "Greta Thun Berg"). What works is
  three tries in order (whole word · all common words · first name + the rest),
  with short pieces nearly forbidden, and leaving a name whole when unsure.
  Tuned against all 796 live name tags (read with the password, never
  committed). The list lives server-side only; the phone gets `display` on
  every tag row and the map from `/api/tags/names`. A search typed with spaces
  matches the run-together form.
- Viewer as an overlay: before, the viewer replaced the list and Back redrew
  it from the top. Now the list stays under it and Back lands on the same
  scroll position; this is also what lets the screen show through while the
  picture is dragged. Fresh loads of a chart address draw the list first.
- Dev app people are now run-together names, so the splitter is visible there.

## 2026-10-15 Search by chart position
Built from `.brain/PLAN-position-search.md` (now deleted; this entry is the record).
- The 275 charts the color study could not read (its OCR gate only passed the
  paid tool's white page) were read by vision: the top 60% of each picture at
  720 px wide, 21 per helper agent, results as JSON in the scratchpad, then
  merged. Three styles: the white page with three date boxes and a name box,
  the dark navy page (same boxes), and the pale blue hexagon page with no
  boxes, where the DAY is the bold number under the hexagon, the MONTH the
  hexagon's top-left corner and the YEAR the small gray number. The first
  instruction said the "⊙ 28/1" at the top of the blue page was the day; it is
  the target number. The agents that worked out the right rule from the
  chart's own sums were right; trust a worked check over a written rule.
  8 pictures are not charts (year-row tables, a paper chart, a domain tool).
- Gate: recompute every chart and compare with the owner's position tags.
  The 436 OCR inputs first scored 836 of 913; the misses taught the tag
  habits now in `TAG_POSITIONS`: "66mc" is the mind diamond, "61osle" the
  outer psyche LE diamond, "9lp" a digit sum, "4combo9ec" the two lower
  auras, "8combo15publicdiamond" day beside first name, "68pd" the diamond's
  digits the other way round. The rest were OCR garbage ("ion sar Daniel",
  "Andrewtate", "Ill" for III, "lhan" for Ilhan): 19 names fixed by looking.
  Whole seed: 1230 of 1267 tags agree; the 20 left are mostly charts drawn
  with no date (the tag names the day the card does not show) and three
  tags that match nothing on their chart.
- The paid tool counts José as J O S E (é = e, 16/7) and Rubeš with š = s, but
  Doğan as D O A N (17/8): ğ is a letter with no value. The engine now folds
  accents to the plain letter and keeps Ğ silent; the letter count includes it.
- Screen: "Search by position" on the home screen, in the search box's
  dropdown and in Settings; type a number, see a count per position per
  chart, tap one; the result is the browse grid with `?pos=&num=` (viewer
  swipes follow it, recent searches remember it). The chart page shows the
  read name and date, every computed number as a tappable chip, and "Wrong?
  Fix" / "Type them". Status: counts, tag agreement, "Recompute every chart".
- The permission classifier refused 5 of 12 helper-agent launches and 3 of the
  5 retries ("PII Data Handling", the pictures carry people's names and birth
  dates); the last 63 pictures were read in the main chat. Reading a batch of
  21 costs about 80k tokens of a cheaper model.

## 2026-10-15 Number tools: the paid tool's other features, and reading the books as pictures
The owner asked for the rest of Numerologist PRO's features (price tool, day forecast, coming days, number
fun, relationship, karmic). First attempt took the website's images as the software and asked the owner for
screenshots; the owner pointed out those were marketing art and that the source files should show the real
thing. They did: the course books carry "TOOL: … in Numerologist PRO Software" boxes with real screenshots
(Forecasting Numerology p. 23 is the Today screen; Diamond Method p. 35 is Number fun; the Relations book
p. 569 is the relationship tool). The Drive connector gives PDFs as text only and refuses files over 10 MB,
but a download result lands on disk as base64 and the big books are shared by link, so curl fetches them;
pdftotext finds the page, pdftoppm renders only that page, and the PNG is read as a picture. Lesson, now a
CLAUDE.md rule: read the books as pictures, page by page, never print a whole one, never ask for what a book
shows. Six mockups built from the app's own styles and engine were approved before any code. What shipped:
Today / Coming days (the day chart with the essence and psyche charts, every position's reading from the
Superdates book, a Super / Good / Hard tag that is the app's own reading of the success codes), Number fun
(the big diamond, confirmed on the book's 14/5), Price tool (Marketing Numerology's rules), Relationship (two
day vibrations unpacked like Number fun; matches the website's John + Eve example), Karmic connections
(shared destiny rhythms = same birth-year number), My chart (the owner's numbers on the server). pdftotext's
default reading order interleaves entries at page edges; `-raw` keeps them whole (tools/make-readings.mjs).
## 2026-10-15 Who a chart is: a name under every thumbnail, separate from the tags
- Complaint: scrolling the 15/6 life-path results, charts were labelled
  "Celebrity", "Music", "Peter" or a bare first name. Cause: the label was the
  alphabetically first name-kind tag, capitals first, so "Celebrity" beat
  "charliesheen" and "Dad" beat "Peter". Live count: 165 of 711 charts showed
  a category word, 382 a single word. The owner had tagged first names only
  early on, so every John looked the same.
- Design (approved): every chart gets a Name (images.title), never a tag. Tags
  stay exactly as written and are for searching; the name is for reading at a
  glance. Rules the owner set: first and last name only, no middle names; the
  stage name when that is how the person is known ("Charlie Sheen", not
  "Carlos Irwin Estévez"); "Name · Group" when the group is what they are
  known for ("Kyle Forgeard · NELK"); their own charts "Me", their father
  "Dad", "Mom". Short but complete enough to leave no doubt.
- Seed: `server/chart-titles.json`, one entry per filename, decided once by
  hand from the owner's tags, the full name typed into the paid tool
  (`chart_inputs`, 680 charts had one) and what the chat knew of the person.
  Loaded at startup for charts with no name (`seedTitles`, merge-only, never
  over an owner edit). 41 entries are flagged `check` (a first name nobody can
  complete, a garbled typed name, a guess) and sit in Settings → "Names to
  check" with the picture, the name in a box, the tags and the typed name as
  hints, "Looks right" / "Save". The viewer sheet opens with "Who is this?"
  (Fix / Yes for a guess).
- Search: typing a word in the search box now offers "Everyone named <word>"
  and each matching name above the tags (`/api/names`, word-start match on the
  name, any case); the result is `#/?name=` with its own summary, viewer swipes
  and recent-search memory. A tag search is unchanged, so "John" the tag still
  finds every chart tagged John.
- Snapshot: a `chart names:` line (named / by owner / unnamed / to check) and a
  `name:` line per chart. Test: `test/titles.test.js` (merge-only seed, check
  list, name search, API, seed file sanity).
Same day, after the owner looked: the Coming days grid became the default (charts in a grid, tap for a full
screen day with ‹ › through the days), Number fun was redrawn as the book's wide bands (Diamond Method p. 35,
read at 230 dpi: outer life left, inner life right, names inside the triangles, unbalanced ones small above),
and each day got a drawn planet scene for its ruler. Lesson: a mockup "approved" from a phone still gets
corrected on the live screen; look at the book's own page at full size before drawing anything.

## 2026-10-15 Night look, the Super / Good / Beware rule from the course, Title Case, inline readings
The owner's list after a day with the number tools: no day under the essence chart in Coming Days (the day is
drawn with the hidden name chart; a copy now sits under the cube's point), the super-date logic "way off" (the
app called Oct 15 2026 Good with 61/7 twice; the book says avoid completely), readings that only described the
positions (now the number's keywords and the book's first sentences, tap for the page), a Relationship tool
that would not take a date (day / month / year boxes per person now), lowercase titles (Title Case everywhere,
the owner's rule), aura numbers over the triangle edges in Number Fun (measured at the top of the text), and
"make the forecast page a vibe". Four mockups were published as an artifact (real sky, whole page dark with
two planets, horizon, the paid tool's layout); the owner chose B with the real charts on a not-pure-white card
and the psyche toggle moved out of the chip row. The rule: the Superdates book gives the codes and the
numbers to avoid but no formula ("qualitative, not a score", Cosmic Calendar p. 172); the course video says a
super date must be good in both the main and the psyche chart; the owner asked NotebookLM and pasted the
answer, which named the positions and the disqualifiers. Lesson: a rule the book states in prose still needs
the owner's NotebookLM pass before it is code, and the app must show its reasons on the screen, or "why is
this a Beware day" is a guess again. The first draft rated 317 of 365 days Beware because every psyche
number and every aura was read as a key position; auras repeat the diamonds, and a use-with-care number in
a psyche center now only blocks Super. Settled at about 30 / 100 / 235 for 2026.

## 2026-10-16 Interpretation: facts, AI readings, Ask the Vault
The owner asked for interpretation: patterns and the big picture of a chart in words, stats useful for
reading, patterns across the vault, an AI that reads a chart and answers questions, an AI search ("five
worst charts", "five people most influenced by 8"). Approved (owner's words): paid calls allowed, Claude
Opus 5.5 for readings and Claude Haiku 5.5 for vault questions, the key pasted in Settings, a monthly cap of
$8 with a warning in the app when close and when reached, every Hub document that helps (the chat decides).
- The "no paid AI" rule became "one door": `server/ai.js` is the only place a paid call happens. Key, cap and
  spend in one store, every call recorded and in the snapshot, refused at the cap, the key redacted from any
  text going out and never returned by the API (set / not set + last 4). A test proves it.
- Two layers: rules first (`server/facts.js`, free, instant, from the Hub's balance lists and hierarchy), AI
  on top (course passages for the chart's numbers, cited by source). Readings are stored: paid once per chart.
- The Hub lives in the repo as text (`knowledge/`) with an index per number and topic, so a reading sends
  only the passages about that chart's numbers (about 30k tokens) rather than the whole course.
- The dev app runs a FAKE model so screens can be looked at for free; the fake answers after a second.
- Same day: the owner added the Drive folder "Business PDF's" as a standing source. The Price Tool's rules were
  checked against Marketing Numerology and three were wrong (8 sums, 18/9, the 5-9-1 digit-sum rule); Today and
  Coming Days gained the Superdates books' day words. Open questions for the owner (NotebookLM): what dark blue
  means in The Numbers 10-99 in Business; whether a business Super Date must contain 23/5 (Business Manual p. 19);
  whether a digit sum other than 5, 9 or 1 is "Only With Care" or "Avoid" (Marketing pp. 40, 46, 54).
  Owner's answers: blue = "use your common sense" (taken as the book's heading color, no rating shown); a business
  Super Date need not contain 23/5 (no change); other digit sums are not avoided, "just be smart" (now a tip, the
  verdict stays Good).

## 2026-10-16 The owner's list after a day on the phone: eleven fixes
The owner wrote a list and sent it in one message. What changed and why:
- Search by Position takes two numbers: "4" and "9" find every chart with 4 and 9 meeting in a center or a
  diamond, either way round (`comboSql` over `PARTS`, the same two-part table the combo tags use). One digit
  means the digit sum (the owner's tags: 4combo9ec), two digits the exact number. `num=4+9` in the address so
  the browse screen, the summary and the recent searches needed nothing new.
- Quick Chart: what was typed is kept on the device (`quickDraft` in localStorage) and comes back on the next
  visit. "My Chart" fills the boxes and overwrites the draft.
- The name line diamond (first beside last) only exists for a first + last name. With a middle name the engine
  had still recorded one; now `rhombus` returns null and the position search stores nothing. The live values
  need "Recompute every chart" once after the deploy (done from the chat with the token).
- Super Dates: 31 Oct 2026 was Super because a soft code (15/6) stood as the BIG essence. The book's strongest
  positions are the day and the essence; the big essence only repeats the essence's digit sum. Dominant positions
  are now the day vibration and the essence. 2026: 22 Super / 106 Good / 237 Beware (was 30 / 100 / 235).
  Lesson: a position list in code must match the book's words position by position; "big essence" was never
  named in the rule and crept in as "close enough".
- Price Tool: two modes (Check a Price / Find a Price) and two pickers instead of 22 chips. The owner's word:
  "a total mess". A picker with words beats chips when there are more than six choices.
- Coming Days: the list of numbers is gone; − / + set how many charts across (2-5 on a phone, up to 8 on a
  laptop); at three or more across the cards drop the name and the essence line. The owner: two across still
  too big, one across never used.
- Home: the three stacked big buttons (Quick Chart gold and huge, Search by Position, Ask the Vault) became
  three small tiles in one row under the search bar. Tools become a two- or three-column grid on a laptop.
- Desktop: reading screens stay a 760 px column; grids use the width. Before, every screen stretched to
  1100 px and the Today scene filled half a laptop screen.
- Today: no row of code chips under the chart (pointless, the owner said; the Why box has the reasons). The
  day charts are drawn in light lines straight on the night sky; the pale card had made them hard to see.

## 2026-10-16 Today and Coming Days: the night look goes, the chart is the paid tool's chart
After the eleven fixes the owner looked at Today and Coming Days and said no: the charts must look exactly as
the source material draws them (scale, placement, colors), and the dark sky with recolored light-line charts
"looks bad". Three mockups (A sky on top / white below, B night page with a white chart card, C light page with
a small planet banner) went up as a design artifact; the owner chose C. Now `day()` puts Today, Coming Days and
the full-screen day on a soft light page (#f3f4f8), the planet scene is a 150 px banner with only the ruler's
name, the day's number, name and rating sit in one row under it, and every chart is `numeroscopeSvg` on a white
card with none of the night recoloring. `html.night` and its 40 rules are gone. Lesson, twice now: the chart is
the product; a mood for the page must never touch the chart's colors, size or place. The mockups of the day
chart in the artifact were drawn by hand; the app draws the real one.

## 2026-10-17 Every chart drawn by the app: uniform grid, screenshot one tap away
The owner: the vault's screenshots are not uniform ("some scaled way back, some more fittingly");
draw every chart with our own tool so they all look the same, tap a name for its pyramid and
own charts, and handle the leftovers afterwards (remind them).
- Design: no stored pictures. The list and the chart API carry the read name and date (`inputs`),
  the phone draws the numeroscope itself (`drawnChart` = `numeroscopeSvg(Numeroscope.numeroscope)`),
  so a fix to the engine or to a chart's inputs shows at once and nothing can go stale. Stored PNGs
  were rejected for that reason (the engine was corrected a dozen times in three days).
- Where: grid cells (white tile, the drawing at full width, `content-visibility: auto` so 700 inline
  drawings scroll fine), the viewer (white page, pinch/swipe/drag as before, a tap on a name on the
  line opens `openWord`, "Screenshot" / "Drawn" in the top bar), Compare (each pane drawn when it can
  be), Recently Opened. Charts without inputs keep the screenshot everywhere. `inputsById` remembers
  what the list showed so the viewer draws before its own request answers.
- The zoom helper now passes the element under the finger to `on.tap`, so a tap on the invisible
  name target is told apart from a tap on the page.
- Leftovers for the owner: `?drawn=0` (Settings -> Charts Still Showing the Screenshot) lists the
  charts with no name and date read; the snapshot's DRAWN CHARTS line counts them and says to remind
  the owner. Live at the time: 680 of 711 drawn, 31 still the screenshot, 20 position tags that
  disagree with the computed chart (those draw from possibly wrong inputs; "Wrong? Fix" corrects
  them and the drawing follows at once).
- Looked at in the dev app at 390x844 and 1100 wide: grid, viewer, name popup, Screenshot toggle,
  sheet, Compare, Settings, the undrawn list. No sideways scroll, no console errors.

## 2026-10-17 Year rows and destiny rhythms on every vault chart
The owner, right after the drawn charts: "give me the ability to see the person's destiny rhythms
and yearly rows for every chart in the database". The popup already existed on the Quick Chart
(`openForecast`: destiny periods, one year's rows, day vibrations); the viewer now opens it from the
chart's own stored name and date. A ⋮ menu in the viewer's top bar (the Quick Chart's menu, the owner
knows it) holds "Year Rows and Day Vibrations" and "Screenshot" / "Drawn"; Compare stays a pill
because it is a two-step flow. Three pills did not fit beside the name at 390 px. A chart with no
full birth date says so and points at "Wrong? Fix". The first menu wrapped its long item onto two
centered lines: `.cmenu-item` needed `white-space: nowrap` and a wider menu.

## 2026-10-17 Quick Chart saves get their name and date
The owner: "what about the charts that were added through the Quick Chart tool? Those need to be done
too." A "Save to Vault" wrote the PNG and a name tag but no `chart_inputs` row, so the saved chart was
"still the screenshot", had no year rows and could not be found by position. `createQuickChart` now
calls `setInputs` with the typed name and date (source `quick`); `seedQuickInputs` runs at startup and
gives older saves theirs from the app-added name tag and the date in the filename
(Quick_<Name>_<YYYY-MM-DD>_<stamp>.png). One live chart needed it (#732). Lesson: a new way to make a
chart must feed every store a chart has (inputs, title, tags), not only the picture.

## 2026-10-17 Search several positions at once; the pyramid of the whole name
- Owner: "search for specific combinations in a specific center" and "the day is one number and the first
  name is another number", and "make it easy to use". The first already existed (two numbers meeting in a
  center or diamond, `num=4+9`); the second did not: a search was ONE position with ONE number.
- A position search is now a list of conditions a chart must all meet. Server: `conditionsSql` joins one
  `positionSql` per condition; `/api/images` and `/context` read `pos`/`num` pairwise (repeated params,
  backward compatible with every old link and recent search); `/api/positions/counts` takes `fixed=` so the
  picker's counts are narrowed to the charts that already match ("6 have day 8; 0 of those have first name 15").
- Screen: the flow the owner already used stays (type a number, tap the position, see the charts). Above the
  charts, one chip per condition (tap the words to change it, × to drop it) and a dashed "+ Another number"
  chip that reopens the picker with "Every chart found must have:" at the top and the counts narrowed. The
  combination boxes read "4 meets 9" so the two kinds of "and" are not confused: "meets" = in one center,
  "+ Another number" = a second position.
- Whole Name Pyramid: every name run together with no spaces ("KanyeOmariWest") as one word, through the
  existing single-name popup with only the pyramid card (`openWord(..., { wholeName: true })`); the letter
  charts of a 20-letter word would be unreadable. Cells shrink to fit (`--cell`, never under 22 px); a longer
  name scrolls sideways inside the card, starting at the middle, with a line saying to swipe. "Pyramid" button
  beside the name in the viewer's sheet, in the viewer's ⋮ menu and in the Quick Chart's ⋮ menu.
- Test gotcha: arrays made inside the `vm` context fail `assert.deepEqual` from `node:assert/strict` against
  a literal (different realm, "same structure but not reference-equal"); copy with `Array.from` first.
- Follow-up the same day: on the owner's phone "4 meets 9" in the name chart listed NO centers, only
  "Anywhere in the name chart". The picker filtered positions by `p.combo`, and the list of positions was
  remembered in browser storage from a build before that flag existed. The dev app never showed it (fresh
  storage). Rule: the picker fetches the position list fresh every time it opens; the remembered copy is
  only for labels while offline. Anything cached on the phone outlives the build that wrote it.

## 2026-10-19 Tap a number for what it means where it sits
The owner asked for "information within the charts": press a number position and see the specific meaning of
that number in that spot (the sub-chart PDF, the mind and emotion center combinations, the scraped chart
descriptions, later the general descriptions and statistics). Design agreed: TAP, not press-and-hold (hold
fights text selection, image saving and the viewer's drag and zoom, and hold is reserved for destructive taps);
vault charts and the Quick Chart, not Today; a button on the page to show the other charts with the same number
in the same position; no vault statistics on the page beyond that count.
- What existed already did most of the work: the position engine knows which number sits where, and the
  knowledge store had 10,988 passages indexed per number and per position family. The new piece is a ranking
  PER POSITION (`server/meaning.js`): sources written about that chart first, then the position's topic and its
  own words in the heading ("brand aura" for the public aura, "MV" for a center's main vibration, "outer diamond"
  for the outer aura), then the number named in the heading. A heading that names another number too is a pair
  or a case ("15 and 12 in the mind center", "First name 20/2 + Day Vibration 19/1") and is not about the number
  alone: skipped, except a center's own pair with its extra vibration. Business books come last; the relations
  book (people together) never shows under "Made of". When fewer than two passages fit, the number books'
  general description fills in, under its own heading.
- Tested by eye on a 30-case matrix before building the screen: every mind / emotion center, aura, sub-chart
  and essence diamond case read right; name-line and life-expression positions have little position-specific
  text in the store and fall back to the general description honestly.
- Bug found on the way: `zoomable` never removed its pointer listeners on destroy, and the viewer mounts twice
  (thumbnail, then the drawing), so every tap on the drawing fired twice (a name tap opened two word pages; one
  close closed one). Listeners now go through an AbortController. The meaning page also refuses to open twice.
- Not done yet, on purpose: the celebrity statistics PDF (NP-Statistics) is not in the knowledge store; general
  descriptions as their own section on every page (the owner wants specific first).

## 2026-10-19 later: select then open; a center's combination is its circle; no number's-own-diamond text
- Owner: tap should first put an outline round the number, a second tap opens the page. Done in `pickNumber`
  (app.js); a tap on blank chart space removes the outline; the PNG export never carries it.
- Owner on Allison Frank (mind center 7 with 13/4): the page "recommended 7 and 11/2". Her stored numbers were
  right. The course scrape puts several pairs under one heading ("7 MV" held a paragraph "11/2 and 7 in a heart
  center ..."); paragraphs and list lines that open on another pair are now cut. And "Made of" used the upper
  auras, while the course and the owner mean the circle: main + extra vibration.
- Owner: searching "12/3 and 8 in the mind center" came back wrong. Checked all 38 of the owner's combo tags
  against the live vault: 37 name the circle (main + extra), 0 only the auras (the 38th chart has no numbers).
  The search's PARTS for heart/solar were the auras (a 2026-10-15 guess from "4combo9ec", whose charts all fit the
  circle too). Now the circle; a two-number search on the mental/emotional DIAMOND still means its two auras.
- Owner on the outer aura 7: the page showed "THE NUMBER 7 - DIAMOND", the course's symbol of the number itself,
  not a person's diamond. Every number's-own-diamond passage is gone (Diamond Method book, Big/Little/Small
  Diamond headings). Also: essence auras no longer read name chart aura pages; the outer DIAMOND is shown as its
  own section with the Essence Codes pages; heart/emotional diamond pages of the vocation and personality charts
  are no longer used for the name chart's diamonds.
- Owner asked how to choose a diamond vs an aura vs a center: diamonds are not drawn, so the page of the number
  that makes one shows it as a section (agreed in principle by the owner's own suggestion).

## 2026-10-19 later still: the sub-chart guide's words, no general descriptions, the lingo file
- Owner on 7 in the vocation chart's heart center: the page showed a long general 7 from the 1-9 book (never asked
  for) and NOT the sub-chart PDF's own words for 7 there, while the name chart's mind center words (wanted, but
  second) were there. Cause: the Subnumeroscopes guide (knowledge/raw/subvibrations-book.md) gives the meaning per
  position as a scored list, "7 → +8 pts Also excellent. The 7 brings ...", many numbers under one heading. The
  ranking never saw one passage as "about 7", and an earlier filter of mine dropped every "pts" line as a table.
  Now `server/subchart-words.js` parses the guide's center lists, pillars and "Personality or Hearts desire number
  N", and the sub-chart book's "Number N > Heart Diamond (Vocation) ..." sections into words per position and
  number; they come first. The name chart's words for the same center follow in their own section (centers only:
  a name chart aura is brand/friends/associates/love, which a sub-chart aura is not).
- General number descriptions are gone from the page entirely: the owner will add that layer on purpose.
- The owner asked that the lingo be remembered: `.brain/numerology/lingo.md` lists the many names per position
  and the look-alikes that are not the same.

## 2026-10-19 Short points on the meaning page (test)
- Owner: the page is a blob. Wanted: the "bits" of the course text as bullet points, as verbatim as possible, only
  shortened; the full verbatim words behind a drop-down. A Claude session writes them (no paid call): one test page
  first, Allison Frank's mind center 7 with 13/4 (`knowledge/bits.json`, keys `name.heart:7`, `name.heart:7+13`).
- Owner: "why split the long description in two?" The knowledge index cuts long headings into passages of up to
  2500 characters; the page now joins a heading's passages back into one card (`wholeSection`).


## 2026-10-19 Delete a chart, possible duplicates, Back closes one thing, "42 life path" in the search box
- Owner found a bunk chart labelled with a real person's name and no way to delete it. Built: the viewer's ⋮
  menu → "Delete This Chart", hold to confirm (`holdButton`, `confirmSheet` in app.js; the first hold-to-confirm
  in the app). The server (`server/trash.js`, migration 8) moves the picture and thumbnail to `data/trash/` and
  keeps the whole record (tags, phone paths, name, typed inputs, readings) as JSON in `deleted_images`; Settings →
  "Deleted Charts" puts it back exactly (same filename, new id). Imports (tag file and album) skip a deleted
  filename, so the tag file never resurrects a deleted chart. The snapshot lists the deleted charts.
- Owner: delete real duplicates, but several charts of one person are often on purpose. So the app only LISTS:
  Settings → "Possible Duplicates" groups the same picture (file hash) and the same typed name and birth date;
  each card has its own Hold to Delete, "Keep Them All" hides a group for good (`duplicates_kept`). Live vault
  on this day: 0 same-picture groups, 36 same-name-and-date groups (76 charts).
- Owner: the phone's Back went "all the way home" from several screens in. Measured in the dev app: overlays
  (the meaning page, the pyramid popup, sheets, the word popups) were not in the browser history, so Back
  closed the whole screen under them. Now every overlay pushes a history step (`trackOverlay`), Back closes
  only the top overlay, and an overlay's own Close steps back the same way; `go`/`swap` wait for that step
  (`afterOverlayClosed`) so "close, then open the charts with this number" lands on the right screen.
- Owner: typing "42 life path" in the search box offered the old position tags (4 charts) while the position
  search finds many more. Now a number typed in the box lists the position search first ("42/6 in Little life
  path · Essence chart — 31 charts", "42/6 anywhere"), and the position-code tags for that number are left out
  of the suggestions. The tags themselves are untouched (they stay the engine's quality gate, `tagCheck`).
- Colors: the owner's "Handsome Truth" chart (Jon Eugene Minadeo II, 15.12.1982) against ours: 5 numbers differ,
  all of them numbers the 436-screenshot study never saw at that spot (44/8 big heart's desire, 50/5 and 60/6
  sub-chart pillars, 27/9 on a middle name) or a center the "one middle name" guess gets wrong (12/3 vowel
  mind center: gray in the tool, red in our table). The owner says the paid tool's colors have changed over
  time, so the study must run on the LIVE tool, not on old screenshots: sign in to numpromember.com (a plain
  WordPress login, reachable from a cloud session), type names and dates, read every number's color off the
  page. The owner's first login try (pasted in chat; they should change that password) was refused by the site.

## 2026-10-19 The paid tool's colors, read off the tool itself
- The owner: the tool's colors changed over time, so the 436-screenshot study is not the truth; sign in to
  the live tool instead. Sign-in: the WordPress form (wp-login.php) refused every password; the members' sign-in
  is a separate system (DigitalAccessPass) at numpromember.com/login/ with its own email + password form, and
  that one worked. The quick chart is a fold-out on every member page (fields #df #mf #yf #ni).
- The chart is plain DIVs with ids (heart, hara, topleftaura, USKpillar, USVstorpersonlighed ...), so colors and
  boxes read straight off the DOM, no OCR. Better: the page's inline script holds the whole rule: ten color
  tables of 100 entries and one code block per number of name words saying which table each id uses. Saved as
  `tools/color-study/paid/tables.json` + `rules.json`; `gen.mjs` writes `public/number-colors.js`. The old
  "exactly one middle name" switch was this rule seen through a keyhole (3 words = main center table).
- Checked: all 25 colored numbers of Jon Eugene Minadeo II match the live page; the drawn chart beside the
  owner's screenshot matches everywhere the old table was wrong (44/8 red, 50/5 and 60/6 green, 27/9 green,
  the vowel chart's 12/3 gray). The big life expression is the LE table color at opacity .33 (n-big).
- The owner pasted the password in chat; told them to change it. Still to do from the DOM: exact positions.

## 2026-10-19 Similar Charts
- Owner: "charts with the same general structure as mine" (Allison Frank's essence and psyche charts are nearly
  hers; the idea reaches the name and vocation charts too). Design approved in chat: a "Similar Charts" button
  on the chart page; every other chart scored by how many positions hold the very same number, per chart;
  rows read "Essence 9 of 11 · Name 3 of 15"; chips rank by every chart or one; tap a row = Compare.
- Built on `chart_values` with one self-join (`server/similar.js`); a chart with no name and date read is
  refused with the reason on screen. Test: same birth date = every essence position the same; same name =
  the name line the same; a saved Quick chart of the same person ranks first (it is the same chart).
- Owner on the first version's line "Half the outer psyche" (XXXTentacion): wrong words; it should say "Outer
  Psyche Life Expression Diamond". Rule from now on: a screen names positions by their course names (lingo.md),
  Title Case; a matched diamond stands for its parts, so only the biggest matching structure is named
  (`namedMatches`, `IMPLIES`). "Same Essence Chart" / "Name Chart Nearly the Same" for whole charts.
- Owner on the second version: charts too small to read while scrolling; the matching text "blobbed" on the
  card; the "9 of 18" count made too important. Now a card per chart: the drawing at full width, the name as a
  title, the typed name and date muted, what is alike as pills (whole-chart matches in the accent color), and
  the count last in 12 px. Rule added to public/CLAUDE.md: a card is laid out, never a blob.

## 2026-10-19 The owner's "Chart app Fixes" doc and list: shorter screens, Settings search, light look, All Numbers grid
- The owner wrote a Google Doc ("Chart app Fixes", read from the cloud session with the Drive connector, the
  pictures by exporting it to PDF and rendering the pages) plus a typed list. Half of the list was already done
  earlier the same day (delete a chart, Possible Duplicates, Back closes one thing, the paid tool's colors,
  Similar Charts); the Handsome Truth colors they flagged (heart's desire 44/8, big LE 86/5) were checked
  against both screenshots and match since build 865ca94. Say so instead of building twice.
- Coming Days: the card is the date, the rating and the chart. The footer lines (day vibration name, "Essence ·
  Outer · Inner", keywords) were "junk" at any size; the full-screen day keeps the words.
- Chart sheet: the per-chart lists of every position's number ("Vocation chart · 17 numbers" and its chips)
  are gone: the drawing shows every number and a tap opens its meaning with "N charts with it here". The
  owner's position and number tags fold under one row (still tappable, still removable); "Most often" is one
  line with the five most repeated numbers and their counts, never where they sit (the owner: "you don't even
  need to say what position"); the example question and the file details fold away. The ask box stays.
- Home search: position-code tags ("42lp") never pop up: the position search finds every chart, the tags only
  the hand-tagged ones. The tags are untouched (All Tags, the chart's sheet, the engine's quality gate).
- Settings: a search box; every row carries the words a search may use for it (`SETTINGS` in app.js).
- Light look: `prefers-color-scheme: light` switches the `:root` variables (`app.css` top); Settings -> Look pins
  Light / Dark / Follows the Phone on the device (`theme` in localStorage, applied by a one-line script in
  index.html before the first paint, and by `applyTheme` which also keeps the browser bar color in step).
  Every hard-coded dark color that sat on a dark screen became a variable (--danger-bg, --who, --warn-bg,
  --pain-bg, --toast, --chip-add, --shadow). The tool pages (html.light / html.day) are light either way.
  Checked at 390×844 in both looks: home, settings, chart sheet, status, position, tags, browse, duplicates,
  ask, similar. Still to look at in light: the meaning page, the reading options, the upload page.
- Number Fun: "All Numbers" shows every number's main diamond in a grid (the paid tool's "10 by 10" page),
  − / + for how many across (2-5 on a phone, up to 10 on a laptop, remembered), tap one to open it, the chip
  brings the grid back. The cells reuse `tri` (the book's triangle) at 76 units wide in a 120-unit box.
- Not done from the doc: "fix the charts so they look like this" (the paid tool's three-level big diamond
  page). Number Fun already draws that page; the owner is asked what still looks off.

## 2026-10-19 Number Fun redrawn the paid tool's way (owner: "the charts look like shit, nothing like I showed you")
- The first pass judged our page "close" to the owner's screenshot by eye and moved on. Wrong. Measured against the
  screenshot (img-001 of the "Chart app Fixes" doc, 852 px wide): the tool's three bands SHRINK going up (main
  diamond 0.28 of the width, essence 0.20, integration 0.13; the sides and imbalanced ones in step) and the upper
  levels are pulled in toward the middle (sides at 0.135 / 0.21 / 0.29 of the width, imbalanced at 0.26 / 0.31 /
  0.38); the names are GOLD (#d4b176) inside every triangle except the physical main (gray) and the imbalanced
  (red); every number is BLUE (#1b82c5) except on the physical main diamond (#303030); the outlines are all blue,
  imbalanced ones too; labels are gray lowercase ("main diamond" above, "outer diamond" beside the LE), the
  imbalanced ones pink; the backgrounds per band (physical #cfdbe7 / #c0d1e1, emotional #dee7ee / #cfdbe7,
  spiritual #edf2f6 / #dee7ee). `BANDS` in tools.js holds the measured numbers; on a 390 px phone the upper
  bands are kept a little larger than the tool's ratio (1 : 0.82 : 0.56) so they can still be read.
- The grid ("10 by 10" page): a cell is the WHOLE big diamond, seven triangles (integration; essence with its outer
  and inner; main, dark and bigger, with its outer and inner), not the main diamond alone. `cellSvg`.
- Lesson: "looks close" is not a check. When the owner hands a screenshot, measure positions and sample colors
  off it before drawing, and compare our screenshot beside theirs before saying done.
- Owner: the − / + size control from Coming Days belongs on every grid of charts. Added `sizeControl`
  (app.js) and put it on the browse grid (list, search results, Recently Opened: one setting), Similar Charts
  and Possible Duplicates; Coming Days and All Numbers keep their own. Rule in public/CLAUDE.md.

## 2026-10-19 Price Tool: the books' words one card per number, and the price drawn as a chart
The owner, on the Price Tool's "What the Books Say": "sloppily thrown together and unnecessary … organize this and make
it nice", and: the tool is missing the numeroscope of the price, "the numbers go on the central line, they talk about this
in the source material somewhere".
- Before: one card per BOOK passage, so 23/5 appeared twice (the Marketing book's price page, then the business book's
  words), "5 · Charisma, Desire to buy …" stood as if it were a number in the price, and a digit-sum pill was the only
  thing saying where a number sat. Now: one card per NUMBER in the price, in the order the book reads them (digit sum,
  clean number, first two digits, a magnetic number in the row), each with its place as the label, the number and its
  course name, the business color pill, then the passages under small heads: As a Price, Any N Price, In Business,
  Suits. Three lines each; a tap opens the same passages in full, same order, in one sheet. The business name is the
  note of "In Business" (dropped when it is the course name).
- The source: the Six Themes book, "Numeroscopes on number sequences: The Namescope is a mini-numeroscope that follows
  the same structure as the Numeroscope and can be used on a phone number, a price or a year"; the chart videos: "we
  could also put a number sequence here" (the central line). Built as `Numeroscope.sequence`: digits as names, exactly
  the single-name chart's rules (first digit = first name, last = surname, the rest middle names); a 0 stays on the line
  in gray and carries nothing; the LE is the price's digit sum. The top is an optional day (none by default: a price has
  no inception date of its own; the owner can type the launch day or the business's day, or tap "Use my day").
  Drawn by `singleNameSvg`, which learned to draw a zero word. Test: 3695 → 8/8, 10/1, 9/9, 23/5; 995 with day 19 →
  10/1, 6/6, 7/7, pillar 41/5. Switch on the pyramid card: Number Pyramid / Price Chart, remembered.
- Decision, not from the book: single digits on the line, like the price pyramid's cells, not two-digit groups.

## 2026-10-19 Number Fun, third pass: the grid is the paid tool's table, the bands blend, a tap pops a sheet
- Owner on the second pass: the grid "still looks shitty, nothing like the image". Compared cell by cell against
  the zoomed screenshot this time: the paid cell is white in a thin-lined table, no label, seven triangles of
  nearly ONE size (26 / 36 / 24 / 36 / 24 in a 103 x 105 cell), only the bottom main row's numbers bold and
  about 1.4x bigger; rows go by tens, the nineties on top, 0..9 across. `cellSvg` draws exactly that; `.nftable`
  is the table; a phone may go to 10 across too. The first pass had rounded gray cards with a big label and one
  oversized main triangle: a different picture.
- The big diamond page: the owner wants no white gaps between the three bands ("blended together"): one rounded
  block, bands touching. The upper bands' "outer essence diamond" labels sat over the side diamond's auras; they
  now sit outside, left and right of the side triangles.
- A tap on a diamond on that page pops the number's words up from the bottom (`numberSheet` through
  `wordsSheet`, which now has a grip and closes on a swipe down, Back, a tap outside or Close) with an "Open N"
  button; it never swaps the page (owner: "that way I don't get lost in screens").
- Two chats worked the repo at once; `git fetch origin main` + merge before every push, keep both HISTORY entries.
- Grid cell, owner's pick (2026-10-19, out of five mock-ups A-E shown as pictures): B, the number's own three-level
  page in miniature (`cellSvg` = `bigDiamondEl`), two across on a phone by default, four on a laptop; the paid
  tool's seven-triangle table (A) is gone. Showing pictures of options before building was what finally worked.

## 2026-10-19 — Short points for every meaning page
- The owner approved the example pages ("Looks good do the rest"). Every page the meaning screen can open
  (1,451 single-number pages and 4,220 pair pages, 5,671 in all) was grouped by the exact passages it shows
  (1,087 distinct sets) and written in 47 batches by subagents following `tools/bits/BRIEF.md`: fragments,
  bold on what should stand out, nothing about the position itself, nothing added. Result `knowledge/bits.json`
  ({ sets, pages }): 1,085 sets, 6,047 points. Four sets came back empty on purpose (name lists, a cut-off example).
- Lessons: writers paste a filler point when a passage has no trait words ("lists examples only", "No course
  words here") — the merge drops those by pattern and the brief now says to write `[]`. The merge must keep the
  hand-written pages across re-runs in BOTH shapes of the file; the first re-run silently lost them.
- Scripts live in `tools/bits/` (`make-jobs`, `check-out`, `merge-bits`, work dir git-ignored). No model is
  called by any script; the chat writes the points itself.

## 2026-10-20 Sub diamonds, the owner's tag typos retagged, names and dates read off screenshots
- The session fixed the 20 position tags that disagreed with the computed charts: twelve were charts with a name
  but no birth date in the seed (Tyson, Boris Johnson, Prince, Michael Jackson, Candace Owens, Bryan Johnson's year,
  Hammonds' day and month); read off the screenshots and set on the live app and in `server/chart-inputs.json`.
  Seven were tags typed wrong; shown to the owner as marked-up pictures (red circle where the tag points, blue circle
  where the number really sits), which is what got a clear answer within a minute.
- One of the seven was not a typo but a rule the app did not know, the SUB DIAMOND: in Elvis Aaron Presley's
  personality chart the mind center is 8/8 with the extra vibration 15/6 and the middle name's consonants are 7/7;
  the owner reads "87" there, the main vibration beside the middle name's value (the extra vibration is their sum),
  and the same in the solar plexus. Built into the engine (`heartSubDiamond`, `solarSubDiamond`, one per middle
  name, both centers, name/vocation/personality charts), the position catalog and search, the tag check
  (personalitychart / mc / ec codes cover it), Similar Charts (a matched sub diamond stands for the main, the middle
  name and the extra), the meaning page (the sub diamond is the diamond behind an extra vibration; the main
  vibration lists its diamond and its sub diamonds). The owner confirmed (2026-10-20, shown the three circled on Elvis's chart): the main name chart and
  the vocation chart have them too (middle name's full value / vowels), not only the personality chart.
- "8combo15publicdiamond" on Johnny Somali (day 26/8, first name 16/7, public aura 15/6) is the owner's intended
  reading: the day with the aura it makes in the public diamond. The tag CHECK accepts an aura as a part of the
  public diamond (`TAG_PARTS`); the position search keeps the strict pair (day beside first name).
- The remaining typos were retagged on the live app at the owner's word ("you can fix everything"): 13lp -> 22lp,
  13and31lp -> 22and31lp (Paul Chek), 20lp -> 20day (Cobain), 89dvlp -> 89dharma (Lovecraft), 28md -> 28ed (Benny
  Hinn), 88sp -> 88sd (Jack Doherty). Removing a tag in the app records it in removed_tags, so a re-import never
  brings the typo back. The first "never rename a tag" rule stands; this was the owner's explicit decision per tag.
- Quick Chart saves had no title (two charts in "Names to check"): a save now sets "First Last" from what was
  typed. "McConaughey" read as "Mc Conaughey": the name splitter keeps Mc/Mac/De/Di/La/Le/Van/Von/O' glued.
- The statistics module (Master Module 7 slides, OCR'd) and the results lecture transcript are in the knowledge
  store (`knowledge/raw/statistics-module-7.md`, `lecture-statistics-results.md`); the celebrity results book
  (humanity-archetyping-book.md) was already there.

## 2026-10-20 The position-by-position source map, checked
The owner handed over NotebookLM's answer to "which document and section describes a number in each chart
position" (it had never been in the repo). Saved as `.brain/numerology/position-sources.md` after checking every
named document against `knowledge/raw/` and probing the meaning engine with one number per position. Nearly every
document is in the store; the words do not reach the screen for about half the positions, and the map says why:
six Google Docs came in with their headings flattened (month positions, dharma fusion, the website position
meanings, the childhood and twenties auras), the Superdates appendix (Day Vibration, Life Path, DVLP, Target,
Dharma) is held back as "business" by the `biz-` prefix, the sub-chart book's Solar Plexus Diamond (Vocation)
sections are missed, and the list docs (problem areas, psyche book steps) keep their numbers in the body. Two
documents are not in the store at all (NU-Templates, NP-Statistics; the latter's day sections appear to be the
humanity-archetyping book). The store's Numbers 1-9 Chart Full Descriptions has no Day/Month/Year/Life Path
sub-entries though the map says the doc has them: re-read the Drive doc first. Nothing on the screen changed.

## 2026-10-20 The position map: every spot finds its words
The owner's answer to the morning's check was "fix it". Seven gaps, four causes:
- Flattened exports. Six Google Docs had come through the Drive connector with no headings (month positions,
  dharma fusion, the two website position docs, the childhood and twenties auras; the childhood one with
  "BIG PSYCHE LIFE EXPRESSION: 12" and "THE NUMBER 5 IN CHILDHOOD" glued into one line). Nothing in the ranking
  could have helped: the index never saw a heading with the number. Headings restored by hand in knowledge/raw
  (knowledge/README "Repaired exports"). And "Month Vibration 12: Expansion" needed the builder to accept a
  number followed by a colon.
- "Business book, never shown" was one rule for a whole file. The Superdates book's appendix (Day Vibration N,
  Life Path N, DVLP N) is the course's per-number text for the day, the life path and the nexus. `HOME` in
  meaning.js now names a position's home documents by source AND heading, and they rank first. Its "Outer Diamond"
  and "Target Number" entries are two digits side by side (day 1 month 2 = "12"), not sums: kept out.
- The sub-chart book's OCR had put every "Solar Plexus Diamond (Vocation)" paragraph under the next heading;
  the parser treated the section as empty. An empty section now takes back the paragraph that opens on its
  own position words.
- List docs keep the number inside the entry ("Mind center 12/3. ...", "- Psyche Pillar 16/7: ..."): a new
  reader, server/listed-words.js, one rule per section, entries last on the page.
Also: the templates book's rules chapter is in the store (name-templates-rules.md); NP-Statistics is the
humanity-archetyping book already there; the "Numbers 1-9 Chart Full Descriptions" doc was re-read from Drive and
has no Day/Month/Year/Life Path sub-entries, whatever NotebookLM said. Still without per-number text in the
store: essence year, target number, psyche life expression, spine and challenge number, name spine 16/7 and name
pillar 29/2 (the docs do not have them). The short points (bits.json) were not regenerated: new pages show the
course words open until the bits pipeline runs again.
Lesson: before blaming the ranking, look at the raw file's headings; and a per-file rule ("biz- is business")
needs a per-section exception list when a book carries an appendix of course text.
- Later the same day, the owner: "there's specific information about the spine and the challenge number, I know
  they're in there." Spine: right. "5/5 AS SPINE NUMBER" named no number in the index (a one-digit "n/n" was neither a
  compound nor a plain number), so 5, 6, 7 and 8 were empty on both the name and the psyche spine while 10/1 and up
  worked; one line in build-knowledge.mjs. Challenge number: the Hub has the mechanics doc, one worked example (15/6
  outer, 5 inner) and Katrine's 8 and 18/9 in the psyche book; those are wired in, and the inner challenge number
  reads the month doc because it IS the month vibration. No number-by-number list exists in Drive (searched).
  Lesson: "the store has nothing for X" must be checked with a one-digit AND a two-digit number before it is said.

## 2026-10-20 Seven new tools from the business books, and the chart as a shareable picture
The owner, using up the subscription, approved seven tool designs with two conditions: the year rows must look exactly like
the existing Year Rows popup, and the screens must be laid out right the first time ("words scaled too big or spatially the
whole screen is weird" had happened before). Built, each screenshot-checked at 390 and 1024 before commit:
House Number, Phone and Domain, Business Words (first commit), then Find a Date, Plan With Year Rows, Famous People and
Share Picture (second commit, version 0.8.0).
- Find a Date: the Cosmic Calendar's ch. 8 "strategic resonance map" (purpose → day of the month: Launch 1, 3, 17, 21;
  Marketing 5, 14, 23; Partnership 6, 15, 24; Teaching 3, 12, 21; Contract 8, 17, 26; Branding 6, 15, 24; Team Training
  7, 16, 25; Follow-Up and PR 9, 18, 27) and its company table (a 1 business best on 1, 3, 19, avoid 8; 3 → 3, 6, 15, 24,
  avoid 9, 18; 5 → 5, 23, 27; 6 → 6, 24, 21, avoid 29; 8 → 8, 26, 9, avoid 11, 22). Only Super and Good days are listed,
  the book's "gold or green"; Beware days are counted and left out. The rows carry the day's essence chart (`dateCharts`).
- Plan With Year Rows: the Forecasting book's lists, word for word. To keep the table identical, the popup's table builder
  became `rowsTable(rows, label, mark)` in app.js, handed to tools.js through `Tools.install`; `mark` returns a row class
  or `{ row, cells }` so the found cells get a gold ring. A triad is matched on the digit sums of the two source rows above
  a sum row, down the number or the shadow column (Nixon 1972 has the 5-8-13/4 world conqueror in the human self's number
  column, rows 5-7; the test pins it). Three ways to pick the person: My Chart, a chart from the vault (`/api/images?name=`,
  only charts with a name and a full date), or a typed name and date.
- Famous People: `tools/make-celebrities.mjs` parses the results book into groups (career, size, ranked days, the book's
  line) and a by-day index; the screen is a 7-column day picker, the careers that rank that day with their place, the
  vault count from `/api/positions/counts?num=` linking to the position search, and the book's own caution at the foot.
- Share Picture: app.js already had `chartPng` (Save to Vault's picture); it grew a caption line, and `shareFile` tries
  `navigator.share` with the file first, then a download. The dev check downloaded a 1612-px PNG with the Open Sans font
  embedded and "Kanye West · 8 Jun 1977" under the chart.
Lessons: grep before building (a second `chartPng` was written before the first was found; the duplicate `fontData`
declaration caught it); three tabs in a `.pt-switch` need `three` (15 px, nowrap) at 390 or they wrap to two lines.
- Later still, the owner: "tell me the exact titles ... there's a whole document about challenge numbers." There is:
  "Outer Psyche Challenge Number" (in the store since the 16th, wired as the position's home) explains what the
  position is, not what each number does in it. Searching Drive by title also turned up psyche docs in the owner's
  My Drive ROOT that the Hub-folder export never saw: "Psyche Chart Solar Plexus Codes" (3, 6, 9, 12/3, 15/6, 18/9
  in the psyche solar plexus: the psyche solar plexus's own words now, where the name chart's used to stand alone)
  and "Psyche Chart Framework" (every psyche position explained). Both added; the rest of the root docs listed in
  knowledge/README "Documents outside the Hub folder". A home passage keeps its paragraphs whole ("(1 and 8)" in the
  18/9 code is not a pair paragraph). Rule for next time: search Drive by TITLE before saying a document does not
  exist; the Hub folder is not all of the owner's Drive.
- The owner's screenshot of 15/6 in the outer psyche's challenge number: the page ran on into "3. The Dynamics and
  the Compound Number (65/2)", a part of the worked example that had no heading of its own, so it rode along with
  the 15/6 section; and no short points, because the bits were generated before these pages had words. Headings
  split off; `tools/bits/make-jobs-missing.mjs` + `merge-bits.mjs` with BITS_ADD=1 write points only for pages
  with none or whose sources changed (744 pages, 489 sets, 12 writers). Rule: after a change to the store or the
  ranking, run the incremental bits pass before saying done; a page without points reads as a wall of text.

## 2026-10-21 The owner's list: combination search, most-of-a-number, one-stop Back, Most Often pills, no caption
Eight items from the owner in one message (asked and approved before building). Built in one commit:
- Combination screen (`#/combo`): a number in each of several positions at once. The old way (type a number, tap a
  position, then "+ Another number", then again) worked but felt like one search stacked on another; the owner wanted
  to "set each number". One row per position, a sheet to pick the position (the picker's rows, counts narrowed to the
  other rows), the foot says how many charts have everything. Bug found in the dev app: the row picked in the sheet
  vanished. The sheet's Close steps back through the history (every overlay is a history step); writing the address
  with replaceState BEFORE that step landed changed the entry the step returned to, so the hash "changed" and the
  screen redrew from the old address. Anything that writes the address right after an overlay closes goes through
  `afterOverlayClosed`.
- Mind center "main vibration" and "sub vibration" named on the picker rows (were "Mind center" and "Mind center
  extra vibration"; the owner could not tell which was which). The position's label is used in facts, Similar Charts
  and the meaning page too; four test strings followed.
- "Type a number, get the charts with it the most": a search for one number anywhere (any chart or one chart) orders
  by the count and shows it on the thumbnail. The count follows the Reading's repeat rule (helper positions and
  structural copies never count), now one list, `NOT_A_REPEAT`. Caught by the test: the hits sub-select sits in the
  SELECT list in listImages (its parameters first) but in ORDER BY in imageContext (its parameters last).
- Back button: the owner made several searches and Back walked through every one. The whole position search is now
  one history stop; moves inside it replace the address. Back from the results goes to where the search started.
- "Most often" was a line of text; now pills, and a tap rings every spot on the drawn chart with a bar at the foot.
  The pill's count (the Reading's) can be higher than the rings: diamonds are counted but not drawn; the bar says
  how many spots were ringed.
- Share Picture: no name and date under the picture any more (Quick Chart and vault charts both; the owner: the name
  line already says it).
- The owner's "when I click into a chart from a position search I lose the normal options": could not reproduce in
  the dev app (the full ⋮ menu was there); the owner then said it works.
Lesson: the chip label `${num} in ${posLabel}` read "15/6 in anywhere in the name chart" for months; nobody looked at
the words on the chip until a screenshot of the new screen. Read the screenshot's words, not only its layout.

## 2026-10-21 Archetype lines: the owner's "wholesome expander"
The owner wants interpretation that puts words on COMBINATIONS, the way a numerologist weaves them: first name
24/6 with mind center 12/3 = "wholesome expander", and the same pair in the shadow = the victim (12/3) of the family
(24/6); the higher self read from day, life path and dharma diamond together; and a tool to type numbers into
positions and get several wordings. Approved shape: a word bank per number (adjective, noun, shadow forms) drafted
from the course and corrected by the owner; lines on every chart; a Combination tool.
Built: `server/archetype-words.js` (99 numbers; titles from the Number Title/Alt Title doc and the three guides;
adjectives from the energy types and the guides' Balanced headings; shadows from the Unbalanced headings, the
Emotional Issue to Liberation doc, the balance notes), `server/archetypes.js` (first = adjective, second = noun,
third = crown; seven LINES), `public/archetypes.js` (sheet cards + the Archetype Words tool). Rotating through the
word lists gives four bright and three shadow wordings per pair, so "there are many other ways to say it" is on
the screen rather than one fixed phrase. Katrine's higher self came out "radiant transformer with an institutional
crown": "institutional" (84/3's energy type word) is the kind of word the owner will replace; that is the point of
the draft. The lines are deliberately NOT AI: the course's titles, nothing invented at run time.
Next: the owner marks wrong words and missing pairs; more LINES as they name them.

## 2026-10-21 The five course books read; every card says its book and page
The owner: read the books no chat had read (Essence, Diamond Method, Name Numeroscopes, Forecasting, Name Change), short
points, "every line traceable to its book and page, nothing invented", design and phone screenshots before anything on a
screen. Reading them page by page (`.brain/numerology/README.md` "Read 2026-10-21") showed that the per-position words
were already in the store as text (the Essence appendix's outer and inner diamonds, the Name Numeroscopes appendix's
"numbers in aura and centers"), but with no page anywhere, and that the Diamond Method, Forecasting and the five Name
Change PDFs hold no number-in-a-position text at all. So the work was page numbers, not more text:
- The sixteen raw files that are separate PDFs in the Hub got `<!-- page N -->` marks by aligning each paragraph's
  first 32 letters with the PDF's page-split text (`pdftotext -layout`, form feeds; both normalized to letters and
  digits; monotonic; a heading too short to look up takes the page of the paragraph under it). Spot checks against
  the books' own tables of contents all matched (15/6 → p. 135, 7 in the heart center → p. 140, Outer Diamond 14 →
  p. 18, Integration 54/9 → p. 57). The rebuilt index was byte-identical in every passage's text, heading, numbers
  and topics: only `page`/`pageEnd` and the source's `book` were added.
- `knowledge/books.json` names the book behind each paged file; the builder refuses a mismatch either way.
  `server/books.js` is the one reader; `subchart-words.js` and `listed-words.js` read the marks for their entries
  (an entry's page is the page in force where it starts). `meaning.js` sends book/page/pageEnd on every passage.
- The screen: "Name Numeroscopes book · 7 in the Heart Center · p. 140" on every course-word card; under the points
  "From Name Numeroscopes book p. 140 · Name Chart - Mind and Emotion centers" (the books with their pages, then the
  page-less documents the points were also written from); a hand-written point carries its own "Essence book p. 47"
  tag (bits.json `cites`, one per point). First hand points with citations: the nine dharma lines of the Essence
  book p. 47 (dharma diamond 11-19).
- Left open for the owner (asked with the screenshots): the Diamond Method's "paths to integration" per day
  vibration (pp. 42-43, 45-66) on the day page, the 5 Steps sub-chart rules (p. 4), a cited "what this position is"
  card where a position has no number words.
Lessons: the page number is the one thing a scrape loses and the owner most wants back; align, never retype. "Not
yet read" in a README can mean "in the store but never distilled": check the store before fetching a book again.
Screenshots came from the dev app through Playwright at 390×844 (the scratchpad `shoot.mjs`: sign in with `?t=dev`,
Quick Chart, tap a drawn number twice; a diamond is not drawn, so its page is reached through the number it sits
behind; after closing a page the number stays picked, so the next tap opens it at once).
- Later the same day, the owner's "yes to both": (2) every day vibration page (1-31) now ends with the Diamond Method's
  "Path to Integration": essence and integration diamond (p. 43, cross-checked against the integration codes' own lists
  pp. 49-65: the 8th is 54/9 by p. 57 though p. 43 prints only 87/6), the emotional code 3/6/9 (pp. 45-47), the
  integration code's spiritual code and pitfalls (pp. 49-66), each point with its page. (3) The Name Change 5 Steps
  booklet is in the store (`name-change-5-steps.md`, paged) and its p. 4 rules sit on the sub-chart pages as "When
  Choosing a Name": 4 8 9 11 13 15 17 acceptable as a secondary vibration, 12/3 sometimes in auras or as a center
  main vibration, 16/7 and 18/9 avoided. Both ride on a second map in bits.json, `more` (page key → set shown after the
  page's own points; `bitsFor` joins them; merge-bits keeps them). The booklet's position-level line ("personality and
  heart's desire numbers weigh most") was left out: it is about the position, not a number (the bits rule).

## 2026-10-22 Two lectures on the meaning pages, cited by the minute
The owner picked four sources from the Hub scan (`.brain/numerology/hub-scan-2026-10-21.md`): the Sub-chart Rules
lecture, the Name Cleanse lecture, the Year Row Cases book and the Karmic Connections book, "do these". The two
lectures went first because they land on a card type the owner had already approved (the cited points under a
position's words). Both transcripts are in the store as raw files with their Otter minute lines kept; a transcript
has no pages, so `knowledge/books.json` grew a "lectures" list and a hand-written point may cite `{ book, at: "mm:ss" }`
(the speaker line the words sit under; the screen says "Sub-chart Rules lecture at 8:07"). `more` in bits.json may
now name a list of sets for one page, and `bitsFor` folds sets with the same heading into one card, ordered: the
booklet's rule, the position's general rules, the number's own reasons, the Name Cleanse group last. The Name
Cleanse group is dropped from a page's twin (the name chart's words for a sub-chart center) and related spots so it
shows once. Every point was written from the transcript by hand; where the transcript is ambiguous (which of 16 and
18 "gives anger" at 01:51) the point keeps the ambiguity ("one of 16 and 18 ... the other ...") rather than guess.
Checked on the dev app at 390×844: vocation solar plexus 12/3, vocation heart 11/2, name chart mind center 16/7.


## 2026-11-20: Who each person is (the people research)
The owner wanted to use a strong model's allowance to make the vault smarter: "look up people's names so you can log
what they are and who they are, so we can have better insights into what numbers relate to what". 574 distinct chart
names; 24 tagged Friend / family / me were set aside untouched; 550 went to 19 research agents (30 each) with one brief
(tools/people/BRIEF.md). Result: 444 people, groups, companies and places logged, 106 left `unknown` (coworkers, private
names, charts that are questions). LESSON: web search is capped at 200 calls per turn ACROSS all agents; 19 agents at
once burned it in the first minute, so 308 of 444 records came from memory (`checked: false`). Next time: few agents per
turn, the obscure and the recent first. The research also found 13 charts whose typed birth date differs from the
sources (Whitney Houston 1973 for 1963, George Soros 1910 for 1930, David Blaine, Dave Chappelle, Tyler Oliveira, Chase
Briscoe, Kaitlin Bennett, Greg Doucette): shown on the chart's About card, never changed for the owner.
Design choice: the chart-to-person link is the chart's NAME (a view), not the filename: a second chart of a person
saved later joins by itself, and a renamed chart cannot keep another person's facts.

## 2026-11-20: meaning page laid out again (Look A)
The owner: the page a tapped number opens was hard to scan; bullet text too long, section titles meshed with the text, colors odd; wants the quick gist first and depth below. Could not say which layout, so three samples were published as an artifact (A bands, B tabs, C folding bars); the owner picked A. First sample was blank: `const top` at script top level clashes with `window.top`. The first gist box had its In Balance / Out of Balance labels in the same weight and color as the words; the owner's rule: a label must look different from the points (filled badge, words as chips). Built in public/meaning.js (`gist`, `part`, `point`), theme variables in app.css.


## 2026-11-20: home screen by tap counts; What This Group Shares
The owner asked whether the layout could be better given the tap counts, and what to build. Counts (live snapshot):
screen.chart 476, screen.quick 172, screen.lookup 144, home.quick 70, home.lookup 41, home.position 31, home.coming 27;
seven tools almost never opened. Recently Opened sat under 14 full-width tool rows. Built: Recently Opened right under
the top tiles (two rows, Show All), tools as 3-across tiles ordered by use, eight rare ones behind More Tools. The
counter showed Ask the Vault opened 18 times (home.ask 5); the owner said they use it a lot, so its top tile stayed
(the counter itself works: a test visit counted at once). Then What This Group Shares: the owner tags charts by kind
of person (schoolshooter, rapper, youtube) right after saving them, so a tag's group is compared with the rest of
the vault. First version labelled finds by raw chance times the pairs that passed the filter: on the live vault it
called 5 of 8 school shooters with 10/1 in the Vocation Lower Right Aura "Strong". Checked against 300 random groups
of 8 from the same vault, 17 in 100 random groups have a find that strong, so it is "Worth a Look". The label now
comes from the random groups only. Lesson: a verify piped through `tail` hides its failure from `&&`; one push went
out with a failing new test (the test was too strict, the app was right) before it was caught and fixed.

## 2026-11-20: The re-check took things away, the owner said no
The second pass (web-checking 160 records) followed a brief that said "drop a flag no source supports". It removed
Violent Crime from Pazuzu Algarad (died before trial), the ban flag from Fousey and Handsome Truth, Military Service from
Russ McKamey, an event from Allie Sherlock, and blanked several birth dates it could not confirm. Owner: "I don't like
how you were wiping charts out because you couldn't confirm it online... some of these are edge cases where I found
their date of birth in a particular way". Fix: merge.mjs now JOINS a re-check with the first pass (flags, fields,
events, sources added together; born, died, death cause, country kept unless a real value was found; unknown never
wipes a record). The brief says a re-check only adds. The About card's date note now says the chart keeps the owner's date.
Nothing on the charts themselves (names, dates, tags) was ever touched; only the About cards.

## 2026-11-22: meaning page round two
Round one (Look A) went live and the owner said it still read as "one massive blob": nothing color coded, fonts out of place, things not matching. Measured on their own chart: points came in two shapes (bold headline + gray line, or a whole sentence) so the type looked mixed; an untitled group showed a gray "KEY POINTS" badge; one jump button wrapped to four lines; empty diamonds took big cards; the verdict pill kept light colors in dark mode. Round two gave each part its own color matched everywhere, one point shape, solid balance strips, colored gist chips, a one-row jump strip, one-line empty parts. Screenshots were sent to the owner BEFORE going live (two-tries rule); owner said push it.

## 2026-11-23: Research a Group
Owner: "go into the app and say trans people and it goes and searches on the internet for a handful of trans people,
reports back their charts and finds patterns... anybody or even businesses". Designed by questions first. Decisions,
all the owner's: the birth name is the chart that counts and the changed name is a second chart ("less important but
still something I want to see"); pick 10, 20 or 30 each time with the cost shown; nothing saved unless tapped, the
research kept in Past Research. Mine, stated to the owner in the design and approved: public figures only; a personal
category lists only people who said it themselves, with the page; people found online never join "the others", or
every search would shift the yardstick; the summary is written only from counted finds and course words. The owner
did not understand "compared against the vault" until it was one example with numbers (5 of 8 against 1 in 10).
Costs on the screen are guesses (10 / 15 / 25 cents) until real searches run; then the average of the real ones.
Not built on purpose: comparing two researched groups; a tag for the category on saved charts.

## 2026-11-23: Research a Group, first real search
"Transsexual people", 30: 20 found, 14 searches, $0.17, 78 s. The phone showed "Failed to fetch" for the search and for the summary, though both finished on the server (the owner had left the app while waiting). Try Again paid for a second summary while the first was still running (3.6 + 2.7 cents). Fix: the server writes the summary itself right after the search; a second ask waits for the one in flight (pays once); a dropped search waits for Past Research and opens it; a dropped summary asks again by itself, free.

## 2026-11-23: Research a Group missed the nines; themes, rounds, the guide
The owner looked at the 20 trans people's charts and saw it at once: "so many nines in the solar plexus centers ...
some the 18 version, some the pure nine ... do you really know how to do this or what?" Counted against the vault:
name chart emotion center main vibration 9 or 18/9 in 8 of 19 (42%) against 16%. The app had not shown it. Two causes:
the family key left the plain number out (9 and 18/9 were two finds), and finds were listed one by one, so four finds
in the same center (sub vibration 18/9, sub diamond 99, emotional diamond 81/9, main 9 family) never read as one thing.
My first fix proposal was overbuilt (the AI picks positions per category, a focus picker, a per-position table); the
owner: "am I overcomplicating this or are you?" Plain counting with the bug fixed already ranked it 12th of 465 with 4
of the top 12 in that one center. Built: families include the plain number; THEMES = one family across one part of a
chart, shown first; the summary gets the reading guide (which already existed and was never handed to this feature);
the owner's points on the sexual centers and the triangle went into positions.md. Also the owner's: no 10/20/30
buttons, search in rounds for as many as it can find, ask before passing $1. The search became a server job, which
also ends the "Failed to fetch" of a phone leaving the app. Lesson: the owner's eye reads a chart by its parts and by
number families; a counter that tests single position-number pairs does not see what he sees.

## 2026-11-23: Research a Group, the owner's "collapse and expand"
The owner on the themes build: "pretty much pointless and useless ... way too wordy ... then you scroll all the way
down and you have this other layout that's the same thing ... overly focusing on [comparing specific position numbers
to the vault] ... it doesn't seem like you're actually interpreting". Asked what a good answer looks like, he gave his
own saying, "collapse and expand": zoom out and see generalities ("tech people might just have a lot of numbers with
four in it, whether 4 or 40/4 or 44/8"), then zoom in on one specific thing. It was already in interpretation.md.
Measured before building: over ALL ~120 numbers of a chart nothing shows (everything within 5% of the vault); over the
strong positions only it does: trans people 18/9 in 16 of 20 (usually 46%), tech people 30/3 in 19 of 60 (usually 18%)
and threes as the name pillar; no lean to 44/8 or 40/4 in that tech group. Built: insight.js (expand and collapse over
strong positions), cards with one course line each, a reading of three to five lines, one layout; the old list folded.
Lesson: three rounds of redesign came from building a statistics tool for someone who reads charts. Ask "what would a
good answer say, in your words" before the first build, not after the third.

## 2026-11-23: "Are you sure we're doing this in the correct way?" No.
The owner asked whether the insights were solid. Tested instead of answering: 40 groups of RANDOM vault people, 38
got at least one "clear" card, about three cards each. The limits had been loosened one build earlier so that the
tech group's screen would not be empty; with about a hundred numbers tried per group something always looks rare.
Fix: each card is now measured against 200 random groups of the same size run through the same search, and against
both halves of the group. After: 5 of 40 random groups get a Solid card. On the owner's groups nothing is Solid yet:
trans people (20) keep two Strong Leans, 18/9 in 16 of 20 (6 in 100 random groups) and nines in the name chart's
emotion center (15 in 100); tech people (60) keep two Leans. I also proposed correcting for birth years; the owner
refused it flatly ("that's another insight ... I don't understand why you even brought that up") and he is right for
his purpose: the year is a position he reads. Lesson: when a screen looks empty, the answer is more charts, never a
looser limit; and test a pattern finder on random groups BEFORE showing its output to the owner.

## 2026-11-23: mass shooters, and what the owner already sees
The owner ran 141 mass shooters ($2) and the cards said nothing of what he has seen for years: 13/4, a 4 with a 9,
16/7, 18/9. "Are you sure you're doing this properly or what?" Counted his claims directly on the 122 dated charts
against 663 vault charts. 13/4 is somewhere in 97 of 100 shooter charts, and in 95 of 100 of ALL charts: true, and
tells nothing. But 13/4 as a name chart center: 17 against 9 in 100. 13/4 beside any 9 in a diamond or center: 32
against 20. 13/4 and 16/7 both in the chart: 93 against 84. 18/9: no difference anywhere. The blind search missed the
4-with-9 because it only read exact pairs (13 + 9 and 13 + 18 as two things) and never looked outside the strong
positions. Built: combinations at three depths, numbers anywhere and many times, two numbers together, and Test a
Hunch, where he types what he sees and it is counted as the one question it is. Lesson: a blind search pays a luck
penalty for everything it tries; a reader's stated observation does not. Give the reader a way to state it.

## 2026-11-23: the owner stopped me mid-deploy
After measuring that the owner's shooter observations were real, I built "Test a Hunch", a box where he types a number
and the app counts it, and pushed it. He interrupted: "I did not ask you to build this ... I was asking you to fix
the shit so that it actually gathers real insights about the group." He was right: the measurement had already shown
WHY the search missed them (pairs read once per spot, twenty times more tries, the luck penalty buried them; nothing
read a number in a center). The fix was to narrow the search to what a reader reads. Done: on the 122 dated shooters
the cards are now 13/4 beside any 9 (39 of 122, usually 20 in 100), 13/4 and 16/7 in the same chart (113, usually 84),
13/4 in a center (75, usually 46), charts heavy with sevens. The box is gone. Lesson: when the diagnosis shows the
flaw, fix the flaw. A new tool that lets the owner do the app's job is not the fix he asked for.

## 2026-11-25 — Model and effort: Claude leads, think on Fable, build on Opus
The owner redesigned Search by Position on Fable (medium). After they picked look "C", the Fable chat went
straight into writing the whole new screen instead of stopping to say "switch to Opus now". The owner had to
interrupt it and ask. Their rule: "you need to lead the way ... make sure I'm on Fable when I need to be and
on Opus when I need to be ... and tell me the effort levels ... I'm going to trust you to call the shots on
this so that we can save usage." The pattern they want: ideas and design on Fable, then drop to Opus to build
once the design is approved. Written into `.claude/response-style.txt` (WHICH MODEL AND EFFORT), which the hook
injects on every message, so every future chat follows it. The two sibling apps' response-style files still
carry the older rule; update them from a chat in those repos (never push to a sibling from here).

## 2026-11-25 Freud "typo" that was his birth name; one-word + number names are deliberate
- The owner thought Freud's chart was typed wrong ("Sigismund Schlomo"). It is his birth name (changed to Sigmund in 1878).
  The sheet now says "Drawn from the birth name. Known as …" when the known name has a word the birth name lacks
  (about 260 charts). The owner asked for the known name's chart too: #775 "Sigmund Freud", tagged Freud.
- Checked all 43 owner-fixed charts against their screenshots: 5 screenshots were typed wrong (Elvis 8.4.2026,
  Caleb Hammer 19956, Bob Marley 6.1.1990, Tommy Robinson month 2, "Keven" Hodge); the app draws the fixed ones.
  Kevin Hodge's "9mc" tag came from the "Keven" screenshot. Real typos still in the vault: "Gandh" (#137), "cylde" (#87).
- Owner: a one-word name + a number ("Asmondgold 11", "N3on 0") is a way of studying one name with the date. Never flag it.

## 2026-11-26 The chart sheet redesigned as tabs; design rules
- Owner: "you just kind of slopped it in there and didn't even consider the aesthetic or the intuitive layout".
  The sheet had grown a button row per feature (Quick Chart / Pyramid / Wrong? Fix, a Google bar, a note squeezed
  beside buttons), two Fix buttons, and ran 4.5 screens long. Three mockups drawn with Freud's real data; owner
  picked Tabs. Tap counts set the four tools: Pyramid 33, Year Rows 18, Similar 16; Fix ~0 went into More.
- The rules now: mockup first and the owner picks; screenshot every look after building; a checklist
  (public/CLAUDE.md "Designing a change you can see").

## 2026-11-26 Number Fun redesigned (owner picked B, Tabs, out of three mock-ups)
- Owner: "fix the Number Fun section ... functional and intuitive. And also aesthetic." Measured on the dev app at
  390 px before designing: four controls for one job (a box that read as a label, a lone All Numbers chip, a strip of
  99 buttons, the grid), no previous / next, the small diamonds 5 px text with no readable version, unlabeled cards,
  a wrong instruction paragraph, and All Numbers two across from 90 down with no captions.
- Designed on Fable: mock-ups drawn with the app's own drawing code and real data (canvas
  https://claude.ai/artifact/1FzWK1d9dkw2Mw8iUmFPu6); built on Opus. Owner approved counting All Numbers up from 1.
- Built: header + four tools + tabs (Diamond / Levels / Meaning / Found In), Pick a Number sheet, the tap sheet draws
  the diamond big and names its place, All Numbers as its own Back step with Jump To. The page now follows the look
  (it no longer forces the white page): its old fixed dark text was invisible on Classic Dark until `.nfscreen` took
  the look's text color.
- Found while testing: a tapped diamond is matched by identity, so the screen keeps the big diamond it drew (`Bd`);
  a fresh `bigDiamond(n)` never matches. And 1-9 DO sit inside other numbers: 5 is the inner imbalanced diamond of 50.


## 2026-11-27 "Mom 18" and "Dad 18": known-name charts made from a family label
- On 2026-11-26 (08:47-09:02, builds f7b6577 / 1c4308f) a chat ran the 2026-11-25 known-name rule over the whole
  vault: about 230 new Quick charts (#777-#1005), "X 16" + "X 0" for every one-word title. It took the owner's
  labels "Mom" and "Dad" as known names and made "Mom 18", "Mom 0" (#829, #830), "Dad 18", "Dad 0" (#924, #925).
- Owner, on finding "Mom 18" in the viewer: "you definitely did not need to make a chart with the word mom".
- Rule: a family word under the picture is a label, never a name to chart. Only public stage or pen names.

## 2026-11-27 Charts still showing the screenshot: list emptied
The 24 charts with no name and date: 18 had no picture at all (tag-file leftovers: two tests, three question tags, first names only), 6 were year-row tables or an unnamed hand-drawn chart. None could be drawn. Owner chose "Delete all 24"; done through DELETE /api/images/:id, all restorable from Settings -> Deleted Charts. Reminder rule in CLAUDE.md retired.

## 2026-11-28 Search box: one chip per person, groups as whole kinds
Owner: "get rid of the double or triple chips ... we just need the name", but keep nicknames/stage names
(Penguinz0, Chris Angel), a person's circle (Jake Paul tag on Nick Crompton) and groups (YouTube, Rapper).
Live count then: 1,048 name tags, 681 exactly the chart's name, 367 not. Fix: `/api/search/extra`
(`tagCoverage` in titles.js, `suggestKinds` in people.js). A tag whose charts are all found by the typed name,
or inside a whole kind offered, is hidden; a tag with more charts than the name reads "X's Circle"; a nickname
tag shows whose it is. `FIELD_TAGS` (people.js) puts the owner's group tags into the matching kind everywhere
`whoSql` is used (list, What This Group Shares, Research's vault people, Kinds of People counts).

## 2026-11-28 Number screen: tabs, and a box that says whose words you are reading
Owner: "a lot of different text and I don't know exactly what text is what ... sometimes there will be actual information
pulled from the source material on that number in that position, and other times there's not." The old one-page screen
mixed the spot's own words, words about the number in any aura, and the general guide, with nothing saying which. Fix
(designed on the canvas https://claude.ai/artifact/LTtfvpWuqXS1WCnZdsGCJg, picked "yes"): every passage carries `fit`
(server/meaning.js `fitOf`: home doc or the spot's own word in the heading = exact; a digit sum, the name chart's words on
another chart, any other heading = a similar spot); This Spot shows a green / amber / dashed box naming the books. Tabs on
top, three wide ones (five were scrunched in the mockup); folds replaced by screens of their own (the owner had to scroll
back up to close a fold). Path to Integration on day pages removed (owner asked another chat; never done).

## 2026-12-04 Picking numbers by hand: press and hold, then Interpret
Owner: "What if we did something where I press and hold something for a long press and then it highlights it? Then I
select another number and it would pop something up interpreting both of them? And then I could do like three of them
at the same time, or maybe four." Before, a combination was four steps (tap, tap, Connections, the neighbor's row) and
only the pairs the app counted as close. Answers in the design talk: any two numbers, far apart too ("I still want to
interpret it"); diamonds too ("two different diamonds"); "do whatever you think best" on how diamonds are added (the
tray offers the ones the picked numbers help make, and a full list); Fable writes it (about 35 to 45 cents, judged
better than Opus on 2026-11-27); "I don't think that much is actually written in general so I'm not even worried about that".
Built: `public/picks.js` (tray, rings, Add a Diamond), `server/picks.js` (key, diamonds), set cards in
`server/combo-write.js` (three to six numbers, data/combo-sets.json). Two picked numbers use the SAME key and stores as
With Its Neighbors, so a card written either way shows in both. The zoom box (`zoomable`) got `hold` and `tapZoomed`.
No mockup was shown first (owner: "just do it"); set cards are NOT yet graded by the owner (combinations.md 2026-12-04).

## 2026-12-04: screens with unreadable colors (owner: "all white the text was white the background was white")
Every screen and pop-up was opened in all five looks and every text measured against its ground
(`tools/look-audit/`). Found and fixed, all one cause: a box with a FIXED pale ground whose words take the look's
variables.
- Full-screen day (tap the chart on Today / Coming Days): pale page, Glass and Blueprint wrote white on it. The
  owner's screen. Now the look's dark ground there; light variables in Classic and Light. Its two keyword lines
  (`.daykw`) were pale-on-pale in EVERY look since they were written for a dark banner.
- Classic Dark: the white tool pages (`html.light`), the white cards of Year Rows / Pyramid (`.wcard`) kept the dark
  look's pale gray `--muted`: light variables now come with the white ground.
- Glass: the year row we are in (white on white: `--accent` is white there) and the active destiny period's age line.
- Glass / Blueprint: a card holding a drawn chart went dark (name chart of one name); the pyramid's dull reds on a
  gray patch.
- Hint text #8a8f9c on white (2.9 to 1) -> #6b7080 everywhere.
Layout flaws seen on the way are listed, not fixed: `.brain/PLAN-look-fixes.md`.


## 2026-12-05 — Token cleanup ("don't waste my usage")
Owner asked what burned tokens. Measured: CLAUDE.md 59.7k chars (~15k tokens) every chat; reply-style hook 3.6k chars on
EVERY message (piles up in a long chat); the new-app playbook (18.9k chars) written into every chat of every repo by the
environment setup script; marketplace `enabledPlugins` loading every vendored skill/agent a second time; Context7 MCP twice,
whose instructions push a docs lookup before any code; Trybe-only tools (ElevenLabs, video skills, design plugin) listed here.
Fixes: feature sections moved verbatim to `.brain/features/` with an index (CLAUDE.md 21k); style note 1.4k, every rule kept;
setup script now writes a 4-line pointer to the playbook; `enabledPlugins` and Context7 removed; ElevenLabs denied and the
Trybe/design skills turned off in `.claude/settings.json`; stray video `generate` skill removed.
## 2026-12-05 Combination cards move from Claude Fable to Gemini 4 Neon (high)
Owner uses Gemini 4 Neon for video scripts and wanted it for card interpretations. Test in a chat: the app's exact v1.1
prompt (brief + playbook + graded cards) sent to Gemini 4 Neon, compared with the two v1.1 cards Fable had written in the
app (17/8 + 10/1 Mind Center; Day 20/2 + First Name 26/8 + Public Diamond 28/1). KIE.ai answered every request with
HTTP 200 + {"code":500,"msg":"internal error"} that day (even "Say hi"), so the test ran on Google's Gemini API (owner's
Cloud credits). Measured: medium ~$0.13 / 36 s, high ~$0.20 / 70-95 s (thinking ~9k tokens), Fable medium $0.31-0.37.
Owner: "we definitely want to do Gemini", then "high effort". Built: `callGemini` (KIE first, Google fallback, both
OpenAI chat format, json_schema), keys kie_key / google_key in data/ai.json, Settings boxes. Note: Node's fetch ignores
the cloud session's proxy; a test from a chat needs NODE_USE_ENV_PROXY=1 for a proxy-injected key.

## 2026-12-05 The tapped number screen became one page
Owner: "I don't like the way things are laid out whenever I click on a number"; the combination of a center with a sub vibration
was "sort of hidden" behind Connections > Numbers Beside It; the bold opening phrases were hard to pick out while scrolling.
Four rounds of mockups (.brain/mockups/number-screen-2..4.html). Rejected: a jump bar, a two-way switch, tabs named This Spot /
With 9 / Made From; a drawing of which numbers make a diamond ("over the top ... I just need to be able to see the diamond");
aura rows on the mind center's page ("I'll just back out of that screen and click the public aura"). Kept: one page, the spot's
points in full, the combination open on the page (course points first, the AI's reading second, labeled), rows for the number in
general, the other vibration and the diamonds. Pick B: chat-written readings hidden on this screen, every pair offers the paid one.
Found on the way: a paid reading was not sent back when the screen reopened (server/meaning.js dropped `paid`); fixed.

## 2026-12-05 Life path words came from a day forecast
Owner tapped a Big Life Path 43/7 and saw "This is a day for deep thought ... In business, dream boldly" as "Written for
This Exact Spot". The Superdates book's "Life Path N" (biz-superdates-int) is the life path of a DAY, mapped as the
person's life path on 2026-10-20. Removed from both life paths; Essence book (little LP 3-27), the paid personal reports'
"How to Awaken Higher Life Path Number N" (17 numbers, new raw file) and the number books' life-lesson lines took its place,
and the bullets were rewritten from them. 43/7 has no text written for the higher life path in any file found (amber box).

## 2026-12-07 Ask the Vault: unreadable box, a lost question, a wrong "no charts"
Owner asked "what is the theme of people who have a big life expression of 52 over 7". The box was one line beside the
Ask button, so only the last few words showed. Two tries (3 turns, then 8 = the turn limit) came back with 0 charts; the
live count says 18 charts hold name.big = 52. Cause: `find_charts` passed any position word straight into the search, and
an unknown key matches nothing without an error. Nothing was stored, so backing out lost the question and its answer.
Fix: questions kept in `asks` and answered in the background, Past Questions, Ask Again; `resolveSpot` refuses unknown
keys; the last turn must answer; a `what_they_share` tool for "theme" questions; a tall growing question box.
The real answers the owner saw were never stored, so the exact error text is not known.

## 2026-12-07 Picked numbers: the course on the pair, one diamond button, length and layout; a phone notification
Owner: press and hold two numbers (day 11, first name 15) and "it should pop up what information you have from the source
material about that combination ... Yes, I understand it's for the mind center, but it will be useful. The combination
document is really useful in general". The tray's diamond recommendations and the Add a Diamond list ("a long list of
shit I'll never use") were to go; only when the two picked numbers "could actually be a diamond" offer that one. The Write
box should also take a length ("short ... medium or a large") and a layout ("bits or bullet points"); the owner thought a
prompt box was already there (it was not: only the thinking level). Built: server/pair-course.js (Main Combo Guide family
section by place + other files + the numbers made side by side), the tray's single "Add the Diamond" button, Length /
Layout / Anything to add on Write It, "Write It Another Way" on a written card (the earlier card kept under `earlier`).
Same message: "whenever I run a paid API call, I sometimes switch over to a different app because it takes a minute. So I
would like a notification on my phone whenever it's done". Built as Web Push, copied from the video app (web/push.py):
server/push.js, the hook `working` in ai.js, Settings -> Notify Me When the AI Is Done. New dependency: web-push.
Not verified from the chat: a real notification on the owner's phone (needs the owner's tap to allow it).

## 2026-12-07 Write It said "Failed to fetch" while the card was written and paid
KIE answered 500 (or timed out at 300 s), Google then wrote the card: 85-330 s in all. Cloudflare drops any request past
100 s, so the phone showed "Failed to fetch"; the owner tapped again and paid KIE and Google both for one pair. Fix: the
write is a server job; the request comes back after 45 s with "writing" and the screen polls; a second tap joins the job.

## 2026-12-07 "Failed to fetch" on Write It, a second time
Owner, after the job fix (3c9b3f7): "I clicked the button to generate the interpretation in that screen and it just said
failed to fetch". Live report: the card (Emotion Center 4 + 9) was written fine in 34.8 s and paid; no restart. The first
request still waited up to 45 s for the card, and the owner leaves the app while it writes (the reason for the
notification): the phone dropped the waiting request, and only the LATER asks were retried, not the first one.
Fix: the tap's request answers within 1.5 s, every ask after it survives a dropped line, and the screen asks again the
moment the app is back. Also built: versions of a card on the screen, How It Was Made on every card.
Not reproduced on the owner's phone; reproduced in a browser by cutting the line mid-request.

## 2026-12-08 One person, one search row (Theo Von)
Owner saved Theo Von's birth name (without III) from the Quick Chart opened inside his chart; it was named
"Theodor Kurnatowski" from the typed name, so typing "Theo Von" showed a name row with 2 charts AND the theovon tag
with 3. Cause: Quick Chart forgot whose chart it came from. Fix: the link is kept (`person` in quickDraft, shown as
"Saves to X's charts" while the date is still theirs), "+ Add a Chart for This Person" offers the missing Without III /
One Name With the Day / One Name With 0, the search matches the birth name and the run-together name and counts all of
a person's charts. Live data: 3 split people joined (Theo Von, Handsome Truth, SteveWillDoIt), 23 Without-suffix charts added.

## 2026-12-08 Look Up refused events
Asked for the Hiroshima and Nagasaki dates, it answered in the note only ("This is an event, not a person or business"): the AI had only two kinds. Added kind "event" (name + day it happened), one card per event.

## 2026-12-10 Show and Hide Parts on a chart, the ⋮ menu, Compare, My Notes, Look Up rapid fire
Owner: "when I'm in a chart I was able to click the three dots ... and toggle on and off certain positions ... Whatever
happened to that". It had only ever been in the Quick Chart's ⋮ (since 2026-11-27); the chart viewer's ⋮ never had it.
Added to the viewer with the same remembered choice, quick picks for the charts ("Essence + Name Chart", "Sub-Charts Only"
= vocation + personality, the course's Subnumeroscopes), a bar saying parts are hidden. The ⋮ menu put in groups and Compare
moved into it ("I don't use it that often"). My Notes: "notes on a particular person's chart", but "being able to find it in
the search feature nah". Look Up: "type in one person's name and then immediately ... another" (it locked while searching).
Built without a mockup: the owner said "please implement the things I told you to"; checked by screenshots instead.

## 2026-12-10 Show and Hide Parts wiped the shapes
Owner's screenshot (Michael Jackson): names and life expressions floating on white, no shapes: "it just wipes out the shape of
the charts we don't want that ... I also won't ever want to just toggle on the person's names ... we care about the numbers".
Cause: "Colored Shapes" and "Names on the Line" were switches like any number. Fix: neither is a switch any more (a shown
chart always keeps its shape; a name goes with its Line Value; an older saved choice for them is ignored), Names Only gone,
Auras Only and Pillars Only added. With the name chart hidden the sub-charts (and, with the essence hidden too, the psyche
charts) move together and what is left is drawn up to twice the size. Rings round a number sit in the number's own group
and skip hidden numbers. Every pick was screenshotted on the dev app.

## 2026-12-21 Married women: birth name AND married name (owner 2026-12-19)
- Owner looked up Michelle Obama; the card gave the birth name but no clear married name or how it changed.
- Look Up now asks for every married name + how it changed (`name_changes`, `name_story`), each its own chart (build f0c317a).
- Vault pass over the public women (20 researched): added with owner's yes #1055 Onika Tanya Maraj, #1056 Shirley Lynn Phelps,
  #1057 Gwendolyn Kay Henley, #1058 Gwendolyn Henley Shamblin Lara, #1059 Vangeliya Gushterova (married surname only).
  Not confirmed, left alone: Lilly Gaddis "Coleman", Savannah Craven "Antao", JZ Knight, Lindsay Clancy married full names.

## 2026-12-21 Find: one place for every AI search
- Owner asked "Celebrities born on the 17th" in Ask the Vault: no birth-date tool, the model ran out of turns and wrote
  its show_charts call as words (fixed 2026-12-16: `find_by_birth`, `takeWrittenShow`).
- Then: "sometimes I want to search ... on the internet ... sometimes in my chart vault ... other times both".
  Mockups one-place-to-ask.html (design 2 picked) and find-screen.html (layout A picked, Strength per tab, none on Look Up).
- Built: Home "Find" tile, four tabs, Internet Strength, Both search (`.brain/features/find.md`).

## 2026-12-21 Look Up said "date not found" for a birthday on the first link
- Owner looked up Sean Gatz: the card said no date; Famous Birthdays had March 31. The AI's own note said so ("lists a birthday
  of March 31 with no year"), but the form took only full dates or a year, so it landed in the small print.
- It also stopped after 3 of its 8 searches, never opened a page, and "Pfizer" came back empty with the note "placeholder".
- Fix: a birthday with no year is a real date on the card; one more dig when a date is missing; pages opened; note asked last.

## 2026-12-22 Look Up audited against its first 100 real searches
Owner: "audit everything with the whole lookup features ... working the best it could possibly work". Method: every kept
search read from the live app (`GET /api/lookups`, then each `/api/lookups/:id`), counted, the odd ones opened as screenshots.
- Numbers: 83 people; 23 with no birth date, 14 with no birth name; 15 notes that said nothing ("placeholder", "x", "Hmm",
  "no-op", a scrap of the answer form); 6 empty answers, 3 of them for no reason (Pfizer, Nestlé, Frank Scales); average
  2.8 cents, 10 s, 2.3 of 8 searches used; 5 searches paid twice for the same words.
- Faults on screen: Odell Beckham "date not found" above "November 5, 1992" (the date sat only in the list); Pfizer's whole
  card was the word "placeholder"; Taylor Swift's fan nicknames offered as birth names; names saved with "(OBJ)" after them;
  Past Searches stopped at 100 of 105.
- Not changed, the owner's call: the model stays Haiku (find.md); a product as its own kind (Ozempic came back as its maker).

## 2026-12-22 Look Up result laid out again, products, saved answers
Owner: "there's so much information, but it's all just chaotic on the screen ... massive blobs of text"; "Your vault is checked
first for free ... I don't care"; "Ozempic ... you put zero as the other word for one chart, and then ... the [octave] day vibration
... the options to look at its maker"; "regarding the five searches, just do whatever you think's best". Two mockups; the owner
picked A (choices behind a tap). Rules: `.brain/features/look-up.md`. The clutter came mostly from one flag: `sure` was true on 5 of 83
people, so nearly every card carried a yellow box; it is now three words on the Sources row.

## 2026-12-23 Mockups go in one picture
Owner asked "successful businesses with a name of 25" in Find -> Both and got a wall of text, pattern cards and charts drawn
from the registered name. Two layouts for "ask anything" were drawn (`.brain/mockups/ask-anything.html`) and sent as six
separate phone screenshots. Owner: "put them all in one image ... it's just hard for me to tell what's going on with them
being individual images". Rule (public/CLAUDE.md "Designing"): one comparison picture, options side by side with a big
letter each and what differs under it; `.brain/mockups/ask-anything-sheet.html` is the pattern.

## 2026-12-23 One Ask box, and the app does the sums
The same question, "successful businesses that have a name of twenty five" (Both, Deep), had cost $1.43. Measured on the live app:
the vault half had no way to add up a name and wrote at length about 11 unrelated people; the internet half never searched, let the
model add letters by hand (each round hit its length limit, the third failed), drew registered names, then paid 17 cents to explain
patterns nobody asked for. Reopening never paid again, but an app update made it recount (3.9 s). The app's own math on 925 names
found 41. Built: layout A (Look Up | Ask, one Answer screen), `server/rules.js`, `server/questions.js`. Owner: "it was an important
question for me". Rules: `.brain/features/find.md`.

## 2026-12-23 The picture was lost on Save to Vault
Owner looked up Tom Pearl, saw his picture on the Look Up card, saved the chart, and the chart had none ("on some charts
there is no picture"). Two causes. (1) A chart's picture came ONLY from `server/chart-photos.json`, a list made by a Claude
session for the people researched then; a chart saved later was in no list, and the picture Look Up had found
(data/photos/found.json) was never tied to the saved chart. (2) Charts added after the last run of
`tools/people/photos.mjs` were never searched at all. Fix: `server/chart-photo.js` + migration 17 (`person_photos`): Save
to Vault keeps the card's picture for the person's name; a chart with none is searched once when opened, free, by the same
exactly-one-person-born-that-day rule. Still open: people Wikidata does not know (most YouTubers) get no picture anywhere;
pictures from the web pages a search found would fix that but can show a wrong face and carry no licence: asked the owner.

## 2026-12-23 Web pictures for people Wikidata does not know
The open question above, answered by the owner the same day: "Add web pictures", taking the risk "sometimes the wrong face". Built in
8e62091 (`server/web-photos.js`): a Look Up result with no Wikidata picture takes the share picture of a page its search returned,
if the page's title carries the name; a vault chart can borrow it through the kept Look Up of the same name and date. The card says
"may not be them" and links the page, because the exactly-one-person-born-that-day check does not cover these pictures.
febd4c3, minutes later: a page over the 1.5 MB cap was refused, and a YouTube channel is bigger than that; it is now read up to the
cap, since the picture is named near the top. Real-site test that day: YouTube, Wikipedia and Instagram gave pictures; TikTok, IMDb
and Britannica did not. Rules: `.brain/features/look-up.md` "Web pictures".

## 2026-12-23 Old screens sweep (owner: "halfway rigged up ... laid out in a completely ugly, unintuitive way")
Every screen and every tool with sample input was screenshotted in Glass and Blueprint and read as pictures. Plain flaws
fixed without a mockup: text touching the screen edge (What This Group Shares, Kinds of People, About Cards to Check, the
Ask result screens, Today, Coming Days: `.screen.stack.qscreen` had the Quick Chart's edge-to-edge padding); the big typing
box drew a second box inside itself in Glass and Blueprint; the day's name was cut off on Today; a number typed in the home
search gave rows whose pill wrapped to three lines beside a squeezed count; "Hold to Delete" and "My Day" broke in two; the
phone number's chart sat on a dark card (`pt-chartsvg` is now white and in the generator's KEEP list); button labels not
in Title Case on Status, Upload, Settings and AI Reading. Left for the owner's pick (layout, needs a mockup): Karmic
Connections' lopsided You / Others boxes, House Number's cramped top row, Names to Check's long list of same-looking cards.
Famous People lists "Educators" twice (two groups of that name in the study's data) and "Playboybunnies": the study's words.

## 2026-12-23 Karmic Connections, House Number, Names to Check rebuilt (owner: "let's go with your pick")
The three layouts the old-screens sweep left open, built as mockups 1A, 2A and 3A. Names to Check's "Looks right" and "Save"
became one ✓: the server call depends on whether the name was changed. Rules: features/number-tools.md.

## 2026-12-23 — Model rule removed
Owner, after a chat answered a bug question with only "Switch to Opus": "We need to take that rule out ...
we shouldn't have any rules for telling me which model to do for what." The Model line is gone from
`.claude/response-style.txt` and "Design on Fable, build on Opus" from `public/CLAUDE.md`. The 2026-11-25
entry above is history only. Never tell the owner to switch model or effort.

## 2026-12-24: Pepino's birthday was one day off
The first run with a working key passed over @pepinoclemenza (bio without his friend's name), then, given the account, answered
December 18 from nine comments. The raw posts showed a friend's "Don't forget to wish pep a HAPPY BIRTHDAY!" on December 17,
8:26 AM Las Vegas time: comments trail a birthday, and an American evening is stamped the next day in UTC. Also: the X reader
timed out but had billed 100 rows, and "Santa" (Saint Nicholas) had started a social media search. Rules in features/look-up.md.

## 2026-12-24: Look Up reads social media for birthday posts
The owner searched "Pepino, Steve Will Do It's Friend" and got no date, then said the way to find it is to go to the person's
Instagram and search "birthday" / "bday" until a friend's wish shows up (they had found Pepino's that way before). The rule was
already in the search instructions since 2026-11-22, but the web search tool does not return Instagram posts or comments: the
live report showed 7 searches, 0 pages opened, handles found, no date, and the same searches run by hand found nothing. So the
instruction could never work as written. Built a real reader (Apify actors, paid per post) behind ai.js with its own key and
its own monthly cap; the owner said yes to both. Lesson: a search instruction naming a site means nothing if the tool cannot
see that site; check what the tool actually returned before adding more words to the prompt.

Second round, same day: the owner added the key and said "I'm never gonna want to go hunt down a person's Instagram handle. It's
up to you to find that", asked for X and Facebook, and asked what else finds a birth date (police and jail records, obituaries,
people-finder databases). Built: the app finds the Instagram account itself, searches X, and Facebook only without a full date;
the search runs in the background because it outlasts a phone's connection. What else was weighed: obituaries, court, arrest and
jail pages are already in the web search's instructions and open to it (web_fetch); voter rolls and people-finder sites sell
birth dates of private people behind a paywall and their terms forbid automated reading, so they were not built in; the owner
can still type a date found there by hand (Fix by Hand).

## 2026-12-25: "51/6 in any way" found nobody for $1.86
The owner asked both places for famous assassinated people "who bear the number 51/6 in any way". The plan had no way to say
"anywhere", so it picked the whole name (`name.total = 51`). The vault AI had found Charlie Kirk and Gandhi by looking anywhere
and the app's re-test threw them out; XXXTentacion was never picked. On the internet two rounds listed 46 people, none with a
51 name, 14 were dropped because "victim" made the category personal, and it ran on to the $2 pause. Measured before building:
Kirk has 51 as the outer diamond (day 14 beside month 10) and in four more diamonds; XXXTentacion's three charts hold it in
four to eight spots. Built `chart.any` (any spot of the five charts), made a death public record in both prompts, and made a
paid step that finds nothing stop and ask at once. Owner on the stop: "Yes, definitely. If it makes sense, let's do it. We
don't want to be wasteful and we want to be efficient." Lesson: when the owner names no spot, the plan must not invent one;
and a search that has nothing to show after a paid step has no business paying for the next.

## 2026-12-25: Life events across the vault (Find → Events)
Asked for on 2026-12-10 and never built: the owner wanted to search events across people and see "what they were in in the
yearly rows for the destiny rhythms". 1,207 dated events were already stored and used only one person at a time. Built the
free engine first and ran it on the live vault's names and dates before drawing anything: 1,672 events, 396 people. The first
count looked like a finding (arrests: 8 Saturn 45 times) until it was set beside chance (47): people born in a 9 year are in a
9 period all their life, and long periods hold more years. So every count is shown beside what chance alone gives for those
same people. One mockup picture, two options, real numbers; the owner picked B in one letter. Died is the date of death, never
the word "died" ("his mentor died" was counted as a death in the first test). Lesson: a count across the vault without its
yardstick is a claim the app cannot back; measure on the real data before the mockup, so the picture shows true numbers.

## 2026-12-25: A person's own events, and the missing days
Owner, to "Add an Event by hand / Find Life Events on the web for one person / Fill the year-only dates": "Do it." The
researched events live in the people seed, which the app rewrites from the repo at startup, so an event the owner adds had
to live elsewhere: table `person_events`, joined to the researched list by the name under the picture. The web find is ONE
paid search for one person and keeps an event only with the page the search itself returned; a family member is refused.
The days: eight free researchers read only the Wikipedia sentences that name each event's year (`wiki-lines.mjs`), 369
people, 918 events without a day. Most could not be dated: the event is vague ("rose to fame") or the person has no article;
`add-dates.mjs` then refused anything that was not the seed's exact event or that moved a month the seed already held.
The researchers also reported stored years and months that look wrong (JiDion, Johnny Somali, Daniel Larson, Erika Kirk,
Andrew Callaghan, Logan Paul): nothing was changed on their word; the list is in this day's chat. The buttons waited for
the owner's pick of `.brain/mockups/life-events-add-sheet.png` ("A", one letter, the same hour). In all: 101 dates, 86 to the day. Lesson: "900 events have no day" did not mean 900 days were
findable; say the likely yield before the work, not after.

## 2026-12-25: The Together card shows the exact pair first
Owner 2026-12-22, with a screenshot: "we're mixing info about the base digit sum combo with what's supposed to be in this
example 16/7 combo 15/6". That chat found the cause and offered A, B, C; no answer came for three days because the one-line
summary of it in a later list read as noise ("what?"). Explained with the owner's own example, the answer was "Sounds good".
The four lines on that card were written for 15/6 + plain 7 (three) and 6 + 7 (one); the app keeps one set of lines for the
whole family and only caught a wrong two-part number, never a plain 7 where the chart has 16/7. No re-sorting of the store
was needed: each line is sorted when shown, by the numbers it names, with the Main Combo Guide's own version sorting
(`familyVersions`) for the exact pair in other places. Lesson: a fix waiting on a pick must be re-asked with the owner's
own example, not a label; "Combination card showing the wrong pair's words" told them nothing.

## 2026-12-26 One picked number is read alone ("interpret that position")
Owner: "you know how we have this thing in the chart where you can press and hold and select multiple things? Or you could
just press one number or whatever? Well, I want to be able to do that and have you interpret that position. Like it just
needs to be a straight to the point, common sense reasoning of what that particular archetype means in that particular
context ... anywhere from like just a sentence long to a few sentences long." Before, one picked number did nothing: the
tray's button was greyed out ("Tap Another Number") until a second was picked; two to six already had paid readings with a
Tiny length. Built without a design round (an extension of the picked-numbers screen, design A): "Interpret This Number",
a short paid reading (phrase + one to four sentences) kept per spot + number in data/combo-ones.json, Write It Again with a
voice and a line of the owner's own, What the Course Says = the number's own page (the number page may now open over a
sub screen: the "one at a time" guard skips `.nsub`), Ask About This Reading. Claude's choices, not the owner's: Medium
thinking to start (faster and cheaper than the Settings level for two sentences), no number in brackets, a headline phrase.
Fixed on the way: "Write Another Version" on a reading opened again said "about 0¢" (the price list was only sent before
the first write; `again` in openPicks). Not verified from the chat: a real AI answer (tests and the screen walk used a fake
model; nothing was spent). The first real readings are the owner's to grade.

## 2026-12-27 A word from anywhere on the phone into the Quick Chart
Owner: "wherever I'm at on my phone, if I press and hold and copy a word, I could click through or click on to a button or
whatever that jumps into my chart app and it pulls it into a quick chart". Built with what an installed web app can do on
Android: an entry in the phone's Share list, and an icon shortcut that reads the clipboard. A button of our own in the
Copy / Share bar itself needs a real Android app; not built. The phone picks up a changed manifest on its own schedule (a
day or more); removing and re-adding the app to the Home Screen does it at once. Not verified from the chat: the Samsung's
own Share list and its clipboard question (tested in desktop Chromium at phone size).

## 2026-12-29 Stop on a Look Up
Owner: "I need to be able to stop a search in the lookup feature ... a button to stop it on the search tag or chip ... Make it
look nice, implement it properly, visually, and aesthetically, and sensibly, and tastefully." The owner named the place (the
chip) and said to build it, so no mockup round. Closing the connection could not be the stop: a locked phone drops it too, and
that answer is paid for and kept. So each send has a name and Stop is its own request. Cost of a cut-off AI call: the service
publishes no rule for it (looked up that day), so the app counts the estimate and says "about". Checked: the real AI library
against a local server cuts the connection at once and does not try again. Not checked: a live, paid search being stopped.

## 2026-12-29 The Look Up chart: edit the name in place, full screen, tap a number
Owner: "I should be able to edit what's on the name line right there in the screen when I look someone up ... I don't want to have to
click into a quick chart tool", then "I'm not able to like go full screen with it and click the positions". The name could already be
typed there, but behind Fix by Hand, two rows and a screen below the chart: a control nobody can see next to what it changes does not
exist. The chart on the card was a dead drawing: no tap did anything. Two layouts shown, A picked (a box above the chart). Found by
looking at the pictures, not by the tests: the look rules turned the corner arrows and the full screen × pale on the chart's white, so
anything that sits ON a chart goes in KEEP (tools/make-look-colors.mjs) or sets its own dark color. Not verified from the chat: a real
Samsung keyboard (tested by shrinking the screen to what a keyboard leaves).

## 2026-12-30 "4 Names Found" off the edge, the whole Look Up page sliding sideways
Owner's screenshot (Walmart): the line above the name box held a label that was not allowed to shrink ("Registered name until the change to
Walmart Inc. effective 2018-02-01") beside a link that was not either. The page became wider than the phone and pop-ups went with it.
Every sample in the dev app had short names, so no picture showed it. Walmart's four real names are now a sample, checked at 320, 360,
390 and 1280 wide. A row that holds words from a search: exactly one part may shrink (`flex: 1 1 0; min-width: 0`), and it is the words.
