# Putting the pack on the website (read this first)

The pages are linked through three shared files: `index.html`, `js/pages/registry.js` (the menu and which pages are "ready") and `js/core/router.js`.
If any of them is older than the pages, a menu item shows "soon" and cannot open. That is what happens when zips are uploaded one at a time and one is missed.

## Upload
1. Upload the **whole pack** over the old one, keeping the same folders. Replace every file.
2. **Keep** `js/core/config.js` and the `assets` folder as they are on the website (they hold your database address, your logo and the season setting). The full zip does not contain them.
3. Open `/check.html` on the same address. It says which files are still old or missing and lets you copy the list. Fix those and refresh the check until every file is OK.
4. Open the site, press Ctrl+F5 (on a phone: close the tab and open it again). The Dashboard shows the version number at the bottom: it must read 3.7.0-stage7.

## Database
1. In the SQL editor of the database the site points to, run `sql/000_check_installed.sql`. It lists, by file, every function or table that is missing.
2. If it returns rows, run the file named in the first column, and every file after it in number order, then run the check again until it returns nothing.
**FIRST, before anything else: run `sql/033_role_never_null.sql`.** It closes a hole where someone with only the public key and no sign-in could read finance data. It is safe to run twice.

3. Full order if starting from nothing: 001, 005, 006, 007, 008, 009, 010, 011, 012, 013, 014, 015, 016, 017, 018, 021, 022, 023, 024, 025, 026, 027, 028, 029, 030, 031, 032, 034, 035, 036, 037, 038, 039, 040, 041, 042, 043, 044, 045, 046 (020 only once, to copy the first data). 024 copies the old attendance; run 025 after it, so the dashboards read the new attendance table. Each file is safe to run twice.

## After that
Delete `check.html` and `manifest.json` from the website when you are done, or keep them: they change nothing.
