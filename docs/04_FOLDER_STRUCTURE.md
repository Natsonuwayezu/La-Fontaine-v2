# 04 — Folder structure and "replace only" deployment (proposal)

Goal: you upload only the files that changed, into the same folders, and nothing else breaks.
Hosting: static files on Cloudflare Pages (same way as the parent and admin sites).

## 1. Rules that make "replace only" safe
1. **One page = one JS file + one CSS file.** A fix to Class Register touches `js/pages/class-register.js` (and maybe its CSS), nothing else.
2. **Shared code is small and stable** (`js/core/`, `js/lib/`). Those change rarely; when they do, I say so and list every page affected.
3. **No file is generated.** What I send is exactly what is deployed. No build step, no single big file.
4. **Every file starts with a header:** purpose, tables used, version and date, so you always know what you hold.
5. **Cache-busting by one number.** `index.html` loads every file as `file.js?v=<build>`. When I send a changed file I also send the `index.html` line, or one small `version.js` that holds the number, so browsers never serve an old copy.
6. **The service worker is the danger for this workflow.** v2's `sw.js` caches the app shell by a manual `CACHE_VERSION` that must be bumped on every deploy. If it isn't, users keep old files. Proposal: leave the offline and PWA layer out of the first builds, and add it back at the end with a safe network-first rule for `js/` and `css/`.
7. **One page cannot break another.** Each page registers itself in `js/pages/registry.js` with a name and a file. If a page file fails to load, only that page shows an error.

## 2. Folder tree
```
/                                  (site root on Cloudflare Pages)
├── index.html                     the app shell: login screen, frame, loads core
├── version.js                     one number, bumped on each export (cache-busting)
├── sw.js                          offline/PWA — later, off at first
├── site.webmanifest
├── 404.html
├── assets/
│   ├── logo.png                   school logo (also stored in school_settings)
│   ├── favicon / icons
│   └── fonts/                     only if we self-host fonts
│
├── css/
│   ├── tokens.css                 colours, spacing, fonts (light + dark)
│   ├── base.css                   reset, typography
│   ├── layout.css                 frame, sidebar, topbar, grid
│   ├── components.css             buttons, cards, tables, forms, modals, toasts, badges
│   ├── print.css                  A4/A5 print rules for registers and report cards
│   └── pages/<page>.css           one small file per page, loaded with the page
│
├── js/
│   ├── core/                      loaded on every page, in this order
│   │   ├── config.js              project URL, public key, table-name map, constants
│   │   ├── api.js                 the only code that talks to the database; sends the session key
│   │   ├── auth.js                sign-in, session, roles, idle timeout, biometric device key
│   │   ├── permissions.js         who can open which page and do which action
│   │   ├── state.js               small shared data cache (years, terms, classes, subjects)
│   │   ├── router.js              opens a page by name, loads its files, handles errors
│   │   ├── ui.js                  toasts, confirm popups, loaders, empty states
│   │   └── utils.js               dates, numbers, escaping, formatting
│   ├── lib/                       shared engines, used by many pages
│   │   ├── marks-rules.js         one place for the marks rules (test, exam, ★, red, absent)
│   │   ├── report-engine.js       builds the report cards (midterm, term, annual, welcoming)
│   │   ├── ranking.js             totals, positions, 1er sur 10 / 1st of 10
│   │   ├── qr.js                  QR drawing from student_qr_tokens
│   │   ├── print.js               print and "all learners in a class"
│   │   ├── export.js              Excel/CSV exports
│   │   └── guard.js               DevTools guard (admin and school system)
│   ├── pages/                     one file per page, named like its menu id
│   │   ├── registry.js            list of pages: id, title, icon, roles, file, stage
│   │   ├── login.js
│   │   ├── dashboard.js
│   │   ├── settings-years.js      academic years and terms
│   │   ├── settings-classes.js    classes, per-year names
│   │   ├── settings-subjects.js   subjects and per-year report profiles
│   │   ├── settings-school.js     school name, logo, contacts
│   │   ├── users.js               accounts and roles (super admin)
│   │   ├── students.js, student-profile.js, enroll.js, families.js, archive.js, promotion.js
│   │   ├── assessments.js, marks-entry.js, marks-database.js, marks-import.js
│   │   ├── class-register.js, annual-register.js
│   │   ├── report-cards.js, transcripts.js, rankings.js, statistics.js, second-sitting.js
│   │   ├── attendance-entry.js, attendance-reports.js
│   │   ├── teachers.js, assignments.js, timetable.js
│   │   ├── finance-*.js           payments, receipts, fees, waivers, reversals, statements, audit
│   │   ├── holidays-*.js          enrolment, marks, reports
│   │   └── notifications.js, announcements.js, reminders.js, bulk.js, backup.js, logs.js, help.js
│   └── i18n/                      texts if we add French later (en.json first)
│
├── sql/                           numbered files we run ourselves, never edited after running
│   ├── 001_policies_core.sql
│   ├── 002_roles_super_admin.sql
│   └── ...
├── docs/                          these MD files, structure, decisions, change log
└── tests/                         optional; marks rules and positions
```

