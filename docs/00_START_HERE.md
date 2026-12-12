# 00 — Start here: summary and decisions

## Summary in six lines
1. `final-index.html` is the v2 code in one file; it is the same as the `js/` folder in the zip. About 70 pages, 99 modules.
2. It was built for a different database. It uses about 20 tables the live database does not have and ignores live tables we rely on (`report_profiles`, `class_year_names`, `session_marks`, `student_qr_tokens`).
3. Its sign-in calls `login_check`, which does not exist live. It would not sign in.
4. Its report cards and registers lack the rules we fixed (per-year maxima, ★ copy, positions, QR, red per cell).
5. 42 live tables are still open to the public key in the page. Only passwords were hardened.
6. So: use v2 for its structure and page list, but rebuild each page from our working logic, one by one.

## Newest files (2026-12-12)
`06_DECISIONS_LOG.md` (what is decided and what is open), `07_DATABASE_V3_PROPOSAL.md` (clean `_` tables, calculations in the database), `08_DESIGN_PLAN.md` (login in 3 steps, loader, dashboards, menu). `04_FOLDER_STRUCTURE.md` has a Revision 2 at the end. The earlier 11 decisions are superseded by 06.

## What I propose
Read: `04_FOLDER_STRUCTURE.md` (folders, replace-only rules, roles) and `05_DATABASE_STRUCTURE.md` (every table, the test accounts, 11 observations) — both new. Then `01_OBSERVATIONS.md` (facts) → `02_ARCHITECTURE_PROPOSAL.md` (shape, option C) → `03_PAGE_BY_PAGE_PLAN.md` (order).
Start with Stage 0 (foundation), then Settings, Students, Marks, Registers, Report cards.

## Decisions I need from you (my recommendation first)
1. **Approach:** C hybrid — split project, pages rebuilt from the merged logic. (Alternatives: A, B in 02.)
2. **Database names:** change the code to match the live database (recommended), or change the database to match v2? The first is safer because live data is in use.
3. **Single file:** keep generating one `final-index.html`, or deploy the split files only (recommended; one-file uploads per fix)?
4. **Database closing:** leave tables open, close in phases after login and students (recommended), or use server functions? See 02, section E.
5. **Google sign-in and self-registration** from v2: keep or drop? (I'd drop both for now.)
6. **Second sitting:** where are the marks stored today (paper, Excel, another table)? What should the annual card show?
7. **Holiday sessions:** confirm the `session_*` tables are the real ones and v2's `holiday_*` are not wanted.
8. **Transcripts and snapshots** (frozen report-card PDFs for QR): needed now, or after the main pages?
9. **Pages to leave out for now:** the whole list in 03 is ~70 pages. Which ones do you not need at launch (for example analytics, bulk tools, help, mobile layer)?
10. **Language of the interface:** English only, or with French?
11. **Testing:** I cannot install packages here, so the jest tests cannot run in this session. Do you run them on your computer, or do we skip the tests and test on live data as before?

## What I still have not seen
The finance, attendance, timetable, dashboard and analytics code, the CSS, the offline layer and the test results. I will read each when we reach it. I would not trust any v2 page until I have.

## Your explanation
You said you wanted to explain how you want things to work. Please tell me that next. Things in this plan are proposals; your description decides.
