# La-Fontaine v3 - Super admin pages: proposed ASCII wireframes

Status: **proposal, nothing is built**. Figures are example data. Names such as NATSON and Ganza are the test accounts. Follows `08_DESIGN_PLAN.md` (section 4 dashboards, section 5 interface control, section 6 menu, section 8 design order) and the look of the July 2026 mockups (dark navy sidebar and top bar, light page area, blue accent, DM Sans and Syne).

How to read: `[ Button ]` is a button, `[x]` / `[ ]` a checked / empty box, `[v]` a dropdown, `[#####.....]` a progress bar, `[+]` / `[-]` an expandable menu group. Each page is described under its wireframe: what it is for, what each block shows, and the rules.

Pages in this document:

1. Entry: login step 3 and the loader
2. App frame (sidebar and top bar)
3. Dashboard (desktop and phone)
4. Approvals
5. Users and roles
6. Interface control
7. Years and terms
8. Classes, subjects and report profiles
9. Backup and data
10. System logs and health
11. Open decisions

## 1. Entry: login step 3 and the loader

Steps 1 and 2 are in `08_DESIGN_PLAN.md` section 1. Step 3 only appears when the password entered belongs to the super admin.

```
+--------------------------------------------+
|             [ SCHOOL LOGO ]                |
|           ECOLE LA FONTAINE                |
|                                            |
|    Step 3 of 3 - Confirm it is you         |
|                                            |
|             .------------------.           |
|            (    FINGERPRINT     )          |
|             '------------------'           |
|    Touch the sensor or look at the camera  |
|                                            |
|    [ Use device passcode ]       [ Back ]  |
+--------------------------------------------+
```

```
+--------------------------------------------+
|             [ SCHOOL LOGO ]                |
|    Welcome back, NATSON                    |
|                                            |
|    [##########..........]  45%             |
|                                            |
|    [x] School settings                     |
|    [x] Years, terms and classes            |
|    [>] Users and permissions...            |
|    [ ] Dashboard figures                   |
|                                            |
|    If a step fails:                        |
|    "Dashboard failed" [ Try again ]        |
+--------------------------------------------+
```

| Block | What it does | Rules |
| --- | --- | --- |
| Biometric step | Fingerprint or face check through the device (passkey). First use on a device registers it. | Only the super admin sees it. Admin, teacher and accountant go straight to the loader. A device passcode is the fallback. 8 wrong tries lock the account for 15 minutes. |
| Loader | Loads school settings, years, terms, classes, users and the dashboard figures, one named step at a time. | A failed step is named, with "Try again". Never a blank screen. Nothing about students is loaded here; each page asks for its own data. |

## 2. App frame

```
+----------------------------------------------------------------------------+
| [logo] ECOLE LA FONTAINE   2026-2027 > Term 1 [v]  [sun][bell 3] NATSON [v]|
+------------------------+---------------------------------------------------+
| OVERVIEW               | Breadcrumb: Overview / Dashboard                  |
|  > Dashboard           |                                                   |
|    Approvals (5)       | [ PAGE CONTENT AREA ]                             |
| PEOPLE            [+]  |                                                   |
| ACADEMICS         [+]  | Top bar: school name and logo come from           |
| ATTENDANCE        [+]  | the settings (no code change to rename).          |
| TEACHING          [+]  |                                                   |
| FINANCE           [+]  | Term badge: shows the active term.                |
| HOLIDAYS          [+]  | Changing it is admin / super admin only.          |
| COMMUNICATION     [+]  |                                                   |
| DATA              [+]  | Bell: approvals and alerts.                       |
| SETTINGS          [-]  |                                                   |
|    Years & terms       | User menu: profile, theme, sign out.              |
|    Classes & subjects  |                                                   |
|    Users & roles       |                                                   |
|    Interface control   |                                                   |
|    System logs         |                                                   |
| HELP                   |                                                   |
+------------------------+---------------------------------------------------+
```

| Block | What it shows | Rules |
| --- | --- | --- |
| Sidebar | 11 groups from the proposed menu in `08` section 6. The super admin sees every group. Each group opens and closes. | What each role sees is set on the Interface control page, not in code. Active page highlighted. On a phone it becomes a bottom bar plus a "More" sheet. |
| Top bar | School logo and name, active term badge, theme switch, bell, user menu. | Dark and light themes. The bell counts pending approvals and alerts. |
| Page area | One page at a time, with a breadcrumb. | Every page uses the same components (cards, tables, popups, buttons) so all pages look like one product. |

