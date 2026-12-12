# 02 — Architecture proposal (for discussion, nothing built)

## A. The three ways forward

| | A. Continue v2 as a split project | B. Keep the one merged file | C. Hybrid (my recommendation) |
|---|---|---|---|
| What | `js/`, `css/`, `html/` as separate files, loaded by a short `index.html` | The single `index.sms-current.html` with all our fixes | Split project like A, but each page is rebuilt from the merged logic and exported when ready |
| Upside | Small files, a fix touches one file, tests possible | Works today, has every fix we made | Keeps the good structure of v2 and the working logic of B |
| Downside | v2 does not match the live database (see 01) | 22,000 lines in one file, every fix means a full upload | More work up front, one page at a time |
| Risk | High if v2 pages are trusted as they are | Medium: hard to maintain | Low: nothing goes live until you test that page |

Reason for C: you said v2 is old and you have made many decisions since. The structure is worth keeping, but the code should be treated as a draft, not as a base.

## B. Proposed project shape (C)
```
/index.html          short shell: login + app frame, loads files below
/css/                base, theme, components, one file per page
/js/core/            config, api, auth, state, router, utils
/js/pages/<page>.js  one file per page (students.js, marks-entry.js ...)
/js/lib/             report engine, ranking, QR, print (shared by pages)
/sql/                numbered migrations we run ourselves
/tests/              marks rules, positions, maxima, report totals
```
- Deploy: static files on Cloudflare Pages, same as the parent and admin sites. No build step needed; a fix to one page means uploading one file (matches your token-saving rule).
- Open question: keep a build step that makes the single `final-index.html`, or drop it? See decisions.

## C. Data layer (one rule for every page)
1. One module, `api.js`, is the only place that talks to the database.
2. Every request carries the session key from `sms_login` (header). No page uses the public key directly.
3. Page code never builds table names by hand. A small map says "marks → `marks`, holiday marks → `session_marks`" and so on, so the live names appear in one place.
4. Every write goes through a named function (`saveMarks`, `recordPayment`) that checks locks and validates input.
5. Errors always show a readable message and are logged to `activity_logs`.

## D. Sign-in and permissions
- Use the hardened flow we already built: `sms_login`, session key, 8 tries then a 15-minute lock, `sms_change_password`, `sms_logout`.
- Keep three roles (admin, teacher, accountant) and the blocked-module sets from v2. I'd copy them as they are and then check each against your intention.
- Biometric sign-in: keep our device-key approach. Do not port v2's "localStorage flag".
- Google OAuth sign-in in v2: it needs `oauth_login_check` and the Google console. Decision needed whether you still want it.

## E. Database access hardening (optional but strongly suggested)
Today 42 tables are open to anyone holding the page's public key. Options:
1. **Leave open** (as now): simplest, but the risk in 01 stays.
2. **Close by role, in phases:** policies that require a valid session; start with `students, guardians, families, payments, student_fees`, then marks and the rest. Needs careful testing page by page; a mistake locks users out of a page.
3. **Server functions for sensitive writes only** (payments, password changes, deleting students).
My suggestion: 2, started after login and students are exported, so we can test each table against real pages.

## F. Reports (the shared engine)
One report engine, used by every page that shows or prints a card:
- Inputs: learner, class, year, period (midterm / end of term / annual / welcoming).
- Rules live in one file: core and non-core, per-year names and maxima from `report_profiles` and `class_year_names`, the ★ copy rule, red marks per cell, positions in French or English, QR from `student_qr_tokens`.
- Output: one HTML card in the portal's design, reused for preview, print and "all learners in a class".
- The portal push (`compute.js`) and this engine must give the same totals. I'd add a test that runs the same sample through both.

## G. Things I recommend NOT carrying over
- `holiday_*` and `second_sitting_*` table names (use live names or agree a migration first).
- The localStorage lockout and the fake biometric flag.
- `saveMarcsBatch` direct posting; replace it with a checked write.
- Inline-style report cards; replace them with the portal design.

## H. Risks and how I'd handle them
| Risk | Handling |
|---|---|
| A rebuilt page breaks live data | Pages are exported one at a time; you test before the next; I keep every previous file |
| Two systems drift apart (SMS vs portal totals) | Shared rules, one comparison test |
| Closing tables breaks hidden screens | Do it in phases with a list of pages per table |
| Token limits | One page per round, only changed files sent, notes saved in these MD files |
