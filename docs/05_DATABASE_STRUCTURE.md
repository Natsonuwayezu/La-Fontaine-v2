# 05 — Complete database structure (SCHOOL_TEST_DATABASE, clone)

Project `ieuhdoklbvofzqekcjnn`. Read from the database on 2026-12-12; nothing was changed.
Legend: `name:type` — `*` primary key, `!` NOT NULL, no mark = nullable. Types: `int`, `bigint`, `text`, `vc(n)` varchar, `num(p,s)` numeric, `bool`, `date`, `ts` timestamp, `tstz` timestamptz, `jsonb`.
64 tables (5 are backups), 2 views, 15 functions, all with row-level security ON, 28 policies.

## 1. Test accounts (verified present, logins not tested by me)
| id | Name | Username | Role | Notes |
|---|---|---|---|---|
| 18 | Natson (Super Admin) | NATSON | super_admin | new role value |
| 19 | Ganza (Admin) | Ganza | admin | |
| 20 | Sample Teacher 1 | teacher1 | teacher | PRIMARY 5: Mathematics, English, Kinyarwanda (2026-27) |
| 21 | Sample Teacher 2 | teacher2 | teacher | NURSERY 1: Pré-calcul, Éveil au monde, Pré-écriture (2026-27) |
| 22 | Sample Accountant | accountant | accountant | |
Existing real accounts also present: id 2 UWAYO GANZA Eugene (admin, username "The School Headteacher"), id 3 Natson UWAYEZU (teacher). Role counts: super_admin 1, admin 3, accountant 2, teacher 15 (21 accounts). All five test accounts have password hashes; ids 0, 5, 7, 12 have none (cannot sign in).
The five test accounts explain the clone having 21 teachers against about 16 in live. (This corrects what I said before about "possibly newer data" for teachers.)
Role check: `super_admin, admin, accountant, teacher`.

## 2. Tables

### People and classes
- academic_years (id:bigint*, name:vc(20)!, is_active:bool, start_date:date, end_date:date, created_at:tstz, updated_at:tstz, is_locked:bool, locked_at:tstz, locked_by:int)
- academic_year_config (id:int*, academic_year_id:int!, term1_start/term1_end/term1_midterm:date, term2_start/term2_end/term2_midterm:date, term3_start/term3_end/term3_midterm:date, holidays:jsonb, fee_structure:jsonb, grading_scale_id:int, created_at:ts, updated_at:ts)
- terms (id:int*, academic_year_id:int, name:vc(50)!, start_date:date, end_date:date, midterm_date:date, is_locked:bool, created_at:ts, updated_at:ts, is_active:bool)
- classes (id:bigint*, name:vc(20)!, code:vc(10)!, level:vc(10), sort_order:int, capacity:int, is_active:bool, created_at:tstz, updated_at:tstz, academic_year_id:int, class_teacher_id:int)
- class_year_names (class_id:int*, academic_year_id:int*, display_name:text!)
- class_enrollments (id:int*, student_id:int!, class_id:int!, academic_year_id:int!, term_id:int, enrollment_date:date!, is_active:bool, promoted_from_id:int, promoted_to_id:int, status:vc(20), notes:text, created_at:ts, updated_at:ts)
- students (id:bigint*, student_code:vc(20)!, first_name:vc(100)!, last_name:vc(100)!, class_id:bigint, gender:vc(10), date_of_birth:date, guardian_name:vc(200), guardian_phone:vc(20), guardian_email:vc(100), address:text, enrollment_date:date, status:vc(20), family_id:bigint, discount_amount:num(10,2), is_deleted:bool, created_at:tstz, updated_at:tstz, nationality:text, notes:text, archived_at:date, transfer_destination:text, transfer_notes:text, academic_year_id:int, birthplace:text, medical_insurance:vc(100), province:vc(100), district:vc(100), sector:vc(100), cell:vc(100), village:vc(100), sdms_code:vc(50), previous_school:vc(200))
- families (id:bigint*, family_code:vc(20)!, guardian_name:vc(200), guardian_phone:vc(20), guardian_email:vc(100), address:text, discount_amount:num(10,2), discount_type:vc(20), notes:text, created_at:tstz, updated_at:tstz, academic_year_id:int)
- guardians (id:bigint*, family_id:bigint, guardian_type:vc(20)!, first_name:vc(100)!, last_name:vc(100), national_id:vc(20), phone:vc(20), email:vc(100), occupation:vc(100), employer:vc(200), province/district/sector/cell/village:vc(100), is_primary:bool, is_active:bool, notes:text, created_at:ts, updated_at:ts, student_code:vc(20))
- student_archive (id:bigint*, original_student_id:bigint, student_code:vc(20), first_name:vc(100), last_name:vc(100), class_name:vc(20), archived_date:date, archived_reason:vc(50), original_data:jsonb, created_at:tstz)
- student_academic_history (id:int*, student_id:int!, academic_year_id:int!, term_id:int, class_id:int, overall_average:num(5,2), overall_grade:vc(2), rank:int, total_students:int, subjects:jsonb, passed:bool, promoted:bool, graduated:bool, snapshot_date:date!, created_at:ts)
- promotions (id:int*, batch_name:text!, promotion_date:date, promoted_count:int, graduated_count:int, performed_by:int, details:text, rolled_back:bool, rolled_back_by:int, rolled_back_at:ts, created_at:ts)
- rwanda_locations (id:int*, province:text!, district:text!, sector:text!, cell:text!, village:text!, created_at:tstz)  — 14,837 rows