## 3. Dashboard

First screen of the super admin (`08` section 4: school overview, system health, pending approvals, feature switches shortcut).

```
+----------------------------------------------------------------------+
| Dashboard                         Sat 12 Dec 2026         [ Refresh ]|
+----------------------------------------------------------------------+
| STUDENTS         STAFF            FEES - TERM 1    ATTENDANCE TODAY  |
| 292 active       12 active        62% collected    96% present       |
| 13 transferred   2 inactive       2.1M outstanding 4 classes < 90%   |
+----------------------------------------------------------------------+
| PENDING APPROVALS (5)                          [ Open Approvals ]    |
|   3 fee waivers   1 payment reversal   1 marks change                |
|   Oldest waiting: 2 days                                             |
+----------------------------------------------------------------------+
| SYSTEM HEALTH                                  [ Open System logs ]  |
|   Database: OK                 Last backup: today 02:00 (OK)         |
|   Sign-ins today: 31           Failed sign-ins (24h): 2              |
|   Security checks: 0 problems                                        |
+----------------------------------------------------------------------+
| MARKS PROGRESS BY CLASS (Term 1)                                     |
| NURSERY 1     [##########]  100%                                     |
| PRIMARY 1     [#########.]  92%                                      |
| PRIMARY 5     [######....]  61%                                      |
| PRIMARY 6     [####......]  43%                                      |
|   ... 6 more classes                    [ Open Marks database ]      |
+----------------------------------------------------------------------+
| FEATURE SWITCHES (shortcut)           [ Open Interface control ]     |
|   Marks entry [on]   Holidays module [off]   Parent portal link [on] |
+----------------------------------------------------------------------+
| RECENT ACTIVITY                                                      |
|   09:41  Ganza approved waiver #1                                    |
|   09:10  teacher1 entered P5 Maths marks (31 learners)               |
|   08:10  NATSON signed in (fingerprint)                              |
+----------------------------------------------------------------------+
| QUICK ACTIONS [Add user] [Back up now] [Lock Term 1] [Preview as]    |
+----------------------------------------------------------------------+
```

Phone layout (same blocks, stacked, bottom navigation):

```
+------------------------------------+
| = ECOLE LA FONTAINE      NATSON v  |
+------------------------------------+
| Dashboard   2026-2027 > Term 1     |
|                                    |
| STUDENTS 292       STAFF 12        |
| FEES 62%           ATTEND. 96%     |
+------------------------------------+
| PENDING APPROVALS (5)      [ Open ]|
| System health: all OK              |
| Last backup: today 02:00           |
+------------------------------------+
| MARKS PROGRESS                     |
| P1 [#########.] 92%                |
| P5 [######....] 61%                |
| P6 [####......] 43%                |
+------------------------------------+
| [Add user] [Back up] [Lock term]   |
+------------------------------------+
| [Home][People][Marks][Money][More] |
+------------------------------------+
```

| Block | What it shows | Where the figures come from | Actions |
| --- | --- | --- | --- |
| Four figures | Students (active, transferred), staff, fee collection for the term, attendance today | Computed in the database (one summary query per block), never in the browser | Tap a figure to open its page |
| Pending approvals | Count by type, oldest waiting | Approval requests table | Open Approvals |
| System health | Database status, last backup, sign-ins, failed sign-ins in 24 hours, security checks | Backup records, sign-in log, a database check | Open System logs |
| Marks progress | Per class, share of expected marks entered for the active term | Marks and assessments per class | Open Marks database |
| Feature switches | The on/off state of the main features | Feature flags | Open Interface control |
| Recent activity | Latest 5 audit entries | Audit log | none |
| Quick actions | Add user, back up now, lock a term, preview as another role | Same actions as their own pages | Each asks for confirmation |

States: loading shows grey placeholders; a block that fails shows its own "Try again" and the other blocks still work; an empty school (new year) shows setup steps instead of zeros.

## 4. Approvals

Shared with the admin. The super admin can also override a decision. Every decision is written to the audit log with who, when and why.

