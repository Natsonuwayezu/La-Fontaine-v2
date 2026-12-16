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
