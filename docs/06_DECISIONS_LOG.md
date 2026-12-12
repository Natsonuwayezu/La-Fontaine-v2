# 06 — Decisions log (updated 2026-12-12)

| # | Decision | Status |
|---|---|---|
| D1 | Hybrid approach: split project, each page rebuilt from our working logic | Accepted |
| D2 | Build in stages; what is built must be testable even if the rest is missing | Accepted |
| D3 | One JS file per page | Accepted |
| D4 | CSS: more than one file per page is needed; see 04 revision. Inline CSS inside JS only for values that change with data (a colour, a width) | My recommendation, please confirm |
| D5 | Offline / PWA layer last | Accepted |
| D6 | Roles: **super admin** does everything, including backend, permissions, layouts and views, and can enable or disable features. **Admin** is a supervisor who mostly reviews data and does not enter marks. Teacher and accountant as before. Roles will be re-proposed before the pages that need them | Accepted, to be redrawn |
| D7 | Login in 3 steps with the glowing card, school logo instead of the house icon, school texts and a welcome message (details in 08) | Accepted |
| D8 | After sign-in a loader loads the data, then the user lands on their dashboard | Accepted; storage method to confirm (08, section 3) |
| D9 | New clean database tables with a prefix so they sort first; data copied after a full test; old tables untouched until cutover | Accepted; prefix `_` recommended (07) |
| D10 | Calculations move into the database (as on the parent portal) | Your idea; I recommend yes (07, section 4) |
| D11 | You run all SQL yourself from files I export; I connect to a database only for checkups | Accepted |
| D12 | Code lives in GitHub `Natsonuwayezu/La-Fontaine-v2` and deploys to `portal.ecoleslafontaine.com` | Noted; see 04 revision for branch advice |
| D13 | Designs come first | Accepted; order in 08 |

## Still open (short list)
1. Prefix `_` or `0`? (recommend `_`)
2. Confirm D4 (CSS files).
3. Where to keep loaded data after sign-in: IndexedDB (recommended) or localStorage.
4. Calculations in the database: confirm the list in 07.
5. Role details: I will redraw them after the first designs.
6. Design order: login first (08).
