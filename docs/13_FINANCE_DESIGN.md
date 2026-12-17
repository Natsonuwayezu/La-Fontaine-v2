# Finance: design for your decision

Nothing is built yet. This is what I found in your data, what I propose, and 8 questions only you can answer.
All figures are from your clone (`SCHOOL_TEST_DATABASE`), read-only.

---

## 1. What your data says today

| Fact | Figure |
|---|---|
| Fee types in the old catalogue | 15 (3 are old duplicates, see below) |
| Price list rows (type × class × year) | 172 |
| Fee lines (what each learner owes) | 2,463: **333** for 2025-2026, **2,130** for 2026-2027 |
| Payments | 359 receipts, **17,488,700 RWF**, from 25 May to 10 Oct 2026 |
| Payment methods | Cash 351, Mobile Money 5, Bank transfer 3 |
| Reversals, credits, allocations | **none used** (all three old tables are empty) |
| Receipt numbers | `RCP-YYYYMMDD-NNNN`, no duplicates |
| Fully waived fee lines | 101 lines, 2,205,000 RWF. Partly waived: 7 lines, 188,000 RWF |
| Waiting for approval | 37 requests (all pending), 143 fee lines marked "not approved" |

### The one real problem: paid amounts do not match the receipts

The old system stores "paid" in two places: on each fee line, and as receipts. They do not agree.

| Year | "Paid" on fee lines | Receipts | Difference |
|---|---|---|---|
| 2026-2027 | 8,908,700 | 8,908,700 | **0** (all 139 receipts match) |
| 2025-2026 | 10,265,000 | 8,580,000 | **1,685,000** across **74 learners** |

In all 74 cases the fee line says more was paid than the receipts show, and never the other way round. So 2026-2027 is clean, and 2025-2026 has a gap you will want to explain once (see question 1).
Also: 1 learner has paid more than they owe.

### Duplicate fee types

Three old types are used only in 2025-2026 and have an active replacement in 2026-2027:

| Old (2025-2026) | New (2026-2027) |
|---|---|
| School Fees (Minerval), 133 lines | School Fees (Tuition), 327 lines |
| Field Trips, 133 lines | School Trip, 328 lines |
| School Supplies, 0 lines | School Materials, 321 lines |

I will **not merge them**. They stay as "retired" types, so last year's figures stay exactly as they were.

---

## 2. The idea: money in is the truth, everything else is calculated

**Payments are never edited and never deleted.** A mistake is corrected by a *reversal* (a new record that says why), so the receipt number stays in the books. "Paid" is never typed on a fee line. It is always calculated from the payments, so the two can never disagree again.

```
Balance of a learner  =  fee lines (after waivers)  −  valid payments
Credit on account     =  a balance below zero (the learner has paid ahead)
```

---

## 3. Proposed tables (new, clean, start with `_` like the others)

| Table | What it holds |
|---|---|
| `_fee_types` | The catalogue: name, kind (tuition, meals, uniform…), how often (termly, yearly, once), compulsory or optional, retired yes/no |
| `_fee_prices` | Price of a fee type for a class in a year |
| `_fees` | One line per learner per fee: year, term, type, amount, due date, waiver amount and reason, status (active, cancelled). Lines are never deleted; a wrong one is *cancelled* with a reason |
| `_payments` | One receipt: receipt number, learner, year, amount, method, reference (mobile money or bank), date, received by, status (valid or reversed) |
| `_payment_allocations` | Which fee line each receipt paid, so a statement can say "Lunch: paid, Uniform: 3,000 left" |
| `_payment_reversals` | Reversal of a receipt: who asked, who approved, reason, date. One per receipt |
| `_fee_requests` | Requests waiting for approval: waiver, cancel a line, reverse a receipt (same idea as Approvals for locked marks) |

Money is stored in whole francs (no cents).

---

## 4. Rules I will build in

