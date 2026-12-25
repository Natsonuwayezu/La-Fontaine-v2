# La-Fontaine v3 — Stage 0 test guide

Stage 0 = the foundation: sign-in (3 steps), loader, app frame (sidebar, top bar), router, dashboard.
Everything else in the menu is a placeholder so you can judge the structure.
**Work on SCHOOL_TEST_DATABASE only.** Nothing here touches the live database or the parent portal.

## 1. Database (SQL editor of the test project, in this order)
1. `sql/001_schema_core.sql`
2. `sql/005_schema_system.sql`
3. `sql/006_roles_and_policies.sql`
4. `sql/020_copy_data_stage0.sql`  (copies years, terms, classes, subjects, report profiles, grading, users and password hashes from the old tables; the last query compares old vs new counts)

Each file ends with a short result line. All four are safe to run twice.

### One thing to fix before testing the Administrator button
The Administrator button identifies you **by the password alone**. If two admin-level accounts share a password the sign-in refuses it ("ambiguous"). Your test accounts NATSON (super admin) and Ganza (admin) currently share one password, so give NATSON a different one:

```sql
update _passwords
   set password_hash = extensions.crypt('PUT_A_DIFFERENT_PASSWORD_HERE', extensions.gen_salt('bf', 10)), updated_at = now()
 where user_id = (select id from _users where username = 'NATSON' and role = 'super_admin');
```
(type the new password inside the quotes, keep the quotes; do not save this query with the password in it.)

## 2. Edge function (fingerprint / face step)
Supabase dashboard of the test project → Edge Functions → new function named **`sms-passkey`** → paste `supabase/functions/sms-passkey/index.ts` → **turn OFF "Verify JWT"** → deploy.
Then Edge Functions → Secrets → add **`SMS_ALLOWED_ORIGINS`** = the exact addresses the app is served from, comma separated, no trailing slash, for example
`https://portal.ecoleslafontaine.com,https://rebuild.la-fontaine-v2.pages.dev`
(A passkey belongs to one web address. Each new address needs its own first-time registration. For a test on your own computer add `http://localhost:8000`.)

## 3. Files
Copy the folder contents to the repo root on a branch (suggested: `rebuild`) so Cloudflare Pages gives you a preview address. `portal.ecoleslafontaine.com` stays untouched until you decide to switch.
Put the logo at **`assets/logo.png`** (square, 512 px or more). Without it a gold "E" monogram shows.
`js/core/config.js` already holds the test project's address and public key. `env: 'test'` shows the TEST DATABASE pill; change it to `'live'` only at cut-over.

## 4. What to test
| Test | Expected |
| --- | --- |
| Open the site | Card with logo, school name, tagline, "Good morning/afternoon/evening.", three role buttons, motto |
| Teacher → `teacher1` + password | Loader greets "…, Sample." with 7 named steps, then the teacher dashboard (only Dashboard in the menu) |
| Wrong password | Red message, no hint which part was wrong |
| 8 wrong tries | "Too many wrong attempts. Wait 15 minutes…" |
| Administrator → admin password | No username field. Straight to loader, then dashboard |
| Administrator → super admin password | Step 3. First time: "Set up this device" (fingerprint/face/screen lock). Next times: "Confirm" |
| Super admin menu | All 11 groups; unbuilt pages dimmed with "soon"; opening one says "planned" |
| Teacher opens `#/system-logs` | "You do not have access to this page" |
| User menu → Change password | Works; wrong current password is refused |
| Theme button (moon/sun) | Light and dark; remembered |
| Phone width | Menu becomes a drawer behind the burger button |
| 30 min idle | Warning toast at 29 min, sign-out at 30 (setting `session_idle_minutes`) |

## 5. Decisions I made (change any of them)
- **Look:** dark navy sidebar and top bar, light page area, blue accent, gold used only on the sign-in/loader. Fonts: DM Sans (text), Syne (headings), Cormorant Garamond (greeting and motto only).
- **Greeting** follows Kigali time; first name taken from the account name (first word that is not all capitals; "NATSON" → "Natson").
- **Menu:** the 11 groups from the wireframes. Teachers/accountants/admins see only built pages; the super admin also sees the planned ones, dimmed.
- **Pending approvals bell** is a placeholder until the Approvals page exists.
- **Data kept in IndexedDB** after sign-in (reference data only: settings, years, terms, classes, subjects, report profiles, grading, permissions, users). Cleared at sign-out. Reused for 15 minutes on a quick re-login.
- **Session key** lives in sessionStorage (gone when the tab closes); 12 hours on the server, 30 minutes idle in the browser.
- **Roles:** one role per account for now. The database review suggests several roles per person (Natson as teacher and super admin). That needs a user-roles table: decide before the People pages.
- **DevTools guard** is off while testing (`config.guard`).
- **Not in Stage 0:** phone bottom bar, "Preview as", notifications, interface control, the other pages.