### Staff
- teachers (id:bigint*, name:vc(100)!, email:vc(100)!, username:vc(50)!, password:vc(255), phone:vc(20), department:vc(50), role:vc(20), hire_date:date, is_active:bool, last_login:tstz, created_at:tstz, updated_at:tstz)
- teacher_assignments (id:bigint*, teacher_id:bigint, class_id:bigint, subject_id:bigint, academic_year_id:bigint, created_at:tstz)
- timetable_slots (id:int*, day:text!, time_slot:text!, class_id:int, subject_id:int, teacher_id:int, room:text, notes:text, created_at:ts, academic_year_id:int)

### Academics
- subjects (id:bigint*, name:vc(100)!, code:vc(20)!, level:vc(10), mg_max:int!, ex_max:int!, appears_only_post_midterm:bool, sort_order:int, is_active:bool, created_at:tstz, updated_at:tstz)
- report_profiles (id:int*, academic_year_id:int!, class_group:text!, sort_order:int!, display_name:text!, source_subject_ids:integer[]!, test_max:num!, exam_max:num!, midterm_max:num, is_core:bool!)  — class_group: nursery, lower, upper
- assessments (id:bigint*, class_id:bigint, subject_id:bigint, term_id:bigint, assessment_type:vc(20), assessment_name:vc(200)!, max_marks:num(8,2)!, due_date:date, recorded_at:date, is_locked:bool, created_by:bigint, created_at:tstz, updated_at:tstz, academic_year_id:int, entered_by:int, date:date)  — types: Quiz, Assignment, Mid-term, Welcoming Test, Exam, Final Exam
- marks (id:bigint*, assessment_id:bigint, student_id:bigint, score:num(8,2)!, entered_by:bigint, entered_at:tstz, updated_at:tstz, academic_year_id:int, enrollment_id:int)  — unique (assessment_id, student_id)
- grading_scale (id:bigint*, grade:vc(5)!, min_percentage:int!, max_percentage:int!, description:vc(100), color:vc(20), sort_order:int, created_at:tstz, academic_year_id:int)
- holidays (id:int*, name:vc(200)!, start_date:date!, end_date:date!, type:vc(50), description:text, academic_year_id:int, created_at:ts)

### Holiday sessions
- session_classes (id:bigint*, name:vc(100)!, is_free:bool, academic_year_id:bigint, is_active:bool, created_at:ts)
- session_subjects (id:bigint*, name:vc(100)!, session_class_id:bigint, is_active:bool, created_at:ts)
- session_enrollments (id:bigint*, student_id:bigint, session_class_id:bigint, enrolled_at:ts, is_active:bool)
- session_assessments (id:bigint*, session_class_id:bigint, session_subject_id:bigint, assessment_name:vc(200)!, assessment_type:vc(50), max_marks:int, created_by:bigint, created_at:ts, date:date, due_date:date, is_locked:bool)
- session_marks (id:bigint*, session_assessment_id:bigint, student_id:bigint, score:num(5,2), entered_by:bigint, entered_at:ts, created_at:ts)
- session_teacher_assignments (id:bigint*, teacher_id:bigint, session_class_id:bigint, session_subject_id:bigint, academic_year_id:bigint, created_at:ts)

