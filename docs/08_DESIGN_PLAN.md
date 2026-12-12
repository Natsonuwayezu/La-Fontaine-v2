# 08 — Design plan: login, loader, frame, dashboards, menu

Nothing here is built. This is what I would design first, based on what you described.

## 1. Login: 3 steps on the glowing card
Keep the neon glow card. Change its content.

**Step 1 — Who are you?**
- School logo in place of the house icon (taken from the school settings, so a logo change needs no code change).
- School name, a short welcome line, and a language or theme switch if you want one.
- Three large buttons: **Administrator**, **Teacher**, **Accountant**.

**Step 2 — Your details**
- Teacher and Accountant: username and password.
- Administrator: password only. The system decides from the password whether it belongs to an admin or the super admin.
- A back link returns to step 1. A wrong-password message does not say which part was wrong. After 8 wrong tries the account is locked for 15 minutes (same rule as today and as the admin portal).

**Step 3 — Super admin only**
- If the password is the super admin's, a fingerprint or face check follows. First use on a device sets the device up.
- Admins, teachers and accountants never see this step.

**Then: the loader.** A branded screen with a progress bar and plain steps ("Loading school settings… classes… students…"), then it opens the user's own dashboard. If something fails, it says which step failed and offers "Try again" instead of a blank screen.

Things I need from you: the logo file, the welcome text (English only, as decided?), and whether Step 1's buttons should show all three roles always.

## 2. App frame
- Sidebar grouped by task, a top bar with the school name, the active term, the user and a theme switch.
- Works on a phone as well as a PC. Dark and light themes, as on the other sites.
- Every popup, message and button follows one set of components, so every page looks like the same product.

## 3. What gets loaded after sign-in (and where to keep it)
- If calculations move into the database (07), the browser needs far less data: settings, years, terms, classes and subjects always, then each page asks for what it needs.
- Keeping student data in `localStorage` has two problems: a 5 MB limit, and the data stays on a shared school computer after someone leaves. I recommend **IndexedDB** for the loaded data, cleared at sign-out and after the idle timeout, and `localStorage` only for small preferences (theme, last role chosen).
- Teachers load only their own classes. That also protects other classes' data.

## 4. Dashboards, one per role
| Role | First screen |
|---|---|
| Super admin | School overview, system health, pending approvals, feature switches shortcut |
| Admin (supervisor) | Reviews: marks progress per class, report status per period, attendance rate, fee collection, pending requests |
| Teacher | My classes, assessments not yet entered, attendance today, my timetable |
| Accountant | Collections today and this term, overdue, pending approvals, recent payments |

## 5. "Interface control" (super admin)
A page where the super admin can: switch menu items and features on or off per role, change the dashboard blocks per role, set the school name, logo and welcome text, and choose default theme. It reads and writes `_feature_flags` and `_settings` (07).

## 6. Proposed menu (shorter than v2's 68 items)
1. **Overview:** dashboard
2. **People:** students, families, enrolment, archive, promotion
3. **Academics:** assessments, marks entry, marks database, class register, annual register, report cards, rankings, statistics, transcripts, second sitting
4. **Attendance:** record, reports
5. **Teaching:** teachers, assignments, timetable
6. **Finance:** payments, receipts, fees, waivers, reversals, balances, statements, audit
7. **Holidays:** enrolment, marks, reports
8. **Communication:** announcements, reminders, notifications
9. **Data:** bulk import and export, backup
10. **Settings (super admin):** years and terms, classes, subjects and report profiles, users and roles, interface control, system logs
11. **Help**
Tell me what you would move, merge or remove.

## 7. Roles, as a first sketch (to redraw later, per D6)
- **Super admin:** everything, including backend, permissions, layouts, views, feature switches, backup, logs.
- **Admin (supervisor):** view all academic, attendance and finance data; print and approve (fee approvals, change requests); no marks entry; no user or system settings.
- **Teacher:** marks entry for their own subjects, attendance and registers for their own classes.
- **Accountant:** finance, learners' fee status.

## 8. Order of design work
1. Login card (3 steps) and the loader.
2. App frame, menu and the four dashboards.
3. One page pattern for tables and forms (the student list is a good example).
4. The report card in the portal design (midterm, end of term, annual, welcoming) and the register.
5. Interface control and role pages.
I'd deliver each as a clickable page you can open and change, then we write the real code from the approved design.