## 6. Add-a-page recipe (for the next stages)
1. Registry entry in `js/pages/registry.js` (status `draft` while testing, `ready` when done).
2. `js/pages/<id>.js` registering `ELF.pages['<id>'] = { render(root, ctx) {…} }`.
3. Optional `css/pages/<id>.css`. Nothing else changes.


---
## Stage 1: Years & terms, Classes & subjects (clone only)

Run on SCHOOL_TEST_DATABASE, in this order: `006_roles_and_policies.sql` (changed: re-run it), then `007_audit_and_calendar.sql`, then `008_classes_subjects.sql`.

Upload the changed files, replacing the old ones (same folders): `index.html`, `css/components/tabs.css`, `css/components/tables.css`, `js/core/ui.js`, `js/core/state.js`, `js/core/shell.js`, `js/pages/registry.js`, and the two new pages `js/pages/years-terms.js`, `js/pages/classes-subjects.js`.

Both pages are "draft", so only the super administrator sees them (Settings group).

Things to try:
1. Years & terms: New year (copy classes and profiles), fill in term dates, make it active, make Term 1 active, mark it completed, lock it with a reason, close and reopen a year.
2. Try to break it: activate a year with no dates, overlapping dates, a reason shorter than 5 characters. Each should refuse in plain words.
3. Classes & subjects: add a class, add a duplicate code, archive and restore, add a subject, then in Report profiles add, edit, move, remove and copy rows from another year. Totals under the table should match your maxima.
4. A closed year must be read-only on both pages.
5. Settings > audit: every change above writes a row to `_audit_log` (who, what, when).

Not final yet: the "Before you lock a term" checks are placeholders until the marks and fees pages exist.


---
## Stage 1b: locked data and Approvals (clone only)

Run `sql/009_locked_edits.sql` after 006, 007 and 008. It is safe to run twice. It adds the request table, the lock rules and `_guard_locked()`, and swaps the closed-year guard on report profiles.

Upload the changed files (see the zip). Things to try:
1. Years & terms: close a year, then open Classes & subjects > Report profiles for that year. Rows now show **Ask change** instead of Edit. Change a maximum, give a reason, send.
2. Approvals (Settings group, super administrator): the request shows who, the old and new value, why it was locked. Approve it, then look at the profile row: the new value is in, and the request moves to Decided.
3. Refuse needs a short reason. A request on a record that changed in the meantime closes as "out of date".
4. Dashboard shows an alert while requests are waiting.
5. Sidebar: your name and role at the bottom, with a sign-out button (the version number is now on the Dashboard only).
6. Logo: put a rectangular `assets/logo.png`. It shows on the sign-in card, the loading screen and the sidebar at its own proportions.

Setting `allow_edit_completed_terms` (in `_settings`, default false) lets teachers still correct a completed but unlocked term.


## Stage 2 — Users & roles, several roles per person, Add another device, Christmas theme

**Run on the clone only, in this order:** `sql/009_locked_edits.sql` (if not done), then `sql/010_users_roles_devices.sql`. Both are safe to run twice.

**Deploy the passkey function:** replace `supabase/functions/sms-passkey/index.ts` and deploy it with JWT verification off. It is untested on a real device. `SMS_ALLOWED_ORIGINS` must list the address you open the app on.

**NATSON and Ganza must not share one password.** The Administrator button finds the account by password alone, so a shared password is refused as "ambiguous".

Upload the changed files (see the zip), then try:
1. **Users & roles** (Settings group, super administrator). Add a user with the Teacher role: a temporary password appears once with a Copy button. A duplicate username is refused and the form stays open.
2. Edit that user and tick Accountant too. The main-role list now offers both. Save. Reset their password (new temporary password; they are signed out). Deactivate them (they leave the list; "Show inactive" brings them back), then Reactivate.
3. Your own row: the Super administrator box is locked, and there is no Deactivate button.
4. A person with two roles signs in with either button. Only the Administrator button needs the password alone.
5. **My devices** (user menu, super administrator): lists your fingerprint/face devices ("1 of 3"). **Make a code** shows a code like `6V5Y-2PDP`, valid 10 minutes, usable once.
6. **On a new device:** sign in as Administrator with the password. At step 3 choose "New device? Use a code from another device", enter the code, then confirm with the fingerprint or face. Each device is tied to the web address it was registered on.
7. The last device on an address cannot be removed.

**Christmas theme.** `css/themes/christmas.css` and `assets/themes/christmas/` give the sign-in card and loading screen their background and corner ornaments. The seasonal logo is `assets/themes/christmas/logo.webp`. To end the season: delete the `<link>` to `christmas.css` in `index.html` and set `logo: ''` in `js/core/config.js` (the plain `assets/logo.png` is then used).

