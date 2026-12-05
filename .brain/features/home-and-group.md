# Home and What This Group Shares (2026-11-20)

(Moved verbatim from CLAUDE.md on 2026-12-05 to save tokens. Same force as CLAUDE.md: these are the owner's rules.)

- Home order (owner 2026-11-27): no app name on top (search box + gear), two top tiles Quick Chart and Look Up, then Tools
  as small tiles (By Position and Ask the Vault first, the rarely opened behind "More Tools", `homeButtons` in tools.js), then
  Recently Opened (two rows, "Show All", no size buttons). Move a tile only on the counts or the owner's word.
- Back after a while (owner 2026-11-20, "backing out a million times"): every Back-history step carries its depth
  (`history.state.d`); away over 15 min (`AWAY_MS`, `lastSeen`), `backToStart` rewinds to the first step and opens
  home. A new `pushState` must carry `d: depth + 1`; a `replaceState` keeps `history.state`.
- What This Group Shares (`server/group.js`, `GET /api/group?tag=`, `#/group?tag=`, the button on a tag's results):
  a tag's people against the rest of the vault, per position and number. One person counts once; copies of a
  position (`NOT_A_REPEAT`) never count. The label on a card (Strong / Worth a Look / Could Be Chance) comes from 300
  random groups of the same size, never from the raw chance: with thousands of pairs tried, the raw chance called
  luck "Strong". Counting only: no meanings, no AI. Weak finds stay folded.
