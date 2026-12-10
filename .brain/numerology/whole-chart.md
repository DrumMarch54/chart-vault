# Reading one person's whole chart (the training)

Started 2026-12-10. The owner: "what I'm trying to teach you is basically ultimately how to interpret a chart". Two
numbers together is `combinations.md` (trained, graded). THIS file is the whole chart: the order, the test readings and
every grade the owner gives, dated, in their words. A chat does not remember the last chat; read this first.

Status: one test reading written (Michael Jackson, below), NOT yet graded.

## Get the chart and the course's words for it (free, no AI call)
- Find the chart: `GET /api/images?name=<name>` on the live app (Authorization: Bearer LIVE_APP_TOKEN) gives ids.
  The birth-name chart is the one whose inputs carry the full birth name (`GET /api/images/<id>/numbers` -> `inputs.name`).
- Every position of the five charts: the same call, `charts[].values[]` (label, text like "12/3").
- The course's words on exactly these numbers in these positions: `contextFor(values)` in `server/knowledge.js`
  (what the paid reading is given). From a script outside the repo:
  `values = charts.flatMap(c => c.values.map(v => ({ chart: c.chart, ...v })))`, then `contextFor(values).text`.
  About 120,000 characters; read the essence and name chart parts whole, grep the rest by position.
- Check yourself against the course when it names the person: the Main Combo Guide says Michael Jackson has "12/3 and 5
  in his HC"; the chart pulled this way shows mind center 12/3 with 5.

## The order (the course's Interpretation Guide pp. 4-11 + the owner's hierarchy in `interpretation.md`)
1. Nexus first: day (the personality) + life path (the core) and the diamond they make.
2. The rest of the essence chart: month (the outer field), year (the subconscious), outer / inner / dharma diamonds, target.
3. Name chart: the name line as "energetic digestion" (first name: how energy from outside is met; middle: what it does
   inside; surname: what the family karma dictates); life expression and pillar; mind center, emotion center; the auras.
4. Sub-charts and psyche: the same spot in the inner and the outer psyche chart ("By nature ... / Once the personality steps in ...").
5. Zoom out: numbers that repeat across the charts, dichotomies ("on one hand ... on the other").
Rules carried over from `combinations.md`, all in force: every claim carries its number in brackets; plain words a
stranger gets on one read, no idioms; the day is the personality, never "the core"; "center", never "circle"; a course
quote says whose words it is; a three-number set needs proximity or relationship; a pair the course calls hard is read
as hard first, the known life only says how it showed; illness and disorder lines are the teacher's words, never a fact
about the person.

## Test reading 1: Michael Joseph Jackson, 29 August 1958 (Claude, 2026-12-10; NOT yet graded)
Numbers used. Essence: day 29/2, little life path 15/6, big 42/6, nexus 26/8, month 8, year 23/5, outer aura 10/1, outer
diamond 28/1, dharma line 13/4, dharma diamond 85/4. Name chart: first 22/4, middle 29/2, last 22/4, life expression 10/1
(big 73/1), pillar 17/8, mind center 12/3 with 5, emotion center 10/1 with 3 (sub diamond 12/3), public aura 6, friends
aura 6. Psyche: inner life expression 13/4, inner mental diamond 17/8, outer life expression 6 (diamond 15/6), outer
challenge number 10/1.

The reading as sent to the owner:

Who he is. By personality he is soft, feels other people strongly and loves to entertain (29/2). At his core is charm,
beauty and love (15/6), and on the big scale healing: the course's words for 42/6 are "a motivation to help others and to
heal the world". The soft personality (29/2) with that core (15/6) makes a leader of a family group (26/8): he grew up
fronting his brothers' band.

Toward the world. He is careful and controlled toward the outside world (month 8) and comes across as a winner people love or hate
(outer aura 10/1, outer diamond 28/1). His month (8) and year (23/5) make 13/4, so the World Conqueror set is tied
together by the chart itself; the course lists him under 85/4, "The Strategic World Conqueror".

His names. He meets the world gently and a little naively (first name 22/4), his family name carries the same (22/4), and
between them sits another soft number (29/2). The course calls 22 and 29 mostly unbalanced as names. Little stops what
comes at him from outside.

His two centers. Mind center 12/3 with 5 is your teacher's own example: "used as a link in someone else's communication
... a victim of the music industry's agenda". Emotion center 10/1 with 3 gives confidence and a wish to win (10/1, 3),
but the two make 12/3, and 10/1 turns up its neighbor: "even more drama, misunderstandings and things going wrong". So the
victim feeling (12/3) is in both centers.

What the public sees. A 6 public aura and a 6 friends aura: the guide says the 6 aura "helps protect the individual so
that the heart center vibrations are not perceived by others". People saw the charm (6), not the victim feeling (12/3).

Where life heads. Toward being number one, alone (life expression 10/1, big 73/1), resting on the spotlight (pillar
17/8). Out of balance 73/1 is "an excessive need for privacy": the star (17/8) who wants to be left alone (73/1).

Underneath. By nature he was the odd child, the black sheep (inner life expression 13/4), with a mind that feels watched
by everyone (inner mental diamond 17/8). Once the personality steps in it becomes charm and performing (outer 6, 15/6)
and perfectionism (outer challenge 10/1); the course says 10/1 there can make one "a bit manic with one's appearance".

The pattern. Love numbers everywhere (6, 15/6, 24/6, 42/6), turned up by 10/1 in eight places, with 12/3 running
through both centers.

## The owner's grades
(none yet)