## 3. "If I change X, replace Y"
| Change | Replace |
|---|---|
| Bug or layout in one page | that page's `.js` (and its `.css`) |
| Colours, dark theme, fonts | `css/tokens.css` |
| A table or column name | `js/core/config.js` (and the page if it uses a new column) |
| A marks rule (red, ★, absent) | `js/lib/marks-rules.js` — affects registers, cards, ranking; I will list them |
| Report card design | `js/lib/report-engine.js` and `css/print.css` |
| Who can open a page | `js/pages/registry.js` and `js/core/permissions.js` |
| New page | its file, plus `registry.js` |
| Any export | `version.js` (the cache number) |
| Database change | a new numbered file in `sql/`; you run it on the test database first |

## 4. Roles in the app (to confirm)
Today's v2 code knows three roles: `admin` (12 checks), `teacher`, `accountant`. It has **no** `super_admin` anywhere, so a super admin would be treated as an unknown user. The clone already allows the role. I'd add one rule in `permissions.js`: super_admin can do everything an admin can, plus the extra things below.

| Capability | super_admin | admin | accountant | teacher |
|---|---|---|---|---|
| Dashboards | all | all | finance | own classes |
| Students, families | all | all | view | own classes, view |
| Enter / edit marks | all | all | no | own subjects, unlocked assessments |
| Registers, report cards | all | all | no | own class |
| Finance | all | all | record and view | no |
| Reverse a payment, finance audit | yes | proposed: no | no | no |
| Users, roles, passwords | yes | proposed: no | no | no |
| Academic year lock, term close | yes | proposed: no | no | no |
| Backup and restore | yes | no | no | no |
| System logs, API settings | yes | no | no | no |
| Delete a student, roll back a promotion | yes | proposed: no | no | no |
| Close or open database policies | yes (via SQL) | no | no | no |
The "proposed: no" cells are my suggestion; you decide the real split.

## 5. Sign-in behaviour
- One password box on the school system, as in the admin portal: the typed password decides the account. (Today the SMS asks for a role, username and password; tell me which you want.)
- 8 wrong tries lock the account for 15 minutes. Idle timeout and a 12-hour maximum, as on the admin portal.
- Biometric: super admin must confirm with fingerprint or face (device passkey); others password only. Same rule as the admin portal.

## 6. Page registry — how "testable while incomplete" works
`registry.js` lists every page with `stage` and `status`: `ready`, `draft` or `planned`.
- `ready`: in the menu and fully usable.
- `draft`: in the menu for super admin only, tagged "draft", so you can test unfinished work without teachers seeing it.
- `planned`: not in the menu. Opening its address shows "not built yet".
You test each export alone; nothing depends on pages that don't exist.

## 7. What I need you to confirm
1. Is this folder tree what you want, or do you prefer fewer and larger files (for example one `js/pages/academics.js`)? I recommend one file per page.
2. Should the offline/PWA layer stay out until the end? (Recommended.)
3. The capability table in section 4: which "proposed: no" cells are wrong?
4. Sign-in: single password box (like the admin portal) or role + username + password (like today)?
5. Menu names and order: keep v2's groups (Dashboard, Attendance, Students, Academics, Holidays, Finance, Staff, Bulk, Settings, Help) or change them?
6. Do you want the school system under its own address (for example `sms.ecoleslafontaine.com`) separate from the parent and admin sites?


---
## Revision 2 (after your answers, 2026-12-12)

**CSS (your point is right).** v2 has about 37,000 lines of CSS, so a handful of files is not enough. Revised layout:
```
css/
  tokens.css                  colours, spacing, fonts, light and dark
  base.css, layout.css
  components/                 one file per component family
    buttons.css forms.css tables.css cards.css modals.css toasts.css badges.css
    tabs.css sidebar.css topbar.css loaders.css empty-states.css pagination.css alerts.css
  pages/<page>.css            only for pages that need their own rules; loaded with the page
  print/                      register.css  report-card.css  receipt.css  statement.css
```
Inline CSS inside JS stays only for values that change with the data (a colour from a grade, a bar width). Full style blocks inside JS files are not recommended: they cannot be cached or reviewed on their own and they make print styles hard.

**Hosting.** The code is in GitHub `Natsonuwayezu/La-Fontaine-v2` and deploys to `portal.ecoleslafontaine.com`. To keep the live address untouched while we rebuild, I suggest a branch (for example `rebuild`). Cloudflare Pages normally gives every branch its own preview address, which we use for testing. The branch is merged to `main` only at cutover. I cannot push to GitHub from here, so you put the files in the repo and commit them.

**Database.** New tables use the `_` prefix (see 07). The `sql/` folder holds the numbered files you run.

**The skeleton.** A zip with this folder tree and header-only files is delivered with this revision, so you can unzip it into the repo.
