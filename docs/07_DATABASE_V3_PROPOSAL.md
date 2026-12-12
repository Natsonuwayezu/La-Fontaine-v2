# 07 — Clean database and calculations in the database (proposal)

You asked for new tables that sort first, built clean, with data copied after full testing, and with calculations done in the database like on the parent portal. I agree with all three. This is the design I'd follow. Nothing here has been run.

## 1. How we work with SQL (your rule D11)
- I export SQL as numbered files. You save them in `sql/` and run them on the clone in order.
- Every file can be run twice without harm (it checks before it creates) and ends with a small check query that tells you if it worked.
- I connect to the clone only to check the result or to answer a question. I do not write to it.
- The old tables stay as they are. Nothing in the live school database or the parent portal changes until the cutover.

## 2. Naming: `_` or `0`?
| | `_students` (underscore) | `0students` (zero) |
|---|---|---|
| Sorts first in the Supabase list | Yes, before lowercase names | Yes |
| Needs quotes in SQL | No | Yes, always (`"0students"`) |
| Works in the app's REST calls | Yes | Yes, but every query must quote it |
My recommendation is the underscore. Convention: `_` plus a plural noun (`_students`), views start `_v_`, functions start `_fn_`.

## 3. Clean tables (what changes from today)
| New table | Replaces | Main improvements |
|---|---|---|
| `_years`, `_terms` | academic_years, terms, academic_year_config | terms get `term_number`, `status`, dates; one place for year/term dates |
| `_classes`, `_class_years` | classes, class_year_names | stable class plus per-year name, teacher, report group (nursery, lower, upper) |
| `_subjects`, `_subject_profiles` | subjects, report_profiles | one profile per year and group: display name, test/exam/midterm maxima, core flag, order |
| `_assessment_types` | CHECK on assessments | types are data: which count as test, which as exam, which as welcoming |
| `_grading_scale` | grading_scale | per year |
| `_users` | teachers | one account table with role (super_admin, admin, teacher, accountant) |
| `_students`, `_families`, `_guardians`, `_student_guardians` | students, families, guardians | guardian details stored once, linked to students; no copies |
| `_enrollments` | class_enrollments, students.class_id | the single source of "who is in which class in which year" |
| `_assignments`, `_timetable` | teacher_assignments, timetable_slots | same, cleaner keys |
| `_assessments`, `_marks` | assessments, marks | `_marks.score` may be empty and has a `status` (entered, absent, excused, not taken) |
| `_attendance` | attendance, attendance_records | one table, statuses present, absent, late, excused |
| `_fee_categories`, `_fee_rates`, `_charges`, `_payments`, `_allocations`, `_adjustments` | fee_*, student_fees, payments, payment_allocations, payment_reversals | adjustments (waiver, discount, credit, reversal) are signed rows; balances are computed, not stored as many flags |
| `_holiday_*` | session_* | same idea, one set |
| `_settings`, `_feature_flags`, `_audit_log`, `_sessions`, `_passwords`, `_login_attempts` | school_settings, activity_logs, sms_* | typed settings; super admin switches features per role; every change to key tables is logged by a trigger |
| `_qr_tokens`, `_portal_*` | student_qr_tokens, portal_* | unchanged in meaning |
| `_announcements`, `_reminders`, `_notifications`, `_backups` | same names | `_notifications` is new (v2 expects it) |
Decisions inside this list that I want you to confirm: second sitting and conduct scores (new tables or not), and whether the holiday-session tables stay separate.

Conventions for every table: bigint identity id; `created_at`, `updated_at`, `created_by`, `updated_by`; soft delete (`deleted_at`) for people and money; real foreign keys with no cascade delete; row-level security ON from the first day.

## 4. Calculations in the database
**Why:** one set of rules for the school system, the printed cards and the parent portal. Today the rules exist twice (browser code and `compute.js`), which is how the two drifted. It also means payments are applied in one safe transaction, and printing "all reports for a class" needs one call, not thousands of rows in the browser.

**What moves to the database:**
| Function / view | What it returns |
|---|---|
| `_fn_subject_scores(class, year, period)` | per learner and subject: test, exam, total, % using the year's profile maxima, the ★ rule, absent never counted as 0 |
| `_fn_class_register(class, year, period)` | the register table |
| `_fn_rank(class, year, period)` | totals, positions, number ranked (only learners with at least one mark) |
| `_fn_report_card(student, year, period)` | the whole card as JSON: midterm, end of term, annual or welcoming |
| `_fn_grade(percent, year)` | grade and description |
| `_fn_apply_payment(payment)` | allocation to oldest fees first, in one transaction |
| `_v_balances`, `_v_attendance_summary` | fee balances and attendance rates |
| `_fn_publish_snapshot(period)` | feeds the parent portal with the same result as the card |

**What stays in the browser:** forms, validation messages, tables, charts, printing layout, and language wording such as "1er sur 10" and "1st of 10".

**Safety of these functions:** each one checks the caller's session and role (as `sms_login` does today), so a teacher only gets their own classes.

**Costs and risks, honestly:**
- Rules are written in SQL, so changing one means a new SQL file, not an edit in a page. Since you run SQL yourself, this fits your workflow.
- Long functions are harder to read. I'd keep them small and put each parameter (pass mark 50, ★ on or off, absent rules) in `_settings`, not inside the code.
- I'd add a SQL test file with known answers (for example the Nursery 3 card must read 299/300) that you run after each change.
- The parent-portal push must then be pointed at `_fn_report_card`. That is a rewrite of `compute.js` and happens at the end, so the portal keeps working in the meantime.

## 5. Moving the data
1. Build the empty `_` tables and functions on the clone (my SQL files, your run).
2. Copy the data table by table with `INSERT ... SELECT` files, each ending with a count check against the old table.
3. Build pages against the `_` tables, test with real data on the clone.
4. Compare totals and positions for every period against the existing report cards and the portal. They must match.
5. Cutover on the live school database: run the same files, copy again, switch the app, re-point the portal push, keep the old tables read-only for a month, then remove.

## 6. Sign-in and roles in the database
- `_login(role, username, password)` replaces `sms_login`, keeps the session key and lockout.
- A helper `_role()` returns the caller's role; every policy uses it.
- Super admin: all tables. Admin: read all, write only what the role list allows. Teacher: only rows for their own assigned classes and subjects. Accountant: finance tables and learner names.
- `_feature_flags(key, role, enabled)` lets the super admin turn menu items and features on or off per role.