### Attendance (two parallel tables, see section 5)
- attendance (id:bigint*, class_id:int!, student_id:int!, date:date!, status:text!, reason:text, notes:text, recorded_by:int, created_at:tstz, updated_at:tstz, academic_year_id:int)  — status: present, absent, late, excused
- attendance_records (id:uuid*, student_id:bigint!, class_id:bigint!, teacher_id:bigint, attendance_date:date!, academic_year_id:bigint, term_id:int, status:attendance_status!, created_at:tstz!, updated_at:tstz!, created_by:bigint, updated_by:bigint)  — enum Present/Absent; unique (student, date, year, term); date not in the future; triggers: audit, touch, validate teacher
- attendance_audit_log (id:bigint*, actor_user_id:bigint, actor_role:text, action:text!, record_id:uuid, student_id:bigint, class_id:bigint, attendance_date:date, old_status/new_status:attendance_status, old_row:jsonb, new_row:jsonb, at:tstz!)

### Finance
- fee_categories (id:bigint*, name:vc(100)!, description:text, reset_frequency:vc(20), is_mandatory:bool, is_active:bool, sort_order:int, created_at:tstz, updated_at:tstz, amount:num(12,2), apply_to:vc(20), class_id:int, fee_type:vc(50), is_monthly:bool, version:int, previous_amount:num(12,2), deleted_at:ts, deleted_by:int, academic_year_id:int)
- fee_amounts (id:bigint*, fee_category_id:bigint, class_id:bigint, amount:num(10,2)!, academic_year_id:bigint, created_at:tstz)
- fee_templates (id:bigint*, name:vc(100)!, description:text, fees:jsonb, fees_count:int, created_at:ts)
- fee_approval_requests (id:bigint*, student_id:bigint, fee_category_id:bigint, amount:num(10,2), reason:vc(200), status:vc(50), created_at:ts, reviewed_by:bigint, reviewed_at:ts, notes:text)
- fee_auto_apply_notifications (id:bigint*, student_id:bigint, fee_category_id:bigint, amount:num(10,2), reason:vc(200), status:vc(50), created_at:ts, reviewed_by:bigint, reviewed_at:ts)
- student_fees (id:bigint*, student_id:bigint, fee_category_id:bigint, amount:num(10,2)!, paid_amount:num(10,2), is_waived:bool, waiver_reason:text, waiver_approved_by:bigint, academic_year_id:bigint, term_id:bigint, due_date:date, created_at:tstz, updated_at:tstz, is_credit:bool, credit_amount:num(12,2), is_archived:bool, is_paid:bool, notes:text, is_template_based:bool, manually_deleted:bool, archived_at:tstz, is_approved:bool, approved_at:ts, approved_by:int, waived_amount:num)
- student_fee_history (id:int*, student_id:int, fee_category_id:int, action:vc(20), old_amount:num(12,2), new_amount:num(12,2), reason:text, created_at:ts, performed_by:int)
- payments (id:bigint*, receipt_number:vc(50)!, student_id:bigint, amount:num(10,2)!, payment_date:date, payment_method:text, reference_number:text, notes:text, recorded_by:bigint, created_at:tstz, reference:text, is_credit_payment:bool, is_credit_addition:bool, academic_year_id:bigint, received_by_name:vc(200))  — methods: Cash, Mobile-Money, Bank Transfer, Cheque; receipt number made by a trigger
- payment_allocations (id:bigint*, payment_id:bigint, student_fee_id:bigint, amount:num(10,2)!, created_at:tstz)
- payment_reversals (id:bigint*, original_payment_id:bigint, receipt_number:vc(50), amount:num(15,2), student_id:bigint, reversal_date:ts, reversed_by:bigint, reason:text, created_at:ts)
- discount_rules (id:bigint*, name:vc(100)!, discount_type:vc(20), discount_value:num(15,2), target_type:vc(30), valid_until:date, is_active:bool, created_at:ts, academic_year_id:int)

