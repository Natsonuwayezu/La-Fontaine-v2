# La-Fontaine v3 - Database design review and proposed changes

Written 12 December 2026 for Natson. Status: **proposal, nothing changed in SCHOOL\_DATABASE**. Every number below was measured on SCHOOL\_TEST\_DATABASE, which is an exact copy of SCHOOL\_DATABASE made on 11 December 2026 (69,961 rows, 64 tables). Companion to `05_DATABASE_STRUCTURE.md` and `07_DATABASE_V3_PROPOSAL.md`.

## 1. Verdict

The v3 direction is right: new clean tables, calculations inside the database, row level security from the start, no silent deletes. The data shows why each of those matters. This document adds six things to 07 and lists what must be cleaned before any data is copied into the new tables.

## 2. What the data shows

| Area | Finding | Why it matters |
| --- | --- | --- |
| Class membership | 196 of 329 students have no row in the enrollment table. 34 enrollment rows disagree with the student's own class. Both `students.class_id` and the enrollment table are used, and neither can be trusted alone. | Report cards, registers and promotion all depend on knowing who was in which class in which year. |
| Student rows per year | Students carry an academic year (132 in year 1, 197 in year 2). The same child is not one row across years. | History of one child cannot be followed. |
| Guardians | All 329 students have guardian details typed on their own row. Yet 102 students have no family, 134 have no guardian record, and 242 guardian records have no family. | Three copies of the same facts that already disagree. |
| Money | Payments total 17,488,700 RWF but the fee rows show 19,173,700 paid: a gap of 1,685,000. All 359 payments have no allocation. 82 fee rows have a paid flag that contradicts their amounts. Student fees carry five overlapping flags (waived, credit, paid, archived, deleted). | Balances cannot be proven correct. This must be explained before cut-over. |
| Marks | The score column cannot be empty, so "absent" and "not entered" cannot be stored. Deleting a student or an assessment silently deletes its marks (cascade). Scores are otherwise clean: none above the maximum, none negative. | Teachers enter 0 for absent pupils, which then counts in averages. A single delete can erase marks. |
| Assessment types | A check allows six types. Both `Exam` (239) and `Final Exam` (81) are in use. | Probably one concept entered two ways. |
| Types | 46 id columns are `integer`, 67 are `bigint`, and 25 foreign keys join one to the other. Timestamps: 57 with time zone, 38 without. Money columns use four different numeric sizes. | Inconsistent, and the time-zone mix can shift dates. |
| Speed | About 70 foreign keys have no index, among them `marks.student_id`, `students.class_id`, `payments.student_id`. | Report cards and registers will slow down as data grows. |
| Backups | 5 backup tables have no primary key. | Keep as archives, do not copy to the new tables. |
| Attendance | `attendance_records` has Present 7,675 and Absent 310 only. The older `attendance` table is empty. | New design needs late and excused as well. |

## 3. What I agree with in 07

- One enrollment table as the single source of who is in which class.
- Guardians stored once and linked to students.
- Fees as signed entries (charges, payments, allocations, adjustments) with balances computed, not stored as flags.
- A status on every mark.
- No cascade deletes, soft delete with a reason, audit by database trigger.
- Report cards, ranking and balances computed in the database.
- Row level security on every table, with policies per role.

## 4. What I would add or change

1. **One person, one student row.** The academic year belongs on the enrollment, not on the student. Marks point to the enrollment, so a mark always knows its class and year.
2. **Several roles per person.** Natson is a teacher and the super admin. A single `role` column cannot say that. Use a user-roles table, or at minimum a role plus a teaching flag.
3. **Money as whole francs** (bigint), if the data holds no cents. This is not yet checked and should be before it is decided.
4. **Consistent types everywhere:** every id `bigint` identity, every time `timestamptz`, every foreign key indexed.
5. **A transition layer.** At cut-over, rename the old tables to an `old_` prefix and create views with the old names, so the parent portal and anything else still reading them keeps working.
6. **One assessment-type table** (name, weight, whether it counts towards the exam), replacing the check list, with `Exam` and `Final Exam` resolved first.

## 5. Clean before copying

| Task | Detail |
| --- | --- |
| Explain the money gap | Find where 1,685,000 RWF differs between payments and fee rows (credits, waivers, deleted rows, or payments recorded elsewhere). |
| Allocate payments | Build allocations for the 359 payments, or record them as unallocated credit. |
| Resolve flag conflicts | Decide the rule for the 82 fee rows whose paid flag contradicts the amounts. |
| Rebuild enrollments | One row per student per year, from the best evidence (current class, marks, fees). Review the 34 disagreements by hand. |
| Merge guardians | Link the 242 unlinked guardian records and the 134 students without one; decide which copy wins when they differ. |
| Families | Create or link families for the 102 students without one. |
| Terms and years | Standardise names to Term 1/2/3, add the missing end dates, fix the year that starts in 2028. |
| Fee terms | Give the 47 fee rows without a term a term. |

## 6. Decisions I need from you

1. Money in whole francs or with decimals?
2. `Exam` and `Final Exam`: one type or two?
3. Several roles per person: yes or no?
4. Keep the transition views for the parent portal, or switch the portal at the same time?
5. Who decides the rule when a student's guardian details disagree between the copies?

## 7. Order of work proposed

1. Agree sections 4 and 6.
2. Write the exact columns for three groups first: enrollments, students with guardians, fee ledger.
3. Build them on SCHOOL\_TEST\_DATABASE with the cleaning from section 5.
4. Compare totals against the old tables (students, marks, payments) before anything else is built on them.
5. Only then the remaining tables, in the order of the page plan in `03_PAGE_BY_PAGE_PLAN.md`.
