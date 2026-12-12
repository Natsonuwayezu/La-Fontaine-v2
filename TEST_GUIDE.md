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