### System, sign-in and portal
- school_settings (id:bigint*, key:vc(100)!, value:text, updated_at:tstz) — key/value; admin password is a trigger-managed key
- sms_passwords (source:text*, source_id:int*, password_hash:text!, updated_at:tstz!) — sources: settings, teacher
- sms_sessions (token_hash:text*, kind:text!, teacher_id:int!, role:text!, expires_at:tstz!, created_at:tstz!)
- sms_login_attempts (id:bigint*, who:text!, at:tstz!)
- sms_config (id:int*, enforce:bool!)
- activity_logs (id:bigint*, user_id:bigint, user_role:vc(20), action:vc(255)!, entity_type:vc(50), entity_id:bigint, details:jsonb, ip_address:vc(45), created_at:tstz)
- announcements (id:int*, type:text, recipients:text, title:text!, message:text!, status:text, created_by:int, created_at:ts, is_read:bool, read_at:ts, specific_teacher_id:int)
- reminders (id:bigint*, title:vc(200)!, description:text, due_date:date!, priority:vc(20), completed:bool, related_type:vc(30), related_id:bigint, user_id:bigint, created_at:ts, updated_at:ts)
- push_subscriptions (id:int*, user_id:int, user_role:text!, subscription:jsonb!, user_agent:text, created_at:tstz, updated_at:tstz)
- backups (id:bigint*, filename:vc(255)!, size_bytes:bigint, backup_date:tstz, type:vc(20), status:vc(20), created_at:tstz) — type: auto, manual
- report_templates (id:bigint*, name:vc(100)!, type:vc(50)!, content:text, file_size:int, created_by:bigint, created_at:ts)
- student_qr_tokens (student_code:text*, token:text!, created_at:tstz)
- portal_gate (id:int*, key_hash:text!); portal_super_teachers (teacher_id:int*); portal_applied_changes (id:bigint*, at:tstz!, student_code:text, field:text, old_value:text, new_value:text); portal_sync_runs (id:bigint*, job:text!, status:text!, started_at:tstz!, finished_at:tstz, summary:jsonb, error:text); portal_sync_state (kind:text*, key:text*, value:text)

### Backup copies (same columns as their source; not for pages)
assessments_backup_pre_term_fix, marks_backup_pre_term_fix, guardians_orphans_backup, student_fees_backup_20260722, teacher_assignments_backup_pre_y2_rebuild

### Views
`active_students_view`, `student_balances`

## 3. Relations (foreign keys)
- **Year:** academic_year_config, assessments, attendance_records, class_enrollments, class_year_names, fee_amounts, holidays, payments, report_profiles, session_classes, session_teacher_assignments, student_academic_history, student_fees, teacher_assignments, terms → academic_years.
- **Class:** assessments, attendance, attendance_records, class_enrollments, class_year_names, fee_amounts, fee_categories, student_academic_history, students, teacher_assignments, timetable_slots → classes. classes.class_teacher_id → teachers.
- **Student:** attendance, attendance_records, class_enrollments, fee_approval_requests, fee_auto_apply_notifications, marks, payment_reversals, payments, session_enrollments, session_marks, student_academic_history, student_fee_history, student_fees → students. students.family_id → families.
- **Subject:** assessments, teacher_assignments, timetable_slots → subjects.
- **Marks:** marks → assessments, students, teachers (entered_by). session_marks → session_assessments, students, teachers. session_assessments → session_classes, session_subjects, teachers. session_subjects → session_classes.
- **Teacher:** activity_logs, announcements, assessments (created_by, entered_by), attendance_records, fee_approval_requests, fee_auto_apply_notifications, fee_categories (deleted_by), payment_reversals, payments (recorded_by), reminders, report_templates, student_fee_history, student_fees (waiver_approved_by), teacher_assignments, timetable_slots, session_teacher_assignments → teachers.
- **Finance:** payment_allocations → payments, student_fees. payment_reversals → payments. student_fees → fee_categories. fee_amounts → fee_categories.
- **Terms:** attendance_records, class_enrollments, student_academic_history → terms.
- **Not linked by a foreign key (by convention only):** guardians.family_id and student_code, report_profiles.source_subject_ids (array of subject ids), student_qr_tokens.student_code, portal tables, marks.enrollment_id.