```
+----------------------------------------------------------------------+
| Approvals                                  [Type v] [Search........] |
+----------------------------------------------------------------------+
| [ Fee waivers 3 ] [ Reversals 1 ] [ Marks changes 1 ] [ Promotion 0 ]|
+----------------------------------------------------------------------+
| #   Request                     By          Detail         When      |
| 1   Waiver - Student A (P4)     Accountant  45,000 RWF     2 h ago   |
| 2   Waiver - Student B (P6)     Accountant  120,000 RWF    5 h ago   |
| 3   Waiver - Student C (N2)     Accountant  30,000 RWF     Yesterday |
| 4   Reversal - receipt 1042     Accountant  80,000 RWF     Yesterday |
| 5   Marks change - P5 Maths     teacher1    14 -> 41 / 50  2 days    |
+----------------------------------------------------------------------+
| SELECTED: #2 Waiver - Student B (P6)                                 |
| Reason given: "Sponsor letter attached"        [ View attachment ]   |
| Balance before: 310,000    After approval: 190,000                   |
| Earlier waivers this year for this student: 2                        |
|                                                                      |
| [ Approve ]   [ Reject... ]   [ Ask for more information ]           |
+----------------------------------------------------------------------+
```

| Block | What it shows | Rules |
| --- | --- | --- |
| Type tabs | Waivers, payment reversals, marks changes after a lock, promotion decisions, with counts | A tab with 0 stays visible |
| Request list | One row per request: what, who asked, detail, age | Oldest first; rows older than 3 days are highlighted |
| Detail panel | Reason, attachment, balance before and after, history for this student | Reject needs a reason. Approve applies the change through a database function, not from the browser |
| Audit | Each decision records approver, time and reason | Cannot be edited or deleted |

## 5. Users and roles

Super admin only. One person can hold several roles (for example teacher and super admin).

```
+----------------------------------------------------------------------+
| Users & roles                      [ + Add user ] [Search.........]  |
+----------------------------------------------------------------------+
| Name                  Username   Roles        Status  Last sign-in   |
| Natson (Super Admin)  NATSON     Super admin  Active  Today 08:10    |
| Ganza (Admin)         Ganza      Admin        Active  Yesterday      |
| Sample Teacher 1      teacher1   Teacher      Active  3 days ago     |
| Sample Teacher 2      teacher2   Teacher      Active  3 days ago     |
| Sample Accountant     accountant Accountant   Active  5 days ago     |
| ... 12 more                                                          |
+----------------------------------------------------------------------+
| Row actions: [ Edit ] [ Reset password ] [ Deactivate ] [ Sessions ] |
+----------------------------------------------------------------------+
| WHAT EACH ROLE MAY DO (first sketch, to confirm)                     |
| Permission                Super   Admin   Teacher   Accountant       |
| Marks entry               yes     no      own       no               |
| Attendance and registers  yes     view    own       no               |
| Report cards              yes     print   own class no               |
| Fees and payments         yes     view    no        yes              |
| Approvals                 yes     yes     no        request          |
| Users, settings, backup   yes     no      no        no               |
+----------------------------------------------------------------------+
```

| Block | What it shows | Rules |
| --- | --- | --- |
| User table | Name, username, roles, status, last sign-in | Search and filter by role. Deactivating keeps all history. Nobody is ever deleted |
| Add / edit | Name, username, email, roles, and for teachers the classes and subjects | A new user gets a one-time password and must change it at first sign-in |
| Reset password | Sets a new one-time password | Written to the audit log. Old sessions end |
| Sessions | Devices signed in, with a sign-out button | Super admin devices show their biometric setup |
| Role summary | The permission sketch from `08` section 7 | Read-only here. The real switches are on Interface control |

## 6. Interface control

What each role sees and how the school looks. Reads and writes the feature flags and settings tables.

```
+----------------------------------------------------------------------+
| Interface control                      Preview as: [Admin v] [ Open ]|
+----------------------------------------------------------------------+
| [ Features & menu ]  [ Dashboard blocks ]  [ Branding ]              |
+----------------------------------------------------------------------+
| Feature                   Super   Admin   Teacher  Accountant        |
| Marks entry               [x]     [ ]     [x]      [ ]               |
| Attendance record         [x]     [ ]     [x]      [ ]               |
| Report cards              [x]     [x]     [x]      [ ]               |
| Rankings                  [x]     [x]     [ ]      [ ]               |
| Payments and receipts     [x]     [x]     [ ]      [x]               |
| Waivers (request)         [x]     [x]     [ ]      [x]               |
| Holidays module           [ ]     [ ]     [ ]      [ ]               |
| Bulk import / export      [x]     [ ]     [ ]      [ ]               |
| Announcements             [x]     [x]     [x]      [ ]               |
+----------------------------------------------------------------------+
| BRANDING                                                             |
|   School name:   [ ECOLE LA FONTAINE ..............]                 |
|   Logo:          [ Upload ]   (login, loader, top bar, reports)      |
|   Welcome text:  [ Welcome back ......................]              |
|   Default theme: (o) Dark  ( ) Light       Language: [ English v ]   |
+----------------------------------------------------------------------+
| [ Save changes ]   [ Discard ]       Changes apply at next sign-in   |
+----------------------------------------------------------------------+
```