**Logo plate.** It now takes the size of the logo (square or wide) and is always centred, on the sign-in card, the loading screen and the sidebar.


## Stage 3 — Dashboards (super admin, admin, teacher, accountant, finance)

**Run on the clone only:** `sql/011_dashboards.sql`, after 009 and 010. Safe to run twice. It adds read-only functions (`_dash_school`, `_dash_teacher`, `_dash_finance`, `_dash_system`) and changes no data.

Upload the changed files (see the zip), then sign in with each role and open **Dashboard**:
1. **Super administrator:** hero, four KPI cards, class performance, grade distribution, 14-day attendance, weekday heat strip, fees by class, marks and assessments, top learners, needs attention, records to complete, recent activity, system health, quick actions. A yellow bar appears when change requests are waiting.
2. **Administrator:** the same, without system health and the approvals bar.
3. **Teacher:** only their classes and subjects: today's lessons, marking by subject, marks still to finish, grade spread, register status, replies to their change requests. A teacher whose username has no match in the old teachers table sees a short "not linked" message.
4. **Accountant:** today's desk, collection rate, who to chase (overdue learners with phone links), payment methods, collection trend, latest payments.
5. **Finance dashboard** (Finance group, administrator and accountant): the full view with Term, Class and Fee type filters and a Clear button.

Things to know:
- Every number is calculated by the database; the page draws it. Nothing is invented. "Average mark" is the mean of each learner's percentages over this term's assessments, Welcoming Tests left out. The report-card engine will replace it later.
- Fee figures leave out waived fees (shown separately), reversed payments, archived and deleted fees.
- Quick-action buttons for pages that do not exist yet read "soon".
- Each dashboard has a Refresh button. The finance views also refresh every two minutes while the tab is open.
- If a dashboard fails, it shows the reason and a Try again button. The browser console also prints a line starting `[dashboard]` with the details; send me that line.
- Charts are drawn by the app (no outside library), follow light and dark mode, and animate once on load unless the device asks for reduced motion.


## Stage 4 — Students (all roles)

Run on the clone, in this order: `012_people.sql`, then look at the empty page, then `013_people_migrate.sql`.

1. **012 only creates the new, empty people tables and their functions.** Nothing is copied yet. Open **People → Students**: the page works but says "No learners to show". Add one test learner to try the form.
2. **013 copies the old people into the new tables.** It only reads the old tables and is safe to run twice. Check its report at the end: old and new learner counts must be equal, and "learners with no parent at all" should be small.
   - The old guardian table has one father and one mother row per child. 013 merges rows that are clearly the same person (same national ID, else same relation and phone) so brothers and sisters share parents.
   - "active learners in the SAME class in two years" lists learners who were not promoted. Check a few.
3. **What to try as super admin / admin:** search by name, code or a parent's phone (spaces do not matter); the status chips; open a learner (Profile, Parents, Brothers & sisters, Class history); Edit a parent's phone and open a brother or sister to see it changed too; Add student with "same family as" a brother or sister; Transfer or deactivate, then make active again.
4. **As a teacher:** only learners in your classes, and no Add button. Your classes come from the class teacher set in Classes & subjects, or the old teacher assignments matched by username.
5. **As the accountant:** name, code, class, parent and phone only.
6. **Super admin only:** Remove (for a record made by mistake). It hides the learner and is written to the audit log.

Not done yet: Families page, import from file, photo, and the dashboards still count learners from the old tables until we switch them over.


## Stage 5a — Teachers and Assignments (admin and super admin)

Run on the clone: `014_teaching.sql` (after 012). Read its report at the end: "old assignments / copied" must be equal (156 / 156 on your data).

1. **Teaching → Assignments:** one card per class. The top row is the class teacher. Under it every subject of that level, with its teachers as chips. Pick a name in the box to add a teacher, press the x to remove one. Every change saves at once.
2. **Gaps:** the page counts classes without a class teacher and subjects without a teacher. "Only subjects without a teacher" shows just those.
3. **New year:** pick the year, then "Copy from <previous year>" adds last year's teachers to the same subjects and classes. Class teachers are not copied.
4. **Teaching → Teachers:** one card per teacher, with phone, email, roles, last sign-in and what they teach. Accounts are still made in Users & roles.
5. **Teacher access:** what a teacher sees on Students (and later on marks) now follows these assignments plus the class she is class teacher of. After 014, the old assignment table is no longer used for that.
6. A closed year cannot be changed. The accountant and teachers get "not allowed".


## Stage 5b — Assessments and Marks entry (teacher, super admin)

Run on the clone, in this order: `015_assessments.sql`, then `016_assessments_migrate.sql` (after 014). Read the report at the end of 016:
- "old assessments / copied" and "old marks / copied" should be close. The lines that follow list what was **not** copied and why: unknown type, mark above the maximum, Welcoming Test in a Nursery class, class not running that year, mark of a learner with no enrolment. Look at each one before going on.
- The script only reads the old tables and is safe to run twice.