## 4. Other rules in the database
- **Unique:** academic_years(name); classes(code), classes(name); families(family_code); fee_amounts(category, class, year); marks(assessment, student); payments(receipt_number); report_profiles(year, class_group, sort_order); school_settings(key); students(student_code); subjects(code); teacher_assignments(teacher, class, subject, year); teachers(email), teachers(username); attendance_records(student, date, year, term).
- **Allowed values:** classes.level and subjects.level = Nursery or Primary; students.gender = Male, Female, Other; students.status = Active, Inactive, Transferred, Graduated; student_archive.archived_reason = Graduated, Transferred, Inactive, Dropped; fee_categories.reset_frequency = monthly, termly, annual, one_time; families.discount_type = fixed, percentage; portal_sync_runs.job = status, details, results, full.
- **Functions:** sms_login(role, username, password, remember), sms_token_login(username, device_token), sms_logout(), sms_change_password(current, new), sms_store_password, sms_caller_id/role/session, sms_enforced, three sms_* triggers on teachers, one on school_settings; portal_check_password(gate, password), portal_apply_change(gate, student_code, field, value, guardian); generate_receipt_number(); three attendance triggers; rls_auto_enable().
- **Row-level security:** ON for all 64 tables. Only 28 policies exist (activity_logs, announcements, attendance, attendance_audit_log, attendance_records, class_year_names, marks, payment_allocations, payments, push_subscriptions, report_profiles, school_settings, students, teacher_assignments, teachers, timetable_slots). Tables with no policy, such as `subjects`, `classes`, `terms`, `assessments`, `families`, `guardians`, `student_fees`, `session_*`, are invisible to the public key until policies are written. I did not read the policy conditions, so I don't know which of the 28 really restrict anything.

## 5. Observations from reading the structure
1. **`marks.score` is NOT NULL.** There is no way to store "absent" or "no mark". v2 saves absent as a null score and sends `is_absent` and `recorded_by` columns that do not exist (live has `entered_by`). v2's save would fail.
2. **`terms` has no `term_number` and no `status`.** v2's second-sitting page checks both. Live term names are plain text.
3. **Two attendance systems** (`attendance` and `attendance_records`, enum Present/Absent only, not late or excused). One should win.
4. **`subjects` has `mg_max` and `ex_max`, not `ts_max`.** Per-year maxima live in `report_profiles` instead.
5. **`classes.level` allows only Nursery and Primary**, but report profiles use nursery, lower and upper. Lower and upper are derived, not stored on the class.
6. **`students.class_id` and `class_enrollments` both hold class.** `marks.enrollment_id` exists but has no foreign key.
7. **Guardian data is in three places:** `students.guardian_*`, `families.guardian_*` and `guardians`. This is why a name correction must be applied in every copy.
8. **Missing tables v2 expects:** conduct_scores, second_sitting_students, second_sitting_marks, student_guardians, student_credit_balance, fee_waivers, fee_approval_log, student_class_history, student_promotion_decisions, system_logs, notifications, holiday_* and the snapshot tables. We decide whether to create them or drop those features.
9. **`teachers.password` is still a column**, though it is now empty for every row. The hashed copies live in `sms_passwords`.
10. **`student_fees` has many overlapping flags** (is_waived, waived_amount, is_credit, credit_amount, is_paid, is_archived, manually_deleted). Worth cleaning before the finance pages are rebuilt.
11. **No audit of who changed marks** beyond `entered_by` and timestamps; `activity_logs` exists but v2 writes to a table that is not there.

## 6. Changes I would propose to the database (not made)
- Allow `marks.score` to be null and add `is_absent`, so absent and not-entered differ.
- Add `terms.term_number` and `terms.status`.
- Choose one attendance table and migrate.
- Write real policies per role, and make each rely on the session from `sms_login`.
- Add `role` handling so `super_admin` has its own policy rules.
- Add `conduct_scores`, `second_sitting_*` and snapshot tables only when we decide those features are in.
