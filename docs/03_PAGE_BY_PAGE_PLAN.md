# 03 — Page-by-page export plan (proposal)

Sizes are v2 line counts, to show the weight of each piece. "Port" means I bring across the rule we fixed in the merged file. "Rebuild" means the v2 file's logic is not usable as is.

## Stage 0 — Foundation (before any page)
| File | Size | Work |
|---|---|---|
| config (supabase, constants) | 912 | Point to live project; one place for table names |
| `core/api.js` | 797 | Session header on every request; live table map; checked writes |
| `core/auth.js` | 1,166 | Rebuild on `sms_login` / `sms_logout` / session key |
| `core/state.js`, `data-loader.js` | 1,054 / 746 | Load only tables that exist live; lazy marks |
| `core/router.js`, `boot.js`, `role-permissions.js`, `navigation.js` | 569 / 509 / 621 / 168 | Keep; trim the page list to what we export |
**Done when:** you can sign in and see an empty shell with the sidebar.

## Stage 1 — Settings (everything else depends on it)
Academic years and terms, class and subject management (per-year profiles, three tabs: Nursery, Lower Primary, Upper Primary), school settings (logo, name, contacts), users and password change.
Port: per-year `report_profiles` and `class_year_names` editor, the 2026-27 maxima, the school logo setting.

## Stage 2 — Students
Student list, enroll, profile, family and guardians, archive, promotion.
Observation: v2 uses `student_guardians`; live uses `guardians`. Rebuild the guardian parts. Port the data cleanups (names, SDMS code rules).

## Stage 3 — Marks
Assessments, marks entry, marks database, import/export, locking.
Port: assessment types, locked-assessment checks, Welcoming Test type, saving only entered marks (a missing mark is never 0).

## Stage 4 — Registers
Class register, annual register, register export.
Port: the ★ rule per learner, non-core handling, per-year names and maxima, Welcoming left out of term registers.

## Stage 5 — Report cards (the main deliverable)
Midterm, end of term, annual, welcoming, "all reports for class", print. Download button stays off, as you decided.
Port: the portal design, positions (1er sur 10 / 1st of 10), QR from `student_qr_tokens`, red per cell, term positions on the annual card.
Check: totals must equal the portal's.

## Stage 6 — Rankings, statistics, transcripts
Use the same engine as Stage 5. Transcripts need a decision on where history lives (see decisions).

## Stage 7 — Second sitting
v2 module (384 lines) expects tables that do not exist. Needs your decision first: which subjects, who sits, where marks are stored, and how it shows on the annual card (currently "—").

## Stage 8 — Attendance
v2 has 4 modules. Live has `attendance_records` and `attendance_audit_log`; v2 uses `attendance`. Not inspected yet.

## Stage 9 — Staff and timetable
Teachers, assignments, timetable, conflicts, generator, import. Includes the open item from earlier: nursery teacher assignments and timetable after the subject reorder (waiting for your yes).

## Stage 10 — Finance (largest, about 20 modules)
Fee structure, payments (FIFO allocation), receipts, waivers, reversals, balances, statements, audit. Highest risk because it moves money. I'd read each module in full, compare with `payments, student_fees, payment_allocations, payment_reversals`, and test on copies first.

## Stage 11 — Holidays
Port onto the live `session_*` tables.

## Stage 12 — Everything else
Dashboards, analytics, notifications, announcements, reminders, bulk tools, backup, help, mobile, offline, PWA.

## Parent and admin portals (alongside, not instead)
Admin: the "Apply to school record" step already updates every copy. When the SMS students and guardians pages are rebuilt, keep the same columns so it keeps working.
Parent: the portal push reads the live tables. Any table or column rename in the SMS must be agreed with `compute.js` first.

## Proposed rhythm for each page
1. I read the v2 file and the merged version, and write a short note: what it does, what is wrong, what I'd change.
2. You approve or change the note.
3. I write the page and send only that file (and any SQL).
4. You test with real data; I fix; we move on.
