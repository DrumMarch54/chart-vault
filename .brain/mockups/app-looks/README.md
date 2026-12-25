# Layouts and colors for the whole app (owner's ask 2026-12-25)

`app-looks-sheet.jpg` is the ONE picture the owner got: layouts A-D (letter) and colors 1-6 (number) of Home.
Every phone is the LIVE home screen with a block of CSS on top, nothing sent to the server (`lib.mjs` lets only GET out).
`variants.mjs` holds each option's variables and rules: the picked one is built from there.
Redraw: `node gen.mjs` (needs LIVE_APP_TOKEN) writes la..ld and c1..c6 PNGs here, then `node shot.mjs 2 app-looks-sheet.png`.
The PNGs are not kept in git. Layout pick B came from the tap counts that day: charts opened 1,022, biggest tool 119.
