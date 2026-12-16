# 12 · Academics: plan before building

Decisions are mine where you said "make decisions". Change anything; nothing is built yet.

## What I found
- **Marks entry needs teaching assignments first.** "Which teacher teaches which subject in which class" lives only in the old `teacher_assignments` table. `_class_years.teacher_id` is the class teacher only. So the order is: **Teachers → Assignments → Assessments → Marks entry**.
- **The old marks table cannot store "absent".** `marks.score` is required. The new table will have a status (present / absent / excused), and the score stays empty for absent.
- **`terms` had no term number.** Fixed in `_terms` already.

## Build order (each step testable on its own)
| # | Pages | What the database does |
|---|---|---|
| 1 | **Teachers** and **Assignments** (Teaching) | `_teaching(year, class, subject, teacher)`; class teachers stay in `_class_years` |
| 2 | **Assessments** | `_assessment_types` (editable by the super admin: Quiz, Assignment, Mid-term, Exam, Final Exam, Welcoming Test) and `_assessments(class, subject, term, type, max, date)` |
| 3 | **Marks entry** (phone first) | `_marks(assessment, student, status, score)`, with the locked-data guard from 009 |
| 4 | **Marks database** | review and corrections (a locked term sends a request to Approvals) |
| 5 | **Class register**, **Annual register** | one SQL function builds the register; the page only shows it |
| 6 | **Report cards**, Rankings, Statistics, Transcripts | the same function feeds the cards, so the school system, the print and the parent portal cannot disagree |
| 7 | **Second sitting** | after you answer question 1 below |

## Rules I will build in (all from what we fixed in the old system)
1. **Test column** = every assessment type except Exam and Final Exam. **Exam column** = Exam and Final Exam. Welcoming Tests are left out of registers and term reports; they have their own report.
2. **Non-core subjects** (not core in the report profile): a learner with no test mark but with an exam mark gets the exam copied into the test column with a ★. Checked per learner.
3. **Averages use only saved marks.** A missing mark is never a zero. A real 0 shows as 0.
4. **Maximums and subject names come from the year's report profile**, so 2025 and 2026 each keep their own.
5. **Red marks:** each cell is red when it is under 50% of its own maximum (test, exam, total and percentage separately).
6. **Positions** are written "1st of 10" in English and "1er sur 10" in French (nursery).
7. **Locked term or year:** the database refuses the change; the person sends a request and the super admin approves it in Approvals.

## Marks entry on a phone (decision)
One assessment at a time. A list of learners, one big number box each, a tick for absent, and a counter "18 of 36 entered". It saves as you go, so a lost signal costs nothing. A "can't be more than the maximum" check runs in the box and again in the database. The Enter key moves to the next learner.

## Who does what
- **Teacher:** creates assessments and enters marks only for the class and subject assigned to her. Class teachers also see the register of their own class.
- **Admin:** reviews everything, enters nothing.
- **Super admin:** everything, plus the assessment types and lock rules.

## Questions that decide the build
1. **Second sitting:** where do you keep those marks today? The old tables have no clear place for them. My suggestion: a separate `_resits` table, linked to the original assessment, so it never mixes with first-sitting marks.
2. **Welcoming Test:** keep it as an assessment type for primary classes only, as it is today?
3. **Assignments today:** do you want to re-enter teacher assignments for 2026-2027, or copy the old ones (matched by username) and correct them?
