# Sidebars by role

One menu design per role. Pages are listed once in `js/pages/registry.js`; each role's layout says which pages it sees and how they are grouped. A page's "who may open it" comes from these layouts, so the menu and the permission cannot disagree. The database still enforces everything; hiding a menu item is never the protection.

**To look at a menu while designing a page:** user menu → **View menu as** → Administrator, Teacher or Accountant. A gold note appears above the sidebar. Only the sidebar changes, not what the database allows. **Exit** (or "My own menu") brings yours back.

Pages marked * are built. Every other page is planned: the super administrator sees it dimmed with "soon"; the role itself does not see it until it is built.

## Super administrator (11 groups)
Overview: Dashboard*, Approvals* · People: Students, Families, Promotion · Academics: Assessments, Marks entry, Marks database, Class register, Annual register, Report cards, Rankings, Statistics, Transcripts, Second sitting · Attendance: Record, Reports · Teaching: Teachers, Assignments, Timetable · Finance: Finance dashboard*, Record payment, Receipts, Fees, Waivers, Reversals, Balances, Statements, Finance audit · Holidays: Enrolment, Marks, Reports · Communication: Announcements, Reminders, Notifications · Data: Import, Export, Backup & restore · Settings: Years & terms*, Classes & subjects*, Users & roles*, Interface control, System logs · Help.

## Administrator: the supervisor (10 groups)
Reviews and oversees. Never enters marks or takes registers.
```
Overview        Dashboard*
Learners        Students · Families · Promotion (prepares; super admin confirms)
Academics       Marks database · Class register · Annual register · Report cards · Rankings · Statistics · Transcripts · Second sitting
Attendance      Attendance reports
Teaching        Teachers · Assignments · Timetable
Finance         Finance dashboard* · Receipts · Fees (approves the accountant's proposals) · Waivers · Reversals · Balances · Statements · Finance audit
Holidays        Enrolment · Marks · Reports
Communication   Announcements · Reminders · Notifications
Records         Audit log (everything except account and security events)
Help            Help centre
```
Not here on purpose: Approvals of locked-data changes (super administrator only), Assessments, Marks entry, Record attendance, Import, Settings.

## Teacher (7 groups)
Her own classes and subjects only.
```
Overview           Dashboard*
My classes         Students (her classes) · Timetable (hers)
Marks & reports    Assessments · Marks entry · Marks database (hers) · Class register (class teacher only) · Annual register (class teacher only) · Second sitting
Attendance         Record attendance (class teacher) · Attendance reports
Holidays           Marks · Reports
Communication      Announcements · Notifications
Help               Help centre
```
A subject teacher sees only her subject and no class ranking. A class teacher may enter marks for all subjects of her class (logged) and sees a "fees cleared" badge if the super administrator switches it on.

## Accountant (6 groups)
The finance office: money, fees, and the guardians to contact.
```
Overview           Dashboard* · Finance dashboard*
Payments           Record payment · Receipts · Reversals (requests)
Fees & balances    Fees (proposes; admin approves) · Waivers (requests) · Balances · Statements
Learners           Students · Families (name, code, class, guardian name and phone only)
Communication      Reminders (fee reminders) · Announcements · Notifications
Help               Help centre
```

## Same page, different person
Pages are built once and adapt to who opens them:
| Page | Administrator | Teacher | Accountant |
| --- | --- | --- | --- |
| Students | all learners, full record | only her classes | name, code, class, guardian name and phone |
| Class register | any class, read only | her classes | not in the menu |
| Report cards | any class, print | not in the menu | not in the menu |
| Timetable | whole school | only her lessons | not in the menu |
| Attendance reports | whole school | her classes | not in the menu |
| Fees | approves | not in the menu | proposes |

## Changed from before
- Approvals is now the super administrator's alone (it was listed for the administrator).
- The Audit log is new, for the administrator.
- Each role has its own group names and order (for example "My classes" and "Marks & reports" for teachers, "Payments" and "Fees & balances" for the accountant).
- Teachers and accountants no longer share one list of Students and Families with everyone; the page itself limits what each role sees.


## Changes, 15 December
- **Teacher:** Report cards removed. Class register and Annual register show only for a teacher who is the class teacher of a class in the active year, and only for that class.
- **Enrolment and Archive:** removed from the menus. "Add student" on the Students page is the enrolment, and the Transferred / Inactive chips are the archive. The pages stay in the registry, so they can come back.
- **Holidays → Reports (teacher):** left as it was. Tell me if it is a report card and should go too.