1. **Teacher → Marks & reports → Assessments:** pick a term, class, subject and type. Each card shows how many learners have marks. **New assessment** offers only the classes and subjects assigned to you, and Welcoming Test appears for Primary classes only. After creating, it asks "Enter the marks now?".
2. **Marks entry:** one assessment at a time, one learner per row. Type the mark, press Enter to go to the next learner, and tap **A** for absent. It saves by itself about a second after you stop typing. A comma works as a decimal mark. A mark above the maximum is refused and the row turns red.
3. **Lock:** the lock button stops all changes to that assessment. Only the super admin can unlock it. A locked assessment, a closed year or a term not yet started refuses changes; corrections go through Approvals.
4. **Phone:** the chooser shows your assessments for this term, and the sheet is built for thumbs. The summary bar stays at the bottom.
5. **Administrator:** has no Assessments or Marks entry in the menu on purpose. Reviewing marks will be done in the Marks database page, which is built next.
6. **Absent** is stored as a status, not as a zero, and is left out of every average.


## Stage 5c — Marks database (teacher, administrator, super administrator)

Run on the clone: `017_marks_database.sql` (after 015). It adds functions only and changes no data.

1. **Marks & reports → Marks database:** choose the term, class and subject. Learners are down the side, assessments across the top, with each learner's average and the class average underneath. On a phone each learner becomes a card.
2. **Colours:** red = under 50% of that test's own maximum. "Abs" is absent, "Exc" is excused, "–" is no mark yet. Absent and missing marks are never counted as zero. Welcoming Tests are left out of the average.
3. **Tap a mark:**
   - **Open assessment, your subject (teacher, super admin):** change it and press **Save**.
   - **Open assessment, administrator:** a note says to ask the subject teacher.
   - **Locked assessment, term or year (teacher, administrator):** write why, then **Send for approval**. The mark shows a small clock until the super administrator decides in **Approvals**.
   - **Locked (super administrator):** **Correct now** needs a written reason, and the old and new values go to the audit log.
4. **Approvals:** a mark request shows "Mark: learner · assessment (subject, class)" with the old and new value. If the mark changed after the request was made, approval is refused and the request closes as out of date.
5. A learner who left the class shows "–" and cannot be changed on tests they never took.
6. **Export** downloads the table as a CSV file that opens in Excel.


## Stage 5d — Class register (all four registers in one page)

Run on the clone: `018_register_engine.sql` (after 015 and 017). It adds functions only and changes no data. Upload the other files over the old ones; `index.html` gains one stylesheet line (`gridkit.css`).

The old "Annual register" menu item is gone: **Marks & reports → Class register** now has four buttons — **Welcoming tests, Midterm, End of term, Annual** — then the term, then the class.

1. **Who can open it:** the class teacher sees only her own class; the administrator and super administrator see every class. A teacher who is not a class teacher gets a plain message.
2. **Midterm / Welcoming tests:** core subjects only, each out of the midterm maximum of that year's report profile. Welcoming tests are for primary classes only (the button is greyed for Nursery). A subject nobody has a mark for is left out.
3. **End of term:** per subject Test, Exam and Total, then Total, %, Grade and Position. Test = every type except Exam and Final Exam. Welcoming tests are left out. ★ marks a non-core subject whose exam mark was copied into the test column.
4. **Annual:** each subject by term plus the year, each term's % and position, then the year total, %, grade and position. A term counts only if the learner has marks in it. The annual position is among the learners who sat the last term.
5. **Positions:** "1st of 10" in English classes, "1er sur 10" in Nursery. Ties share a position.
6. **Check against the old system:** pick a class you know and compare its totals and positions with the old register and the parent portal. Differences to expect and judge: a subject is now counted out of the parts a learner actually has (test and/or exam) so a missing part is never a zero; and subjects nobody has marks for no longer appear.
7. **Phone:** the learner column stays fixed while you scroll sideways. The same now applies to the Marks database (it no longer turns into cards).

## Stage 6 — Report cards (administrators)

**Run on the clone:** `sql/021_report_cards.sql` (after 018). It adds two functions and changes no data.
**Upload:** `js/core/reportcard.js`, `js/pages/report-cards.js`, `js/pages/registry.js`, `css/pages/report-cards.css`, `css/components/reportcard.css`, `css/print/report-term.css`, `css/print/report-annual.css`.
**Logo:** put your logo at `assets/logo.png`. Until then the card shows the word LOGO in the logo box.