| Block | What it does | Rules |
| --- | --- | --- |
| Features and menu | A grid of feature by role. Switching a cell on or off shows or hides the menu item and blocks the action in the database | The super admin column cannot be fully turned off. Every change goes to the audit log |
| Dashboard blocks | Choose and order the blocks on each role's dashboard | Same grid idea, with a drag handle |
| Branding | School name, logo, welcome text, default theme, language | One place. The login card, loader, top bar and reports read from it |
| Preview as | Opens the app as another role without signing out | Read-only, with a banner "Previewing as Admin - \[ Exit \]". Changes are not saved while previewing |

## 7. Years and terms

```
+----------------------------------------------------------------------+
| Years & terms                                      [ + New year ]    |
+----------------------------------------------------------------------+
| Year        Status    Terms           Actions                        |
| 2025-2026   Closed    3 locked        [ View ]                       |
| 2026-2027   ACTIVE    1 open, 2 next  [ Edit ] [ Lock term ]         |
| 2027-2028   Draft     0               [ Edit ] [ Delete ]            |
+----------------------------------------------------------------------+
| TERMS OF 2026-2027                                                   |
| Term      Start         Mid-term      End           State            |
| Term 1    2026-09-07    2026-10-20    2026-12-18    Open             |
| Term 2    2027-01-04    2027-02-15    2027-04-09    Next             |
| Term 3    2027-04-26    2027-06-01    2027-07-16    Next             |
+----------------------------------------------------------------------+
| BEFORE LOCKING TERM 1                                                |
|   [x] All assessments locked                                         |
|   [x] Marks complete for every class                                 |
|   [ ] Report cards printed                                           |
|   [ ] Fees reconciled for the term                                   |
|   [ ] Attendance complete                                            |
|                                                                      |
| [ Lock Term 1 ]  (needs every box ticked, or a written reason)       |
+----------------------------------------------------------------------+
```

| Block | What it shows | Rules |
| --- | --- | --- |
| Year list | Every year with its state: draft, active, closed | Exactly one active year. A closed year is read-only |
| Terms | Dates for each term and its mid-term, and whether it is open, next or locked | Names are always "Term 1/2/3". Start, mid-term and end dates are required (today some years have none) |
| Lock checklist | Checks done by the database before a term can be locked | Locking is reversible only by the super admin, with a reason in the audit log |
| New year | Creates the next year with its three terms and copies classes | Does not move students. Promotion does that |

## 8. Classes, subjects and report profiles

```
+----------------------------------------------------------------------+
| Classes, subjects & report profiles                                  |
+----------------------------------------------------------------------+
| [ Classes ]  [ Subjects ]  [ Report profiles ]                       |
+----------------------------------------------------------------------+
| Class         Level     Capacity  Learners  Class teacher            |
| NURSERY 1     Nursery   30        27        (not set)                |
| PRIMARY 1     Primary   40        38        Teacher name             |
| PRIMARY 5     Primary   40        36        Teacher name             |
| PRIMARY 6     Primary   40        35        Teacher name             |
| ... 6 more                                                           |
+----------------------------------------------------------------------+
| [ + Add class ]   Row actions: [ Edit ] [ Archive ]                  |
+----------------------------------------------------------------------+
| SUBJECTS TAB (preview)                                               |
| Code    Name                  Level     Mid/Test  Exam               |
| MATH    Mathematics           Primary   50        50                 |
| ENG     English               Primary   50        50                 |
|                                                                      |
| REPORT PROFILES TAB (preview)                                        |
| Shown on report as  Subjects included      Test  Exam  Core          |
| Languages           English + Kinyarwanda  50    50    yes           |
+----------------------------------------------------------------------+
```