1. **Receipt number**: `RCP-YYYYMMDD-NNNN`, counted per day, as today. Printing again shows "DUPLICATE" on the receipt.
2. **A receipt needs**: a learner, an amount above 0, a method, and a reference for mobile money or bank transfer. Cash needs no reference.
3. **A payment goes to the active year.** A closed year refuses new receipts. A correction to a closed year goes through Approvals.
4. **Which fee does a payment pay?** Oldest due date first, then in the order of the catalogue. The accountant can choose another fee before saving ("this was for Uniform").
5. **Waivers and reversals are requests.** The accountant asks, the super administrator decides. Both show who asked, who decided, why, and the old and new amounts.
6. **Paying ahead** becomes a credit and is used first when the next fee lines are created.
7. **Everything is in the audit log**: receipts, reversals, waivers, changes to a price.
8. **The administrator sees everything and changes nothing**, as with marks.

---

## 5. Who can do what

| Action | Accountant | Administrator | Super admin |
|---|---|---|---|
| Record a payment, print a receipt | ✔ | ✔ | ✔ |
| Ask for a waiver or a reversal | ✔ | | ✔ |
| Approve a waiver or reversal | | | ✔ |
| Set fee types and prices | | | ✔ |
| See balances, statements, reports | ✔ | ✔ | ✔ |
| Teachers | no access to finance | | |

---

## 6. Pages, in the order I would build them (each one testable alone)

| # | Page | For | What you can test |
|---|---|---|---|
| 1 | **Fee structure** | super admin, accountant (view) | Fee types and the price of each for every class |
| 2 | **Balances** | accountant, administrator | Who owes what, filter by class and term, sort by amount; phone numbers to call |
| 3 | **Record payment** and **Receipts** | accountant, administrator | Find a learner, enter the amount, choose the fee, save, print the receipt |
| 4 | **Statements** | accountant, administrator | One learner: every fee, every payment, the balance. Printable for the parent |
| 5 | **Fee waivers** and **Payment reversals** | accountant asks, super admin decides | Request, approval and the effect on the balance |
| 6 | **Finance audit** | administrator | Every change in money, who and when |
| 7 | **Reminders** | accountant | A list of parents to remind, with the amount, ready to copy or print |

The two dashboards (accountant and finance) get the new figures at the end, the same way the attendance dashboards did.

---

## 7. Moving your old data in

- Fee types, prices, fee lines and receipts are copied as they are, in the same way as marks and attendance, safe to run twice.
- The 2025-2026 gap (1,685,000 RWF, 74 learners) is shown as a clearly named entry, not hidden (question 1).
- A report at the end lists what was copied, what was not, and each learner whose balance changed.

---

## 8. Decisions

**All 8 recommendations accepted (17 Dec 2026).** Two changes from the user: there are **three payment methods** (Cash, Mobile Money, Bank Transfer; a reference is required for mobile money and bank, not for cash), and the **administrator can also record payments and print receipts**.

The original questions, for the record:

Each has my recommendation first. Answer by number, even just "all yes".

1. **The 2025-2026 gap of 1,685,000 RWF (74 learners).** Show it as a "carried over from the old system" payment on each of those 74 learners, with a review list for the accountant? *Recommended: yes. The alternative is to leave last year's balances wrong.*
2. **Fee lines marked "not approved" (143, of which 131 are from 2025-2026 with 1,832,000 RWF already paid).** What did "approved" mean in the old system? *I would treat them as normal lines in the balance and list them separately for review.*
3. **The 37 pending approval requests.** Bring them over as open waiver requests for you to decide, or drop them? *Recommended: bring them over.*
4. **Who approves waivers and reversals?** Super administrator only, or the administrator too? *Recommended: super administrator only.*
5. **How is a payment shared across fees?** Automatic (oldest first) with the option to choose, or always chosen by the accountant? *Recommended: automatic with the option to choose.*
6. **Receipt paper.** A5, A4, or a narrow 80 mm till roll? *Recommended: A5 with the school header and logo, like the report card.*
7. **Mobile money and bank.** A reference is required for these two. Right? *Recommended: yes.*
8. **Paying ahead.** Keep it as credit and use it automatically when next term's fees are created? *Recommended: yes.*

When you have answered, I'll write the SQL and build page 1 (Fee structure) and page 2 (Balances), so you can look at real figures before we touch receipts.