Open **Academics → Report cards** as the administrator or super administrator.
1. Pick **End of term**, a term and a class. One learner's card shows, scaled to your screen. Use the arrows or the list to move between learners (the list shows each learner's position).
2. Compare a few numbers with the **Class register** of the same class and period. They come from the same function, so they must match: totals, percentages, grades and positions.
3. Check **Midterm**, **Welcoming tests** (primary only) and **Annual** the same way. Annual is a landscape card.
4. A nursery class always prints in French, with "1er sur 10", "2e sur 10", "11e sur 26".
5. **Print this card** and **Print all N cards** open the browser's print window: one A4 page per learner (annual: landscape). In the print window choose "Save as PDF" to look at it. Turn on "Background graphics" if the colours are missing.
6. **QR box:** the code opens `<portal address>/?t=<token>`. It is drawn only for learners who have a row in `student_qr_tokens`; the others print an empty box and the page tells you how many. The QR library is loaded from cdnjs, so a computer with no internet prints an empty box and says so.
7. Printing is recorded in the audit log ("report_cards_printed": who, class, period, number of cards).

Settings used (table `_settings`): `report_headmaster` (else `report_footer_line2`) for the name under the signature, and `portal_url` if the portal address ever changes (default `https://qr-verify.ecoleslafontaine.com`).

Not in this stage: Download PDF (left out on purpose, as on the portal), teacher remarks and conduct, the promotion decision boxes and second-sitting marks on the annual card. The boxes print empty for hand-writing.

## Stage 6b: Download PDF (report cards)
- Report cards page now has **Download PDF** (this card) and **Download all N (PDF)** next to the print buttons.
- Each card is drawn exactly as it prints, saved as one A4 page (annual: landscape). File names read like `End of term report - PRIMARY 5 - UWASE BOB.pdf`.
- Needs internet the first time (the picture tool html2canvas loads from cdnjs). The PDF tool is in `js/vendor/pdf-lib.min.js`, so upload that file too.
- A whole class of about 45 cards makes a file of roughly 15-25 MB and takes under a minute. Print > Save as PDF stays as the exact vector fallback.
- Every download is written to the audit log (scope `download-one` or `download-class`).

## Stage 7: Rankings, Statistics and the file check
- Run `sql/022_rankings_statistics.sql` (after 018). Then open Academics > Rankings and Academics > Statistics as administrator.
- Rankings: classes in order, best learner in each class, school top 10, who is under 50%. Statistics: grades, class and subject comparison, pass and fail, term trend, boys and girls, marks entered by teacher, and a list of things worth a look.
- Filters on both: year, Welcoming tests / Midterm / End of term / Annual, term, and Nursery / Primary / All.
- `check.html` and `sql/000_check_installed.sql` find missing or old files and missing database objects (see docs/DEPLOY.md).


## Stage 8: Attendance

**Run on the clone, in this order:** `sql/023_attendance.sql`, then `sql/024_attendance_migrate.sql` (read its report: old rows and new rows should match, apart from rows it says it could not copy), then `sql/025_dashboards_attendance.sql`. Upload the files in the zip. Dashboard version: **3.8.0-stage8**.

**Record attendance** (class teachers and the super administrator)
1. Sign in as `teacher1` (class teacher of Primary 5). The menu shows Attendance > Record attendance. `teacher2` is not a class teacher and should not see it.
2. Everyone starts as present. Tap **A**, **L** or **E** on a learner; a reason box appears. Press **Save register**. The banner then reads "Register taken at ... by ...".
3. Use the arrows, the date box or the "Recent school days" chips to take a day you missed. A dot shows which days still have no register.
4. A future day, a day outside a term and a locked or completed term are refused with a clear message. Correcting a locked day goes through Approvals.

**Attendance reports**
1. As the administrator: the whole school (rate, absences, registers taken today, learners absent the last 3 days), the day-by-day chart and a table of classes. Click a class for every learner, sortable, with the learner names fixed on the left on a phone.
2. As a class teacher: the same, for her own class only.
3. Attendance rate = (present + late) / (present + late + absent). Excused days are left out. Green from 90%, amber from 80%, red below.

**Please check:** the old attendance only had Present and Absent, so Late and Excused start from today. If a class shows "Not taken today" on a school day, its register really has not been saved.


## Stage 9: Finance, part 1 (Fees and Balances)

**Run first on the clone:** `sql/026_finance.sql`, then `sql/027_finance_migrate.sql`. Read the report 027 prints at the end. It is safe to run twice.
What to expect on your data: about 74 learners with a "carried over" amount of about 1,685,000 RWF in 2025-2026 (money the old fee lines say was paid but no receipt shows), 143 fee lines marked "needs review", 37 waiver requests, and "learners whose balance differs" must be **0**.

**Fees** (super administrator edits; administrator and accountant only look)
1. Pick the year. Type a price in a class box and press Enter. The box flashes green when saved. Escape cancels.
2. **Set all classes** fills one price for every class. **New fee type** adds a row; a type used by fees can be retired, not deleted.
3. A closed year is read-only.

