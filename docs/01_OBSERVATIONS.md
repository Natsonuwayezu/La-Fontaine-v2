# 01 — Observations (what I found in final-index.html / La-Fontaine-v2)

Status: findings only, no code written. "Verified" = I read it or queried the live database.
"Not checked" = I did not open it, so treat it as unknown.

## 1. What final-index.html is
- One generated file of 72,567 lines: about 37,000 lines of CSS, then 71 inlined scripts (about 35,000 lines of JS). (Verified)
- It is a straight concatenation of the `js/` folder in the zip (`INLINED FROM js/...` markers). So `final-index.html` and `js/` are the same code. (Verified)
- 12 of the 99 page modules are inlined in it (help, holidays, second-sitting, report-cards and fee-approvals). The other modules (students, marks entry, registers, finance, attendance, timetable and so on) exist only as separate files in `js/modules/`. (Verified)
- About 70 pages are registered in `js/config/navigation.js`: dashboards, attendance, students, academics, holidays, finance, staff, bulk tools, settings, help. (Verified)
- No build script: `package.json` only has `jest`. The single file was produced some other way. (Verified)

## 2. The v2 code does not match the live database (biggest risk)
Live school database: `hejdppzparottbcnycjo`. v2 defaults to the demo project `ovmymtdrugdljnttiltd`.

**Tables v2 reads or writes that do NOT exist live:**
`holiday_sessions, holiday_enrollments, holiday_marks, holiday_subjects, holiday_fees, second_sitting_students, second_sitting_marks, conduct_scores, student_guardians, fee_waivers, fee_approval_log, student_class_history, student_credit_balance, student_promotion_decisions, system_logs, notifications, teachers_public, verifications, webauthn_credentials, report_card_snapshots, receipt_snapshots, transcript_snapshots`

**Tables that exist live and v2 never uses:**
`report_profiles, class_year_names, student_qr_tokens, session_enrollments, session_marks, attendance_records, activity_logs, promotions, payment_reversals, fee_approval_requests, fee_templates, student_academic_history, student_archive, student_fee_history, academic_year_config, backups, sms_config, report_templates`

What this means:
- Holiday work: live data is in `session_*` tables (`session_marks` has 166 rows, `session_enrollments` 38). v2 expects `holiday_*` tables. Our earlier merged file already uses `session_*`.
- Second sitting: v2 has a full module, but the tables `second_sitting_*` and the RPC `auto_register_second_sitting_students` do not exist live. Its own TODO says `009_second_sitting.sql` was never run.
- Guardians: v2 reads `student_guardians`; live uses `guardians` (656 rows) directly.
- Activity log: live has `activity_logs` (3,085 rows); v2 writes `system_logs`.

## 3. Sign-in in v2 would fail live and is the old, weak design
- v2 calls `login_check` and `oauth_login_check`. Neither exists in the live database. Live has `sms_login`, `sms_token_login`, `sms_logout`, `sms_change_password`. (Verified)
- v2 keeps the session in `localStorage` as a plain JSON object and its lockout counter is also in `localStorage` (so clearing the browser resets it). The WebAuthn "biometric" in v2 is noted in its own TODO as "fake localStorage flag". (Verified from code comments and TODO)
- v2 sends the public key as both `apikey` and `Authorization: Bearer` on every request, with no session key. Our hardened design sends a session key. (Verified)

## 4. Data access and security (applies to v2 AND the merged file we have been fixing)
- 42 of 64 live tables have row-level security OFF, including `students, marks, assessments, payments, student_fees, families, guardians, class_enrollments, teacher_assignments`. (Verified)
- The public key is inside the page. So today anyone who opens the page source can read or change students, marks, payments and guardians with that key.
- What our hardening already did: passwords only (hashed, server-side login, lockout). It did **not** close these tables.
- Proposal in 02_ARCHITECTURE: make the session key required for reads and writes, table by table. It is a large piece of work with a real risk of breaking pages, so it needs your decision.

## 5. Academic logic in v2 is behind what we fixed together
Checked in `report-cards.js` and the register modules:
- **Maxima:** `_rcSubjMax` falls back to 50/50 (primary) and 25/25 (nursery) from `subjects.ts_max / ex_max`. It does not read `report_profiles`, so it cannot give per-year, per-level maxima (nursery midterm 50, upper primary Mathematics 90, and so on).
- **Subject names per year:** `class_year_names` is not used.
- **Non-core rule and ★ copy:** `class-register.js` and `annual-register.js` have no ★ logic and no "copy exam into test per learner when there are no test marks" rule.
- **Positions and QR:** the report card has ranks inside the code but no French "1er sur 10" / English "1st of 10" formatting, and no QR box or `student_qr_tokens`.
- **Red marks:** no per-cell "under 50% of that cell's own maximum" rule.
- **Welcoming test:** the idea exists (`welcoming` type), but it filters by phase and category in the first two weeks, not by our `Welcoming Test` assessment type.
- **Look:** v2 report cards are built with long inline styles, not the portal's report design. `html/templates/report-card-*.html` exist but I did not check whether they match the portal.

## 6. Quality signals
- There are 15 jest test files (auth, marks, router, finance, attendance, timetable and others). I could not run them: this session has no package installs. (Not checked)
- v2 has a helper `saveMarcsBatch` with a typo in the name and an alias for the correct name. It posts straight to `/marks` with merge-duplicates and no check that the assessment is locked. (Verified)
- v2's `TODO.md` lists unfinished items: registration form columns do not match the real students table, family management references columns that do not exist, QR snapshot wiring, assessment lock, WebAuthn, self-registration. (Verified)
- The service worker and offline cache (`sw.js`, `offline.js`) exist. I did not read them, and caching marks offline raises its own consistency questions. (Not checked)

## 7. Things I did NOT inspect
Finance (about 20 modules), attendance, timetable, dashboards, analytics, bulk import/export, backup, notifications, help content, mobile layer, and the CSS. I only know their sizes and the tables they call. I'd read each one when we reach it.
