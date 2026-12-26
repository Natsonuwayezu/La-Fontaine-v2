# Feedback log (user messages of 25-26 Dec 2026). Every line is a rule or a defect to fix. Do not ask the user to repeat any of it.

## Standing UI rules (apply to every page, built or not yet built)
1. Controls are compact. No big selector for one value. No year selector inside a page (the sidebar chooses the year; pages send p_year: null).
2. The top bar has NO "Jump to a page". It has small Back and Forward buttons (kit style). Back = where you were. After going back, Forward appears to return. Small enough for phones.
3. Pagination (Students, Payments, any long list of learners not in one class) uses the kit Next button and its mirrored Previous button, small.
4. Kit buttons are used where the user named them: Download (report cards, exports, backup fill), Send (save marks, send requests, notifications, announcements, submit), Next (pagination), Refresh (top-right corner, small), Search bar, Checkbox, File upload (bulk import, restore), Power switch (control center, user roles), Published card, Upcoming card (attendance), Expanding card.
5. Download PDF is NOT Print. The Export button opens a list: Print, Download PDF, CSV. Report cards: Print one, Print all, Download one, Download all.
6. Filters on list pages (Students etc.) live in a Filters button next to search (like Finance), not in a row of selectors.
7. Tables of a whole class or list show every row on the page. Never a box with its own vertical scroll. Horizontal scroll only. Sticky one-line names. Applies to Confirm reports too.
8. Class register and Marks database cells use grading colours.
9. Names: first name first, everywhere.
10. Top bar user pill shows the full name and the full role. No role descriptions ("Full control of the school system") anywhere; they waste space.
11. No dark leaking shadow at the left edge of pages.
12. Dashboard KPI cards: fixed grid, every card keeps its size and place. Detail opens as a smooth glass overlay/drawer (data sliding up and down) without moving the other cards. Only cards that really have extra detail expand. Style: the glassy sample card the user uploaded (cards.html).
13. Dashboard panels: no big empty gaps; rows align.

## Data rules
14. Class lists are term-accurate. Last year, Term 1, P4 with 9 learners shows those 9. Term 2 with 11 shows 11. A learner enrolled later never appears in an earlier term or year. Applies to registers, report cards, marks sheets, statistics, rankings, everywhere.
15. Super admin actions go through approvals too: an auto-approved record (who, what, old value, new value, reason) in Approvals > Approved. Every approved item has Reverse / Restore.
16. Every marks change by super admin notifies the subject teacher, the class teacher and admin, and is logged. Same for lock, approve, register learner, etc.: every action notifies who it concerns and leaves a log.

## Known defects seen in screenshots (26 Dec)
- Students page shows the word "null" after the status chips; year select inside the page; five selectors in a row.
- Dark gradient strip on the left edge of pages.
- Confirm reports table sits in a small scroll box.
- Class register of a past term lists learners who joined later.
- User pill truncated ("Natson (Super"), menu shows role description.
- Dashboard: expanded KPI card re-flows siblings, large empty areas under charts.
- Export button used everywhere instead of the kit Download / Send buttons.
