# Chart Vault – notes for Claude sessions

The user is not a programmer and works from a phone, often by voice-to-text.
Give them numbered steps in plain words and say what they will see. Never ask
them to read code or run a command. The reply style is injected on every
message from `.claude/response-style.txt` (hook in `.claude/settings.json`).
Who they are: `.brain/USER.md`. Why a rule exists: grep `.brain/HISTORY.md`.

## Commands
- `npm run verify` before saying done (every test + syntax, spends nothing) · `npm test` tests only
- `node tools/dev-app.mjs` throwaway app with fake charts on 127.0.0.1:3399 (password `dev`)
- `node tools/report.mjs short|full|screens <dir>` reads the LIVE app (needs LIVE_APP_TOKEN)

## Deploy
- Production follows the `main` branch. Push with `git push origin <branch>:main`,
  then check with `git fetch origin main && git rev-parse origin/main`.
- The VPS pulls every minute via cron (`deploy/autodeploy.sh`, installed as
  /root/chart-vault-autodeploy.sh), runs `npm ci`, restarts `chart-vault.service`.
  Waits while `/api/health` says `busy` (10 min max) or does not answer (5 min).
  `test/autodeploy.test.js` drives every decision; change both together.
- A friend's EMPTY copy (owner 2026-12-04): `bash /root/chart-vault/deploy/install-copy.sh <name>` makes
  /root/chart-vault-<name> (own code, data, password, port 8091+, service, cron line; memory capped 700M).
- Status screen and `GET /api/deploy-guard` say whether the installed copy is
  `current` / `stale` / `missing` and when it last ran.
- Live at https://charts.tiktok-automation.com (Cloudflare Tunnel → 127.0.0.1:8090).
  Down = Cloudflare 502. See SETUP.md. No GitHub Actions. Outside calls: the AI (server/ai.js), Wikidata (free), Commons photos (server/photos.js, lookup-photos.js; free), the share picture of pages a Look Up returned (server/web-photos.js; free) and the phone's push service (server/push.js, free).
- A reply that changed code ends with `Build: <short commit>`; the phone shows
  "Updated to build <commit>, tap to reload" within 15 s of the deploy.

## Numerology knowledge (the Hub: read it BEFORE any work about charts, positions, numbers or tags)
- The owner's Google Drive folder "Hub" is the whole system: the five charts, every
  position's name and formula, every number's meaning. The owner calls it the golden
  grail. Start with `.brain/numerology/README.md` (index, Drive ids, how to open the
  Hub from a cloud session). Never guess a position name, a formula or a meaning the
  Hub defines; never ask the owner for one before reading it. A chat that built or
  labelled anything about charts without reading the Hub got it wrong (HISTORY 2026-10-15).