**Balances** (accountant, administrator, super administrator)
1. Billed = fees after waivers. Collected = valid receipts. A negative balance is shown as "paid ahead".
2. Filter by term, class, Owing / Paid ahead / Fully paid / Everyone, search a name or code, sort. Tap a phone number to call the parent.
3. With a term chosen, "Paid" counts only the money that went to that term's fees.
4. The flag next to a name means that learner has fee lines the old system marked "not approved".

Record payment and Receipts come next. The administrator will be able to record and print too.


## Stage 9b: Record payment and Receipts

**Run on the clone:** `sql/028_payments.sql` (after 026 and 027). Safe to run twice.

**Record payment** (accountant, administrator, super administrator)
1. Type 2 letters of a name or a code. Pick the learner: you see what was billed, paid and still owed, and the parent's phone.
2. Enter the amount. **Full balance** fills what is owed. Choose Cash, Mobile Money or Bank Transfer. Mobile Money and Bank need a reference (it cannot be reused by another payment).
3. By default the money pays the oldest fee first. Switch on **Choose which fees this pays** to put amounts against fees yourself; the rest is shared automatically. Extra money stays as credit and is used on the next fees.
4. **Record payment** asks you to confirm, saves, and opens the receipt. A payment cannot be edited afterwards; a mistake is corrected with a reversal (coming next).
5. The same payment pressed twice within two minutes is refused. Payments are recorded only in the active year and never dated in the future.

**Receipts**
1. Today's receipts show first, with the totals for Cash, Mobile Money and Bank (the day's count). Use This week, This month, All year or your own dates.
2. Click a receipt to open it. **Print receipt** prints the A6 slip the old system used. The first print is the original; every later print says **DUPLICATE**. Prints are logged.
3. Put your logo at `assets/logo.png` and the school phone in the setting `school_phone` so they print on the receipt.


## Stage 9c: Waivers, reversals, statements, finance audit, dashboards

**Run on the clone, in this order:** `sql/029_finance_requests.sql`, then `sql/030_dashboards_finance.sql`. Both are safe to run twice.

**Fee waivers / Payment reversals** (accountant, administrator and super administrator ask; only the super administrator decides)
1. **New request**: find the learner, choose the fee (and the amount to waive) or the receipt to reverse, write the reason (at least 5 letters). It is refused if the amount is more than what is still due, if the fee already has a request waiting, or if the receipt is already reversed.
2. The super administrator sees **Approve** and **Refuse**. A refusal needs a reason. Approving a waiver lowers the balance; approving a reversal marks the receipt reversed (it stays in the list, struck through) and the balance goes back up. If the fee or the receipt changed since the request, approval stops with "out of date": refuse it and ask again.
3. The super administrator can approve their own request. Who asked and who decided are both shown.
4. The 37 waiver requests from the old system appear under Fee waivers as waiting.

**Statements:** find a learner, pick the year, **Print statement** (A4 with the logo). Reversed receipts are struck through. Carried-over amounts from 2025-2026 are labelled.

**Finance audit** (administrator and super administrator): each line says what happened in words, with who did it. Filter by period, type or search.

**Dashboards:** the finance dashboards and the school dashboard now read the new tables. Check that "Collected" and "Still owed" equal the totals on **Balances** for the same year (with no term chosen they must match exactly).

Not built yet: reminders to parents, the sidebar count of waiting requests, exports.

## Stage 10: Families
Run `sql/031_families.sql` on the clone first (after 012 and 026 to 030).
1. **Administrator or accountant:** open People > Families. The four cards show families, children, owing and no phone number. Try the chips and the search (family, parent, phone, child, code).
2. **Open a family:** it shows what the children owe together, each child's balance and the guardians with tap-to-call phones.
3. **Administrator or super administrator:** use Edit on a guardian or the family address, and Add guardian (choose which children). One main contact per child. Remove a link with Remove.
4. **Accountant:** the same page with no edit buttons and no national ID. A teacher is refused.
5. **Phone:** the cards stack and the forms become single column.

## Stage 11: Promotion and Second sitting
Run `sql/033_role_never_null.sql` first (security fix), then `sql/032_promotion.sql`.
1. **Promotion (administrator views, super administrator decides):** each class card has its promotion mark, second-sitting pass mark and the class it moves up to. Check the default "moves up to" for every class, and mark Primary 6 as the last class (learners graduate).
2. **Registration is automatic:** once the last term of the year has marks, learners below the promotion mark appear in Second sitting. Nothing to press.
3. **Second sitting:** the teacher of a core subject types the percentage (0 to 100) in her column and presses Enter. Other columns are read-only for her. When every core subject has a mark: average at or above the pass mark = moves up; below = repeats.
4. **Manual decision:** Show learners > Change. A reason is required and recorded.
5. **Promote this class:** needs the next year created in Years & terms with the classes added. Learners who are decided move; learners still in the second sitting are skipped. When they are decided, press **Promote the rest**.
6. **Undo:** removes that class's new-year enrolments. It is refused if fees already exist for them.
7. **Not done yet:** creating the new year's fee lines for promoted learners.

