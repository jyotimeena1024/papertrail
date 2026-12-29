# Design

## Rules

**Due date.** The order's received date is day 0. Each following Monday to Friday counts one, and the due date is the day the service target is reached. Public holidays are ignored.

**Late.** Not delivered, and the due date is before today.

**At risk.** Not delivered, not late, and the due date is today or within the next 2 working days.

**On hold.** The clock keeps running, because the customer is still waiting. A held order can be late or at risk.

**Customer's needed-by date.** Shown beside the due date. It does not change late or at risk, which the brief defines by due date. It does affect the daily pick list.

**Moves.** Three actions: `advance`, `hold`, `release`. There is no "set stage to X" call, so skipping or going backwards cannot be asked for.
- `advance`: any stage except Delivered and On hold.
- `hold`: any stage except Delivered and On hold. Needs a non-blank reason. Stores the stage it left.
- `release`: only from On hold. Returns to the stage it left.
- Every action needs a non-blank name, and the stage the caller believes the order is in. If the order has moved since, the server answers 409, so a double click cannot advance an order twice.

**History.** One row per change made in the app: when, who, action, from, to, reason. Sample orders start with no rows; nothing is invented for them.

## Untidy data

- Emails are trimmed and lower-cased when loaded and when a customer types one (PT-1003).
- PT-1009 is on hold with no reason. It is loaded as it is and shown as "No reason recorded".
- PT-1007 and PT-1008 look like one order entered twice. Both are kept and each is flagged as a possible duplicate, because deleting a real order is worse than showing a spare one.
- PT-1006 was received on a Saturday, so day 1 is Monday.

## Customer page

Shows: reference, service, a plain sentence about the stage, progress, and the expected date. If the due date has passed, it says so and gives the date we missed, instead of showing an expected date that is already gone. Never shows: staff names, history, hold reasons, the needed-by date, other orders, or internal words such as "late" and "at risk". A wrong reference and a wrong email give the same answer. The email is sent in a POST body, not in the address.

## Daily pick list (Part 2)

1. Each open order gets a deadline: the earlier of its due date and the customer's needed-by date.
2. Orders waiting on somebody else (Submitted, On hold) go to the bottom unless that deadline is past, today or within 2 working days. She cannot move those along herself, but a close deadline is worth a chase.
3. The rest are sorted by deadline, earliest first. Ties go to the order nearest completion (a held order counts as furthest away), then by reference.
4. Show 10, each with a reason and a suggested next step.