| Block | What it shows | Rules |
| --- | --- | --- |
| Classes | Name, level, capacity, learners, class teacher | A class with learners cannot be deleted, only archived. Over-capacity is a warning, not a block |
| Subjects | Code, name, level, maximum marks for tests and exams | Changing a maximum after marks exist asks for confirmation and is logged |
| Report profiles | How subjects are grouped and shown on report cards | Used by the report-card calculation in the database. Per year, so an old report never changes |

## 9. Backup and data

```
+----------------------------------------------------------------------+
| Backup & data                                                        |
+----------------------------------------------------------------------+
| BACKUP                                                               |
|   Last backup: today 02:00 - OK - 18.4 MB          [ Back up now ]   |
|   Schedule: daily 02:00      Keep: 30 days          [ Change ]       |
|                                                                      |
| Date              Type        Size        Status    Actions          |
| 12 Dec 02:00      Automatic   18.4 MB     OK        [ Download ]     |
| 11 Dec 02:00      Automatic   18.3 MB     OK        [ Download ]     |
| 09 Dec 15:22      Manual      18.1 MB     OK        [ Download ]     |
+----------------------------------------------------------------------+
| RESTORE   [ Restore from backup... ]   (type RESTORE to confirm)     |
+----------------------------------------------------------------------+
| IMPORT / EXPORT                                                      |
|   [ Import students ] [ Import marks ] [ Import fees ]               |
|   [ Export students ] [ Export marks ] [ Export fees ]               |
|   Every import shows a preview with errors before anything is saved. |
+----------------------------------------------------------------------+
```

| Block | What it shows | Rules |
| --- | --- | --- |
| Backup | Last backup, schedule, retention, history | Backups are stored outside the school computer. A failed backup raises a red alert on the dashboard and on the bell |
| Restore | Restores a chosen backup | Super admin only. Makes a safety backup first. Typed confirmation. Written to the audit log |
| Import | Upload a sheet, map columns, preview rows with errors, then confirm | Nothing is saved until the preview is accepted. Duplicates are matched on student code |
| Export | Spreadsheet of students, marks or fees for the chosen year | Contains personal data, so each export is logged with who and when. Whether downloads are allowed per role is set on Interface control |

## 10. System logs and health

```
+----------------------------------------------------------------------+
| System logs & health                                                 |
+----------------------------------------------------------------------+
| [ Activity ] [ Sign-ins ] [ Errors ] [ Security checks ]             |
+----------------------------------------------------------------------+
| Filter: [User v] [Action v] [Table v] [From..] [To..]    [ Export ]  |
+----------------------------------------------------------------------+
| Time    User        Action            Detail                  Source |
| 09:41   Ganza       Approved waiver   Student B (P6), 120,000 App    |
| 09:10   teacher1    Entered marks     P5 Maths, 31 rows       App    |
| 08:10   NATSON      Signed in         Fingerprint, phone      App    |
| 02:00   system      Backup            18.4 MB, OK             Auto   |
+----------------------------------------------------------------------+
| SECURITY CHECKS                                                      |
|   [x] Row level security on every table                              |
|   [x] Every table has at least one policy                            |
|   [x] No test or default passwords in use                            |
|   [x] Last backup under 24 hours old                                 |
|   [ ] 2 failed sign-ins in 24 hours (review)    [ Open Sign-ins ]    |
+----------------------------------------------------------------------+
```

| Block | What it shows | Rules |
| --- | --- | --- |
| Activity | Who did what, on which record, when | Written by the database, so it cannot be skipped by the app. Read-only, never edited |
| Sign-ins | Successful and failed sign-ins, lockouts, devices | A lockout can be cleared here by the super admin |
| Errors | Problems reported by the app, with page and user | Replaces silent failures. The dashboard shows the count |
| Security checks | Automatic checks run by the database | Any failed check turns the dashboard's health block red |

## 11. Open decisions for the super admin pages

1. **Admin login.** Named accounts (Ganza has his own username and password) or password-only as in `08` section 1? Users and roles is drawn for named accounts.
2. **Who approves.** Both admin and super admin, as drawn, or the super admin only for waivers over an amount?
3. **Biometric.** Passkey on any registered device with a passcode fallback, as drawn. Is a second registered device allowed?
4. **Backups.** Daily at 02:00, kept 30 days. Is that right, and where should copies be stored outside the school?
5. **Downloads.** Should the admin or accountant ever be allowed to export, or only the super admin?
6. **Roles per person.** Is "teacher and super admin" for the same person acceptable, as drawn?
7. **Language.** English only, as in `08`, or English and Kinyarwanda later?
