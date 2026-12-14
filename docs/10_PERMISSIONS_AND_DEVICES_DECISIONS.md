# Permissions and devices: decisions

Decided 13 Dec 2026 on top of the other chat's proposal (`Permissions - who can do what`). Where this file and that proposal differ, this file wins.

## Locked data (your rule, now built in `sql/009_locked_edits.sql`)
- Year/term data can only change while its year is **active and open** and its term is **active and not locked**. An upcoming term, a completed term (unless the setting `allow_edit_completed_terms` is on), a closed year, a locked term and a locked row all refuse the write in the database (message starts with `LOCKED:`).
- A change wanted anyway becomes a **request**: who asked, what, old value, new value, why it was locked, and the reason. Nothing touches real data.
- Only the **super administrator** approves or refuses. Approval applies the change through the one door the database allows and the audit trail records it. If the value changed in the meantime, the request closes as "out of date" and must be asked again.
- Every page that holds term data attaches the same guard and registers its table in `_edit_targets`. Marks, assessments, attendance and fee lines will do this when they are built.
- The super administrator is the only one who can approve, and today there is one, so he can approve his own request. It stays visible: the request shows who asked and who decided.

## The 12 questions from the proposal
| # | Decision |
| --- | --- |
| 1 | Marks after a lock: the teacher asks, the super administrator approves the request (old and new value shown), the database applies it. The teacher never re-enters, the admin never touches marks. |
| 2 | Class teacher may enter marks for all subjects of her class. The entry is logged "entered by class teacher for subject X". |
| 3 | A subject teacher sees only her subject, not the class ranking. |
| 4 | Class teacher gets a "fees cleared / not cleared" badge, no amounts. Off by default; switch it on in Interface control. |
| 5 | Promotion: admin prepares, super administrator confirms. |
| 6 | Fee amounts: accountant proposes, admin approves. |
| 7 | Import: super administrator only. |
| 8 | Attendance: class teacher edits today and the last 3 school days; older days by request. |
| 9 | Admin reads the audit log, except account and security events. |
| 10 | Every waiver needs approval. |
| 11 | One person can hold several roles: a `_user_roles` table, rights are the union, role switcher in the top bar. Built with Users & roles. |
| 12 | Accountant sees learner name, code, class, guardian name and phone only. |

Class teacher is a link between a teacher and a class for one year, not a separate account. Everything is enforced in the database; hiding a menu item is never the protection.

## Add another device (kept for Users & roles and the sign-in function)
For super-administrator sign-in, which asks for a fingerprint or face on a registered device:
1. On a device that is already confirmed, user menu > **Add another device** shows a one-time code, valid 10 minutes, usable once.
2. On the new device, after the password, step 3 offers "Use a code from another device". The code lets that device register its own fingerprint or face.
3. The user menu lists registered devices with **Remove**. Maximum 3 devices. Removing the last one is refused so the account cannot lock itself out.
4. Everything is logged: code created, code used, device added, device removed, with who and when.
Built in Stage 2: `sql/010`, the `sms-passkey` function, the sign-in step 3 and the user menu. Needs a real device to test.
