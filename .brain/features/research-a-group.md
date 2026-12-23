# Research a Group (built 2026-11-23)

SINCE 2026-12-23 this is the internet half of Find -> Ask (`find.md`, read it first; where the two differ, find.md wins): no
screen of its own to ask on, the answer is `#/answer`, the patterns are What These Charts Share and are never explained (paid)
by themselves, Save to Vault is a list to tick, and a number in the question goes through `runFit`.

(Moved verbatim from CLAUDE.md on 2026-12-05 to save tokens. Same force as CLAUDE.md: these are the owner's rules.)

- Home Tools "Research a Group" (`#/research`): the owner says a category ("computer coders", "trans people", "coffee chains").
  `server/research.js`: a JOB on the server (`startResearch`, the phone only watches it): Claude Haiku 5.5 + web search in
  ROUNDS of 30 (`give_group`, each round told who is already found) until a round brings fewer than 5 new ones. It never
  passes $2 (`LIMIT_USD`, owner 2026-11-25; was $1) by itself: status `paused`, "Keep Going" allows another $2 (owner 2026-11-23: "the more data
  the better ... prevent it from racking up a huge bill"). A restart mid-search = `interrupted`, what was found is kept.
  Kept in `research` (migration 11, Past Research, opens free). Screens (`public/research.js`, one route): ask, Who It
  Found (ticks, `?view=who`), results (`?id=`), one person (`&p=`).
- THEMES (owner 2026-11-23, "so many nines in the solar plexus centers ... isn't it obvious?"; the first build missed it):
  group.js counts a number FAMILY (9, 18/9, 27/9: "Any 9", the plain number included) beside each exact number, and
  several finds of one family in one part of a numeroscope (`AREA`: a center = main and sub vibration, sub diamond, its
  diamond) are ONE theme, "Nines in the Name Chart's Emotion Center (Solar Plexus)", shown first whatever its label and
  measured against random groups like every find. The same on a tag's What This Group Shares. Never read finds one by one.
- Nothing is saved to the vault until Save to Vault / Save All. People found online are counted IN the group only
  (`sharesOf` in group.js, `extra`), never among "the others": strangers never shift the yardstick. The vault's own people
  of the same kind join (`vault_kinds` = FIELDS / FLAGS); someone the vault already has is that vault chart.
- Public figures only. A PERSONAL category (gender identity, sexual orientation, health, religion ...; the model's flag OR
  the `PERSONAL` words) lists only people who said it themselves, each with a page the search returned; the rest are
  dropped and counted. A date with no such page stays but is marked Not Checked Online. Never loosen either.
- Growing a group (owner 2026-11-23: "we need a much bigger database ... tie up all the loose ends"): What Next? always
  offers Search Everything (`auto`: the plain search, then angle after angle by itself, until 3 ways in a row find
  nobody new; asks at every $2), One More Plain Search, one angle and Check the Dates (no adding by hand: owner
  2026-11-23, "I'm not going to use that"). A category typed again OPENS the research that holds it (`findResearch`), never a twin. Up to 1,500
  people. An old research (no angles stored) gets every option too: test a new option on research #1's shape.
- What Next? (owner 2026-11-23: "give me a pop-up ... and just give me the options"): when a search stops, a card says
  why and offers every choice with its cost: Search From Another Angle (three the AI suggests each round, or the
  owner's own; `ANGLE:` in the round, `tried` kept), Check the Dates (`checkDates`: every date with no page from the
  search is looked up on one; a corrected one keeps the old in `was`; no page = stays marked), Done. Screen words:
  "Date Not Confirmed" = the AI wrote it from what it already knew, without opening a web page this time.
- A changed name (owner 2026-11-23): the chart and every count use the BIRTH name; `name_now` is a second chart behind the
  "Name Now" chip on the person's page.
- THE RESULTS (owner's interview 2026-11-23): sections "Big Picture", "Combinations", "Specific Spots"; never the words
  expand/collapse on screen. BIG PICTURE = INFLUENCE: each chart's score per number and per family = the weights of
  the positions holding it (`weightOf`: day, month, year, names, life expression 3; life paths, centers, pillar 2;
  the rest 1), quantity adding up ("a mix: the hierarchy, sheer quantity, centers over auras"). Strongly influenced =
  above 7 charts in 10. Said at the most accurate level: "A Strong 4 Influence", or "Specifically 13/4" when one form
  carries it. No digit cards ("numbers with a 1 in them": "way too anal"). Cards are ordered by SIZE (how many more
  charts than usual), solid first. The count is KEPT in the research row (`counted`, migration 12,
  owner 2026-12-01): redone only when who is ticked, a group chart's inputs or the counting code (`COUNT_CODE`) change.
- WHERE PEOPLE COME FROM (owner 2026-11-24: "is there a better way to find the date of birth and names?"): a research
  starts with a PLAN (`makePlan`, Haiku, about a cent: category, WHAT COUNTS, a question only when the words could mean
  two groups, and how Wikidata ties people to it), then WIKIDATA (`server/wikidata.js`, free, no key, the only outside
  call besides server/ai.js; measured: 4,473 YouTubers with a birth date in 12 s), then the paid web rounds only when
  the database gave fewer than 40. A personal category never uses Wikidata (self-stated only). Names from Wikidata say
  where they came from (`name_from`); "Middle Names Not Confirmed" when it held no birth name. What Counts goes into
  every paid round, and Check Who Fits unticks (never deletes) whoever does not fit. A name with no date counts for what
  a name alone makes. Big groups page their lists (150 rows, 60 charts) and use 120 random groups.
- The yardstick matches the group's share of middle names (`baselineFor`): measured on 4,470 YouTubers, a yardstick with
  more middle names than the group made four false Solid name chart cards.
- THE YARDSTICK IS ORDINARY PEOPLE, never the vault (owner 2026-11-24: "the vault's not that big ... and biased, a lot
  of them are bad people"). `server/baseline.js`: 4,000 made-up charts (`BASELINE_SIZE`), birth dates even over
  1940-2005, names from `names.txt.gz`, seeded; plain math, no AI, built once per process (under a second). A group's
  vault charts and people found online are the group; nobody else from the vault counts. Why a yardstick at all
  (measured 2026-11-24): with none, the top numbers were the same for YouTubers, mass shooters and tech people
  (12/3, 9, 15/6), common in everyone by construction. Each card says "N× as common as in ordinary people", and
  inside a level the list is ordered by that.
- SOLID OR LEAN (owner 2026-11-23: "I want the insights to be solid"): every card is measured against 200 RANDOM
  groups of the same size put through the same search (`luck`), and cut in two (`halves`). Solid = see below, AND both
  halves; Strong Lean = under 20 in 100; Lean = under 50, or rarer than 1 in 20 on its own and in both halves,
  labeled "Could Be Chance". Only Solid is grounded; random groups get a Solid card about 1 time in 40. The first
  build called a card clear by its own rarity: 38 of 40 random groups got one. `test/insight.test.js` holds this.
- What the owner SEES must come out of the search (owner 2026-11-23, 141 mass shooters: "13/4 ... some sort of 4
  combined with 9 ... 16/7 ... you didn't even mention any of that ... fix it so that it actually gathers real
  insights"). Measured: all three were in the charts and the search hid them. Fixes that hold: a combination is read
  WHEREVER it sits (per-spot reading tried twenty times more things and its luck buried the real pairs); a number in a
  center (`center`: name chart centers, any chart's centers); up to four cards a part. No "Test a Hunch" box: built
  unasked and removed the same hour ("I did not ask you to build this"). Fix the thing asked; do not add a tool.
- The blind search also reads a number ANYWHERE in the chart and MANY TIMES in one chart, two numbers BOTH in a chart
  ("13/4 & 16/7"), and each combination at three depths: exact (13/4 + 18/9), one side a family (13/4 + Any 9), both
  families (Any 4 + Any 9). Five kinds of search: Solid = fewer than 1 in 100 random groups (`SOLID` 0.01).
- WHAT A COMBINATION IS (the owner's rule and examples, 2026-11-23): two numbers CLOSE TOGETHER or two PRIMARY
  positions, never two far apart. Close: a diamond's two parts, a center's main + sub vibration, a center and each
  aura beside it (public aura 12/3 beside mind center 4), an aura and the name at its side (associates aura and first
  name), names next to each other, little personality number + little heart's desire, a psyche chart's mental
  strategies + the life expression diamond under it, the two psyche charts' mind centers / emotion centers / mental
  strategies. Primary: any two of day, life path, life expression, names. `diamondsOf` in insight.js is the one list;
  a new example from the owner goes there.
- COMBINATIONS (owner 2026-11-23): the two numbers of every diamond and center (`PARTS`), every chart; 1 to 18 stay
  as they are, above counts as its digit (26/8 -> 8), either way round: "8 + 15/6". In one spot ("As Day + First
  Name") or anywhere; the pair in a spot and anywhere is ONE test against luck, never two.
  Never loosen a limit to fill an empty screen. The birth year is a position like any other: never corrected away
  (owner: "maybe a certain type of people were born in a certain year").
- The screen (owner 2026-11-23): ONE list of findings, Solid first, then Strong Lean, then Lean, by size; no section
  headings. Each card says it plainly: "76 of the 128 Mass Shooters have this (59%). In ordinary people:
  45%." and explains itself FOR THE GROUP (`writeSummary`, Claude Opus 5.5 with `coreText()`, tool `give_reading`:
  one note per card, what the number means there and what that says about this group; `v: 4`). No separate Reading
  (it only repeated the cards). The search's housekeeping (What Next?, Change Who Is In, cost) sits at the bottom,
  under "This Search"; only a search in progress shows at the top. Never call a card class `ins-<level>`: `.ins-lean`
  is the badge, and a lean card took its style.
- Researched facts about the person behind a chart: one sentence, fields (what they do), flags (what happened in their
  life), turning points by year, sources. `server/chart-people.json` is GENERATED by `node tools/people/merge.mjs` from
  `tools/people/out/batch-NN.json`, written by Claude sessions following `tools/people/BRIEF.md` (facts only, sourced,
  private people = `unknown` and never dug into; never sexual orientation, gender identity, health). Never hand-edit the seed;
  fix the batch file (or add a later batch: a later one replaces an earlier one) and re-run merge. The app makes no paid call for it.
- Photos (owner 2026-11-25): the person's picture sits beside the name at the top of the chart sheet; tap = the whole
  picture with its credit (also in the About card). `server/chart-photos.json` is GENERATED by `node tools/people/photos.mjs`
  (Wikidata P18, else that same person's free English Wikipedia lead picture, never a logo; kept only when exactly ONE Wikidata human
  with the name was born on the record's or the chart's date: a wrong face is worse than none). `server/photos.js` fetches each from Commons once, 480 px JPEG in data/photos/. Re-run after merge.mjs.
- `server/people.js`: `FIELDS` / `FLAGS` are the ONE list of kinds and their screen words (a word not on them is dropped);
  `people` + `person_marks` (migration 10); `person_charts` is a VIEW joined by the chart's name (`images.title`, any case),
  so a renamed chart follows its name and a new chart of a known person joins by itself. Friends and family have no record.
- A re-check only ADDS (owner 2026-11-20): merge.mjs joins old and new, never removes a flag, date, death or person. A flag
  is what the person did, not how a trial ended (Pazuzu keeps Violent Crime though he died before trial). The chart's
  birth date is the owner's find; "not confirmed online" never blanks or changes anything.
- Screens (`public/people.js`): the chart sheet's "About" card (pills open that kind's charts), Kinds of People (`#/people`,
  home Tools, Settings), the list narrowed to a kind (`#/?who=field:music`, `whoSql`), and "What This Group Shares" takes a
  kind as the group (`/api/group?who=`). `checked: false` = from memory, shown as "not looked up online yet"; a web search
  session has about 200 searches per turn shared by every agent, so re-check in small batches. Snapshot: WHO EACH PERSON IS.