## Stage 11b: Create fee lines for a year
Run `sql/034_fee_generate.sql`. Super administrator: Finance > Fee structure > pick the year > **Create fee lines**. It shows a preview first (lines, learners, RWF, per fee type, and classes that have no price). Termly fees get a line per term, yearly fees one line, "once" fees only if the learner never had that fee. Existing lines are never repeated, so it is safe to press again after promoting more learners. Only mandatory, non-retired fee types are created.


## Stage 12: Carry-over, timetable, holiday session, communication and data tools
Run, in this order, on the clone: `sql/035_carryover.sql`, `036_timetable.sql`, `037_holiday_session.sql`, `038_communication.sql`, `039_data_tools.sql`. Then run `000_check_installed.sql`; it must return no rows.
1. **Carry balances forward (super administrator):** Balances > Carry balances forward. Choose the target year (and term), tick the learners, confirm. The unpaid fee lines are waived with the reason "Carried forward to <year>" and one new line is created in the new year. Undo from the history is refused once money was paid on the new line.
2. **Timetable:** the teacher opens My week; the administrator opens By class or By teacher (read only); the super administrator clicks a cell to set subject, teacher and room, and uses Add period and Copy from another year. A teacher or room that is already busy at that time is refused.
3. **Holiday session:** Enrolment (administrator): create a class, add subjects, add a teacher from the small "+ teacher" box, search a learner and Enrol. Marks (teacher assigned to the subject): New assessment, enter marks (Enter moves down, A for absent, autosave), Lock. Reports: pick the class, Print or CSV.
4. **Announcements and the bell:** the administrator writes an announcement to everyone, teachers, accountants, administrators or one person. The recipient's bell shows a red number within a minute. Notifications > Mark all read. Reminders are private; a reminder due today or overdue also counts on the bell.
5. **Export:** Data > Export (super administrator), Records > Export (administrator), Fees & balances > Export (accountant, finance kinds only). A CSV file downloads and opens in Excel.
6. **Import (super administrator):** Download template, fill 2 or 3 learners, choose the file. Look at the Ready / Problem / Exists list, then Import. Run it again with the same file: every row now says Exists.
7. **Backup (super administrator):** Download a backup now; the file name starts with school-backup. Then Check an older backup and choose that same file: it should say the row counts are the same. Passwords and sessions are not in the file.
8. **Interface control (super administrator):** switch a page off for teachers, sign in as a teacher in another window: the page is gone from the menu. Restore all brings it back.
9. **Audit log / System logs:** filter by date, person and action. Wording is plain, for example "Changed a learner".
10. **Transcripts:** search a learner, see each year's result and subjects, press Print.
11. **Help centre:** each role sees only its own sections; the search box filters the answers.
12. **Notes:** the interface switches apply at each person's next sign-in. Admin can view holiday marks but not enter them.


## Stage 13: Timetable builder (Teaching > Timetable builder)

Run `sql/040_timetable_builder.sql` after 036. The page is for the super administrator (builds) and the administrator (looks).

1. **Lessons per week tab:** press "Load the school's usual lessons". Lines are added for classes and subjects whose names match; nothing existing is overwritten. Check a few numbers, change one, press Save.
2. **Teachers:** each cell takes its teacher from Teaching > Assignments. A subject with no teacher is greyed out with "no teacher". Fix it under Assignments, then press Refresh (F5).
3. **Build tab:** pick a class and place lessons. Greyed options show the reason: all placed, daily limit, teacher busy in another class, afternoon only, teacher not free. A yellow edge means a warning only (too many in a row, Mathematics in the afternoon).
4. **Save this class** (or Save all). Open Teaching > Timetable: the same lessons appear there.
5. **Rules tab:** change a period time, add a teacher rule (for example only free from 14:20), save. Greyed options change at once.
6. **Check tab:** lists subjects short of lessons, rule breaks and warnings, with an Open button for each.
7. **Print / PDF** and **CSV:** a class, all classes, one teacher or all teachers; CSV as one row per lesson or as grids.
8. As the administrator the grid is read-only and there is no Save button.

