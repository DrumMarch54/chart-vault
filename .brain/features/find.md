# Find (built 2026-12-21)

Owner's rules, same force as CLAUDE.md. Design: layout A of `.brain/mockups/find-screen.html` ("I like the simplistic
layout of A"), picked after `one-place-to-ask.html` design 2 ("definitely like two a lot more").

- ONE Home tile "Find" (where Look Up was, beside Quick Chart) for every AI search for people and charts. Ask the Vault
  and Research a Group are no longer Home tiles. `public/find.js`.
- Four tabs under the title, one row, same size: One Person (`#/lookup`), My Vault (`#/ask`), Internet (`#/research`),
  Both (`#/both`). Find opens on One Person (Look Up is used "all the time"). A tab tap REPLACES the screen (`swap`): Back
  from any tab goes home in one step. Each tab keeps its own past.
- Strength: One Person has NONE, always Haiku (owner: "we'll always want to use Haiku for that"). My Vault keeps Quick /
  Deep / Deepest (`askLevel`). Internet has its own (`researchLevel`, `RESEARCH_LEVELS` in server/research.js: the model
  of the plan, every round and the date check; kept in the research as `level`; Who Fits stays as it was). Both has its
  own (`bothLevel`), used for both halves. Only Quick's internet price is measured ("N Cents a Round"); Deep and Deepest
  say "Costs More" / "Costs the Most" until measured. The $2 stop holds for every Strength.
- Both (`POST /api/both`): the vault question (`asks` row) and the research start together on the same words, linked by
  `asks.research_id` (migration 16). The same words already researched reuse that research (never a twin). The screen:
  the answer card, In Your Vault (charts, − / + size), New From the Internet (people not in the vault, first ten, a tap
  opens the person; Keep Going at the $2 stop; Answer Its Question when the plan asks; See All and Save to Vault opens
  Who It Found). Past in Both lists them; a Both search is never listed under My Vault's Past Questions.