- Second source folder (owner's rule 2026-10-16): Drive folder "Business PDF's"
  (id 1icGqT828pD6Rxkk5j8jbSiBBDjr6vQaW): business numerology, product numeroscopes, Your Business
  and Brand, Marketing Numerology, the two Superdates books (Success Codes & Superdates, Superdates
  Cosmic Calendar: the day-by-day interpretations), the numbers 1-99 for business, transcripts.
  Anything in the app about prices, business, brands, day forecasts or coming days must take its
  words from there; the index is `.brain/numerology/README.md` "Business PDF's".
- Start of every session: `git fetch origin main` and merge it into the branch
  before planning. A stale checkout hid all of this from one chat for an hour.
- The course rules for the charts live in `.brain/numerology/` (start with its
  README). Read `chart-construction.md` before touching `public/numeroscope.js`
  or the Quick chart screen. The owner's Google Drive folder "Hub" is readable
  from a cloud session with the Drive connector; ids are in that README.
- Words about two numbers together (owner 2026-11-26, "train you ... to interpret combinations"): read
  `.brain/numerology/combinations.md` first; every correction the owner gives goes into it, dated, in their words. A whole chart: `whole-chart.md` beside it.
- Tag codes ("19fn") are decoded in `.brain/numerology/tag-codes.md` and
  spelled out on screen by `public/tag-codes.js`; the stored tag never changes.
- Number colors are the paid tool's OWN tables, read off its live page script
  (`tools/color-study/paid/`: fetch.mjs signs in with `NUMPRO_USER` / `NUMPRO_PASSWORD`
  from the environment, never the repo or the chat; the members' form is
  numpromember.com/login/, not wp-login; gen.mjs writes `public/number-colors.js`).
  The rules switch tables by the number of words in the name; `lookup(slot, text, words)`.
  Never hand-edit the table or guess a color: re-run fetch + gen. Exact positions still
  come from the screenshot study (`.brain/numerology/number-colors.md`, `tools/color-study/`).
- The course books can be READ AS PICTURES: find the page by text search, render only that page
  (`.brain/numerology/README.md` "Reading PDFs"). The paid tool's real screens are the "TOOL:" boxes
  in the books; the website's images are marketing art. Never print a whole book; never ask the owner
  for a screenshot of something a book shows. Each feature of the paid tool, built or not, and where
  its rules were read: `.brain/numerology/software-tools.md`. Keep it current when adding a tool.
- A layout complaint comes with a paid-tool screenshot: run
  `tools/color-study/layout/` (compare.py) against it and change only what it
  measures as off. The numbers it prints beat anyone's eye.

## Rules that must hold
- Drawn charts (owner's ask 2026-10-17): a chart whose name and date are known is drawn by the app
  (`drawnChart`, the Quick Chart drawing) on the grid, in the viewer and in Compare; the screenshot
  stays one tap away ("Screenshot" in the viewer's top bar) and is never deleted. Charts without a
  name and date still show the screenshot: Settings -> "Charts Still Showing the Screenshot"
  (`#/?drawn=0`). Emptied 2026-11-27 (owner deleted all 24; restorable in Deleted Charts). Remind only if it fills again.
- Charts stay on WHITE in every look (owner 2026-12-07: dropped the see-through idea, "I decided against"); never remind about it.
- A name typed as ONE word + a number ("Asmondgold 11", "6ix9ine 17", "N3on 0", "Google 13") is ON PURPOSE (owner 2026-11-25):
  the owner's way of studying one name with a birth date; 0 is another way. Never flag it as a typo or "fix" it.
- Birth name vs known name (owner 2026-11-25, Freud: born Sigismund Schlomo): the birth-name chart stays; the known
  name gets its own chart with the same name under the picture and the same name tags. A ONE-word known name gets
  two: "MrBeast 16" (the day's digit sum + 9: the 7th -> 16) and "MrBeast 0". The sheet's Overview lists them all as
  "Charts of This Person" (`GET /api/images/:id/charts`, same `images.title`), each labeled Birth Name / Known As /
  One Name With the Day / One Name With 0 (`chartKind` in app.js).
  One person = one name under the picture, on EVERY chart of theirs (owner 2026-12-08, Theo Von split in two): the search
  lists them once (also found by the birth name or the name run together). "+ Add a Chart for This Person" (Overview) and a
  Quick Chart opened from their chart (`person` in quickDraft, `&person=` on save) add a chart with that name and their tags.
  A Jr/Sr/II/III name also gets a chart without it ("Without III").
  A family word under the picture (Mom, Dad, Me) is a LABEL, never a known name: no chart is ever made from it
  (owner 2026-11-27: "Mom 18" made by the 2026-11-26 batch). Known-name charts only for a public stage or pen name.
- The chart sheet is TABBED (owner's design 1, 2026-11-26; design A 2026-12-07): header, Pyramid / Year Rows / Similar / More, then
  Overview / Insights / Ask AI. Insights (`insights` in reading.js) = Most Often boxes, Key Combinations (archetype lines
  saying their positions + numbers; tap = the combination card, `Picks.openSet`), Watch Out rows (tap = the number's page),
  Centers bar, How Rare folded. Overview has no Position and Number Tags, File Details or research footer (owner: never used). More = Quick Chart, Google, Share, Screenshot, Edit Name and Date (the
  one edit form: name under the picture + typed name + date). Design rules: `public/CLAUDE.md` "Designing".
- Chart viewer ⋮ (owner 2026-12-10): groups This Chart (Show and Hide Parts, Screenshot, Share) / Open / Compare (moved off
  the top bar) / Delete. Show and Hide Parts = the Quick Chart's sheet and saved choice (`quickShow`), with a "Some parts
  hidden" bar + Show All; shapes and names are never switches (a shown chart keeps its shape). My Notes (Overview, under the charts): one note per person (`server/notes.js`), never searchable.
- Never lose or mix up a chart or a tag. Filename = identity. Tags are kept
  exactly as written, never renamed or "fixed". How a tag READS is separate:
  `server/tagnames.js` splits run-together names ("alexjones" → "Alex Jones");
  every tag row the API sends carries `display`, `/api/tags/names` lists them
  all, and the screen goes through `pretty()`. A wrong split reads worse than
  none, so the splitter prefers leaving a name whole; fix a bad one in FIXED.
- Who a chart is = `images.title` (server/titles.js), the label under the thumbnail
  and the viewer's title; never a tag. First + last, or the stage name, or
  "Name · Group"; no middle names. Seed `server/chart-titles.json` fills blanks at
  startup, never over an owner edit; guesses carry `check` and show in Settings →
  "Names to check". Search box: "Everyone named X" = word-start match on the name.
- Re-importing a tag file must only add. Tags removed in the app stay removed
  (`removed_tags`). Tags added in the app survive imports. A chart deleted in the app
  (`server/trash.js`, viewer ⋮ → Delete This Chart, hold to confirm) keeps its picture in
  `data/trash/` and its whole record in `deleted_images`; imports skip its filename; Settings →
  Deleted Charts puts it back. Possible Duplicates (same picture or same name and date) are only
  listed, never deleted by the app; "Keep Them All" hides a group (`duplicates_kept`).
- Paid AI calls go through ONE door, `server/ai.js` (`callModel`, and `callGemini` for combination cards: Gemini 4 Neon
  on high, KIE first, Google's Gemini API when KIE fails, owner 2026-12-05): key, monthly cap and spend in
  `data/ai.json`, every call recorded and in the snapshot, `canSpend` refuses at the cap. The social media reader
  (Apify, `callReader`, own key + own cap `canRead`, owner 2026-12-24; server/social.js) goes through it too. No other
  outside or paid call anywhere. No user accounts; one shared password (WEB_TOKEN).
  No WEB_TOKEN = nobody gets in (503), never everyone. Sign-in link: `/?t=<password>`.
- Phone notification when a paid call is done (owner 2026-12-07; `server/push.js`, the video app's shape): every paid call
  passes `working` in ai.js; a stretch of 8 s or more is told once when it goes quiet; the phone asks on Settings -> Notify Me
  When the AI Is Done; not shown while the app is on screen (sw.js). data/push.json holds the key pair: deleting it unsubscribes every phone.
- Runtime files (data/, backups/, .env, the real UserTag.backup) stay out of git.
  `test/repo.test.js` fails if a file is both ignored and tracked.
- A course book's passage says its book and page (`<!-- page N -->` marks in knowledge/raw,
  `knowledge/books.json`). Keep the marks when editing a raw file; a re-export is re-aligned,
  never retyped (knowledge/README "Page numbers"). A hand-written point from a lecture is cited
  by the minute it was said (`cites: { book, at }`, the lecture named in books.json `lectures`).
- Schema changes: add a numbered entry at the end of `MIGRATIONS` in server/db.js.
  Never edit a shipped one. Imports and uploads record the build that made them.
- Error answers (status ≥ 400) are never cached; the app shell is versioned by commit.

## Feature rules (read the file BEFORE touching that feature)
Each built feature's rules live in `.brain/features/`, verbatim, owner's rules with full force.
Touching a feature, its files or its screen: read its file first. Unsure which: `grep -ril <word> .brain/features`.
- `search-by-position.md`: Search by Position screen + results, conditions, combos, thumbnail rings, Similar Charts, Whole Name Pyramid, Quick Chart draft (server/positions.js, public/positionmap.js, server/similar.js)
- `home-and-group.md`: Home tile order, Back-after-a-while, What This Group Shares (server/group.js)
- `number-tools.md`: Today, Coming Days, Number Fun, Price Tool, Find a Date, Plan With Year Rows, Famous People, Share Picture, House/Phone/Words, My Chart (public/tools.js, public/numbertools.js)
- `reading-and-ask.md`: facts.js, knowledge/, AI Reading, the vault half of Ask (server/reading.js, server/ask.js, public/reading.js)
- `find.md`: the Find tile: tabs Look Up / Ask, the Answer screen, a number in the question added up by the app, saved answers never re-paid (public/find.js, server/questions.js, server/rules.js)
- `life-events.md`: Find → Events: life events across the vault, each with its destiny period and year row, Patterns beside chance (server/events.js)
- `look-up.md`: Look Up Someone, businesses, same-name people, Past Searches, Stop (server/lookup.js, public/lookup.js)
- `research-a-group.md`: the internet half of Ask (was Research a Group): rounds, themes, Wikidata, yardstick, Solid/Lean, combinations, people facts, photos, Kinds of People (server/research.js, insight.js, baseline.js, people.js, photos.js)
- `archetypes.md`: Archetype lines and the Archetype Words tool (server/archetypes.js, archetype-words.js)
- `number-meaning.md`: Tap-a-number page: layout, psyche reports, neighbors + combination cards, Write It, hand picks, spend by kind, sub diamond, course words ranking, Ask About This (server/meaning.js, public/meaning.js, combo-*.js, picks.js)

## Dev
- `npm run verify` before saying done: syntax of every file + all tests. Spends nothing.
- `npm test` runs test/*.test.js (node:test). Put the real UserTag.backup at
  data/UserTag.backup to also run the real-file test; it is git-ignored.
- Quick chart math: `public/numeroscope.js`, rules in `.brain/numerology/`.
  Year rows and day vibrations too (`yearly-rows.md`): every formula is proven
  on the course's JFK 1963 and Nixon 1972 cases; keep those tests green.
  Year Rows popup "Any Date" (owner 2026-12-04, was "On a Date"): a FOLDED card; a date moves the destiny period and the
  year row (marked Date) and "Open Its Charts" opens that day's drawn charts. No summary of numbers (owner: "I read the charts").
  Day Vibrations is folded too, drawn when opened.
  Tap a number in the rows (owner 2026-11-08, `rowSheet`): Read Down (the two rows above a sum + the sum, 5-1-6 = 51/6)
  and Read Across (number, aura, shadow: main ds beside shadow ds, 8-5-6 = 86/5), each with its number-book name, the
  Forecasting book's words (`Numeroscope.ROW_COMBOS`) and Open buttons (`?number=` / Forecasting chapter). No new words.
  Destiny periods (owner 2026-11-09): the period today is in says "Now"; tap the gold one for the
  Forecasting Book's Balanced / Unbalanced / Lessons of its planet (`public/destiny-words.js`, GENERATED by
  `tools/make-destiny-words.mjs`). The year row we are in is a gold band marked "Now" (Arizona's date).
  Life Events (owner 2026-12-04, "what were they in during that part of the year when that event happened"): a known person's
  events (`events[].date`, "YYYY-MM-DD" or "YYYY-MM", researched by BRIEF.md's third pass) sit at the top of Year Rows from a
  chart, each with its destiny period; a tap goes STRAIGHT to the chart: the period gold, the event's year rows, its row marked
  Event (month-only: that month's rows), a gold card with what, when, age, period and "Charts of <date>" (the drawn day
  charts, `dayFull` in tools.js). The About card's events open the same (`yearRowsFor(img, ev)`). No dots on periods.
  A date is never guessed; an event joining two acts is dated by the first.
  A one-word name is the first name alone. Tap a name on the line for its own
  charts and pyramid (`singleName`); every formula there is screenshot-proven.
- `node tools/dev-app.mjs [port]` runs a THROWAWAY copy with fake charts on
  127.0.0.1:3399 (password `dev`, refuses the live port). Look at it with
  `CHART_VAULT_URL=http://127.0.0.1:3399 LIVE_APP_TOKEN=dev node tools/report.mjs screens <dir>`
  or the chrome-devtools MCP (`.mcp.json`). Screen rules: `public/CLAUDE.md`.
- No build step: public/ is served as is. Bump `version` in package.json for
  user-visible releases.
- Search box shows a person ONCE (owner 2026-11-28): a tag all of whose charts the typed name already finds is hidden;
  a bigger one reads "X's Circle"; a nickname tag shows whose it is; "All YouTubers" etc. = kind + the owner's group tags
  (`FIELD_TAGS` in people.js, used by `whoSql` everywhere). `/api/search/extra`. Tags are never changed.
- One tag per search, never two: picking a tag replaces the search. The search
  box shows the tag's screen name; × goes home. A number typed in the box lists the
  position search first (`positionSpots`) and drops that number's position-code tags.
- Every overlay (sheet, popup, meaning page) goes through `trackOverlay`/`untrackOverlay`: one
  step in the phone's Back history each, so Back closes one thing (owner 2026-10-19). A screen
  change right after an overlay's own Close must go through `go`/`swap` (they wait for the step).
- Destructive taps: `holdButton` / `confirmSheet`, never a second dialog.
- Looks (owner 2026-10-19 light/dark; 2026-11-23 styles to match the icon): Settings -> Look picks Follows the Phone
  (Blueprint Night dark / Light light), Glass on Color, Blueprint Night, Light, Classic Dark, Classic Light (`look` on the
  device; `applyTheme` and index.html set `data-style` + `data-theme`). Each style is a block of `:root` variables at the
  end of app.css plus a `body::before` backdrop; a new color is a variable, never a hex in a rule. Button symbols get a
  line drawing from `LINE_ICONS` (keyed by the symbol, added in `render`); a new symbol needs an entry. Charts stay on
  white in every look. Check a changed screen in every look. Fixed colors in app.css (a #fff card, #303030 text) get
  their dark-look color from a GENERATED section at its end: re-run `node tools/make-look-colors.mjs` after editing
  app.css (`test/looks.test.js` fails otherwise); a box holding a drawn chart goes in its `KEEP` list.
- A box with a FIXED pale ground must bring the light variables with it (the block at `html.day[data-style="classic"]` in app.css),
  or the look's pale text lands on it (owner 2026-12-04, the full-screen day: white on white). After any color change run
  `tools/look-audit/` (screens.mjs, popups.mjs: every screen and pop-up in all five looks, contrast measured). Layout flaws
  waiting for a design: `.brain/PLAN-look-fixes.md`.
- Short screens (owner 2026-10-19): a Coming Days card is date, rating, chart. The chart sheet shows no list of
  position numbers (the drawing does that); repeats are
  "Most Often" boxes, top five, no positions (reading.js); a tap rings every spot with that number on the drawn chart
  (`highlightNumber`, `.n-hl`, the `.vhl` bar with Clear; the viewer hands `showNumber` to `readingUi.section`). The home search never lists position-code tags. Settings has a
  search box: a new Settings row goes in `SETTINGS` with the words a search may use for it.
- The viewer is an overlay over the screen it was opened from, which stays
  drawn under it (`underHash`): closing it never redraws the list, so the list
  keeps its place. It opens bare (tap shows the top bar); drag down and the
  picture comes loose, let go and it flies back into its cell (`zoomable`
  `drag`/`dragEnd`). Keep both when touching the viewer.

## Seeing the live app (do this instead of asking the owner)
Read the live report yourself with the script whenever you need to know what
the app did or is doing; never ask the owner to copy or paste a report or a
screen. Measure, don't guess: screenshot and look, never ask what something
looks like. A diagnostic that is computed and not on a screen does not exist.
- `node tools/report.mjs short` – build, auto-update state, counts, last 20 log lines
- `node tools/report.mjs full` – plus missing files, history, top tags, folders
- `node tools/report.mjs <id or filename>` – one chart in detail
- `node tools/report.mjs screens <dir>` – logs in with Playwright at phone size,
  screenshots every tab into <dir>; then look at the PNGs
- Needs LIVE_APP_TOKEN (the app password) in the cloud environment ("Main").
  Optional CHART_VAULT_URL overrides the address.
  Exit 2 = no token, 3 = refused, 4 = unreachable, 5 = server has no password,
  7 = no browser.
- The data behind it is `GET /api/debug/snapshot` (`?scope=short`, `?id=`),
  password-protected like everything else, plain text, never includes secrets.

## Sibling repos: one shared setup, read them when it helps (owner's rule 2026-10-15)
The owner's other apps are `DrumMarch54/tiktok-shop-pipeline` (the video app;
the playbook `.brain/NEW-APP-PLAYBOOK.md` lives there) and
`DrumMarch54/TikTok-Ebay-Drafter` (the eBay app). All three share one setup:
deploy, login, live report, verify, plugins, reply style, tap counting. For
anything about THAT shared setup, or when the owner points at another app,
read the sibling and copy its shape without being asked. For this app's own
features think for this app: the siblings are other stacks and a copied
feature rarely fits. Never scan them on every change. Read-only: never push
to a sibling from here, never copy secrets. Not in the session: `add_repo`
(owner `DrumMarch54`, repo `<name>`, access `read`), shallow-clone to
`/home/user/<name>`, then `register_repo_root`. The owner never needs to act.

## Tap counting ("What you use most")
Screens count themselves in `route()` (`screen.<name>`); a button that matters
calls `count('<area>.<name>')`. Names and counts only, never what was typed,
never a chart, a tag or a filename; a count never throws and never waits.
Shown on Status, in the snapshot, `GET /api/usage`. A renamed or removed
button changes its name and its `USAGE_LABELS` entry in the same commit.

## Plugins
`superpowers`, `caveman`, `frontend-design`, `playground`, `claude-md-management`
and `pr-review-toolkit` are copied into `.claude/skills|agents|commands`
(why: `.claude/vendor/README.md`), the same set as the other two apps, so they
load in a cloud session whether or not the marketplace does.
Token budget (owner 2026-12-05, "don't waste my usage"): no marketplace `enabledPlugins` (they loaded
every skill twice), no Context7 MCP; this file stays under ~25k chars; a new feature's rules go in
`.brain/features/<feature>.md` with one index line above, never a new section here.

## Working rules
- Diagnose before patching: read the live report first. The VPS's running
  build is the truth over the repo.
- Two failed tries at the same problem: stop and ask, never a third guess.
- Grep before building: tell the owner what already exists. Grep for the name
  of anything you add or delete, in tools/ and test/ too (report.mjs waited
  for a removed tab bar and called a good login refused).
- Can't verify against the live system? Say so plainly.
- Course rule you cannot read (a Drive file too big, a page you cannot see,
  a rule that stays ambiguous): STOP before building on a guess and give the
  owner a ready-to-paste question for NotebookLM, which has the whole course.
  The charts must follow the course exactly; a guess costs more than a question.
- Big change: brainstorm and get the design approved first. A mockup is drawn in Glass on Color and Blueprint Night,
  never white: read `public/CLAUDE.md` "Designing" BEFORE drawing one (owner 2026-12-10).
- A durable lesson = one short rule here (or in the feature's `.brain/features/` file) + the full story in `.brain/HISTORY.md`.