## Stage 14: settings, approvals, exports, promotion history
Run `sql/041_approval_notices.sql`, `042_school_settings.sql` and `043_promotion_history.sql` on the clone (all safe to run twice).
1. **Approvals** (Overview): ask for a change to locked data as a teacher, then sign in as super admin. The bell shows "Approval needed". Approve one and refuse one with a reason. The teacher's bell tells her the result.
2. **School settings** (Settings): change the motto and press Save changes. A wrong phone number (for example `abc`) is refused with a plain sentence. The administrator sees the page only if you add it for that role; it is read-only for them.
3. **Print / PDF and CSV** buttons: Class register, Rankings, Statistics, Marks database, Attendance reports and Balances. Pick a class first on the register. Print opens the print window; choose Save as PDF. Check the header, the red cells and that wide tables turn landscape.
4. **Promotion** page: scroll to the bottom for **Earlier promotions**. It lists the old batches read-only. Nothing there can be undone.
5. Years & terms, Classes & subjects and Users & roles are now marked ready. Create a test year, class and account on the clone and look for anything that reads wrongly.


## Stage 15: sidebar and top bar
1. Sign in. The sidebar and top bar match the approved sample. The year and term in the sidebar are the active year and the term whose dates include today (or the latest started one).
2. Click the year pill, pick another year: the term changes to that year's current term, a toast appears, the page reloads, and a strip says you are looking at another period. "Back to the current period" returns.
3. Click outside a dropdown or press Escape: it closes.
4. Click a group's chevron to open it (one group open at a time). Click the group's name to see its pages as cards.
5. On a phone (or a window under 820 px wide): the menu hides. The hamburger or a swipe from the left edge opens it. Tap outside, press Escape or swipe left to close it.
6. Super admin: the user menu (top right) has Change password, theme, My devices, "View menu as", School settings, Help center and Sign out.

## Stage 16: bottom bar on phones
1. On a phone (or a window under 820 px wide) a bar with four pages and a Menu button sits at the bottom. On a computer it does not appear.
2. Open a page three times or more. After the next sign-in it is one of the four.
3. Open the menu on a phone: each page has a small pin. A pinned page always stays in the bar (up to four).
4. Scroll down: the bar slides away. Scroll up: it returns. Tap a text box: it hides while you type.
5. Record payment and Record attendance keep their Save bar above the bottom bar.


## Stage 18: holiday mode (run `sql/044_holiday_mode.sql` after 028, 034 and 037)

When today is between two terms the menu, colours and pages change by themselves. The period pill reads `T1 Holidays` (full name `Term 1 Holidays` in the list). The Holiday / Term button under the term pill switches between the two views.

1. **Fee type:** Fee structure > edit a fee type > switch on *Charged for holiday coaching*, then set its price per class. It is never created for the whole school.
2. **Register:** Holiday enrolment > *Register Primary 3 to 6* (after the term has ended). Everyone lands on Holiday approvals as *Waiting*, with the fee beside the name. Nothing is in any balance yet.
3. **Approve:** Holiday approvals > select learners (or none, to act on all) > *Register with fees*, *Register only* or *Reject*. Check Balances: only approved fees appear.
4. **Pay first:** Record payment for a waiting learner > turn on *Choose which fees this pays* > the holiday fee is listed as *waiting for approval*. Paying it approves the place.
5. **Manual:** Holiday enrolment > open a class > *Add learners*: pick by term class or search, tick *Charge the holiday fee*. Registered at once.
6. **Next holiday:** *Copy from last holiday* copies classes, subjects and teachers, never learners or marks.
7. **Teachers:** Holiday marks entry > only your own subjects. Holiday marks database, class register and report cards follow the same class and period.


## Stage 19: confirming reports, locked marks, notices and second sitting (run `sql/045_report_locks_notices.sql` after 044)

1. **Confirm reports** (administrator or super administrator): choose a class and a report. *Review & lock* shows how many marks are entered and who is missing. Confirm, and the marks become view-only. The teachers, class teacher and administrators get a notice such as "NATSON confirmed the End of term report of PRIMARY 5 and locked 6 assessments".
2. **Locked marks:** in Marks database a locked cell is view-only. A teacher or administrator sends a request; the super administrator approves it. The teacher then gets "mark changed from 45 to 47".
3. **Term end:** the day after a term's end date all of its marks lock by themselves, and everyone is told once.
4. **Second sitting:** it starts after the End of term report cards of the last term are confirmed. Learners below the class promotion mark are registered by the system. *Second sitting enrolments* lets an administrator add or remove others with a reason. The subject teachers enter percentages on *Second sitting marks*; *Second sitting marks database* and *Second sitting class register* are read-only views.
5. **Holidays:** on *Holiday report cards*, *Confirm and lock* closes the holiday marks of a class. Only the super administrator can reopen them.
6. **Bell:** every action above, and every newly registered learner, writes a notice for the people concerned.

7. **Annual card decisions** (run `sql/046_card_decisions.sql`): print an annual card. *First decision* ticks Promoted or 2nd sitting from the class promotion mark. *Final decision* ticks Promoted or Repeated once the second sitting has its marks (or the administrator has decided), and stays empty while it is waiting.
