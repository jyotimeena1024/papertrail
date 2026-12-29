# PaperTrail

An order tracker for an operations team, with a status page for customers.

## Run it

Needs Node.js 22.12 or newer in the 22 line, or 24 or newer (built on 24.12). No database server or `.env` file.

```bash
npm install
npm test
npm run dev
```

`npm run dev` creates the SQLite database, loads the sample orders and starts the app at http://localhost:3000. Restarting keeps your changes. To start again, stop the app and delete `dev.db`.

| Page | Address |
|---|---|
| All orders | `/` |
| Today's pick list (Part 2) | `/today` |
| One order: details, moves, history | `/orders/PT-1002` |
| Customer status page | `/status` (try `PT-1001` with `asha.menon@example.com`) |

"Today" is 11 January 2027. Change `TODAY` in [src/config.ts](src/config.ts), which also holds the service targets.

## Where things are

- `src/domain/`: the rules, as plain functions with no database or clock.
- `src/server/orders.ts`: the only code that changes orders.
- `src/app/`: pages and API routes.
- `tests/`: the rules, and the API against a temporary database.

## Choices I made

**Rules**

- **On hold does not stop the clock.** The customer is still waiting, so a held order can be late or at risk.
- **Late and at risk use the due date only.** The customer's needed-by date is shown beside it and affects the pick list.
- **Moves are "advance", "hold" and "release".** The API has no way to ask for a particular stage, so skipping one isn't possible.
- **Each move says which stage the user was looking at.** If someone else moved the order first, the server refuses. This also stops a double click moving it twice.
- **"In stage since" restarts** when an order goes on hold and when it comes off.
- **History times** use the pretend date with the real clock time, in UTC.

**Data**

- **PT-1003** has capitals and a space in its email. Emails are tidied when loaded and when a customer types one.
- **PT-1009** is on hold with no reason. It shows "No reason recorded". New holds must have one.
- **PT-1007 and PT-1008** look like one order entered twice. Both are kept and flagged, since a person should decide.
- **PT-1006** arrived on a Saturday, so its day 1 is Monday.
- Sample orders start with an empty history, because the app didn't make those changes.

**What customers don't see:** hold reasons, staff names, history, the needed-by date and other orders. A wrong reference and a wrong email get the same message, so nobody can use the page to find out which orders exist.

## Part 2: which 10 orders?

The **Today's pick list** page shows 10 orders, each with a reason and a next step.

**How it picks.** Each open order gets a deadline: its due date, or the customer's needed-by date if that is sooner. The earliest deadline goes first, and ties go to the order closest to finished. Submitted and on-hold orders drop to the bottom unless their deadline has passed or is within 2 working days. She is waiting on someone else for those, so they are only worth a slot when a chase is urgent.

**Where it picks badly.** After a bad week, 10 orders that are already late would fill the list. An order due today, which could still be on time, would be missed.

**What I'd ask her first**

- Is it worse to leave a late order later, or to let a new one become late?
- How long does each step take? A 5-minute dispatch and an hour of document checks both use one slot today.
- Does chasing an issuing office actually speed it up?
- Which customers can't move their date, such as those with a visa appointment?

## A tool that was new to me

**Prisma.** I had not used it before this project. AI tools wrote the first version of the Prisma code here.

What it does in this app:

- [prisma/schema.prisma](prisma/schema.prisma) describes the two tables, orders and their history. Prisma generates a typed client from it, so a misspelled column is a type error.
- [prisma/migrations/](prisma/migrations) holds the SQL that creates the tables. `npm run dev` and the API tests both apply it, so they use the same structure.
- `moveOrder` in [src/server/orders.ts](src/server/orders.ts) saves the order and its history row in one transaction, so neither is saved without the other. It uses `updateMany` with the expected stage in the filter: if the order has already moved, no row matches and the move is refused.

One trap in the setup: the newest `prisma` command-line version was 8, while the newest client and SQLite adapter were 7.10.1. All three are pinned to 7.10.1 so they match.

> **TODO (write this yourself):** how you learned it, and one thing that confused you.

## How I used AI

- **What it did.** Claude (in Claude Code) read the brief, wrote the design and reviewed the code. Google's Antigravity (Gemini) wrote most of the first version of the app and its tests from that design. Claude then fixed what the review found and drafted this README.
- **What was checked.** Claude recalculated the due dates and pick order with a separate script, ran the tests and build from a clean copy, sent rule-breaking requests to the API, and used the pages in a browser at phone, tablet and desktop widths.
- **What it got wrong.** The first pick list said "tomorrow" for any deadline one working day away, which is wrong on a Friday when the deadline is Monday. It now says "1 working day away", and a test covers it.

> **TODO (write this yourself):** what you personally checked or changed.

## Unfinished, and what's next

- **No login on the operations pages.** The brief didn't ask for one, but anyone who can open the app can see and move orders. It needs one before real use.
- **No limit on status page attempts.** Someone who knows an email could keep guessing references.
- **No browser tests.** The pages were checked by hand.
- **`npm audit` reports 4 high-severity warnings.** They come from a MySQL driver inside Prisma's command-line tool. This app uses SQLite. The offered fix is Prisma 8, which had no matching SQLite adapter when this was built.
- **Next:** try the pick list with the operations lead for a week, then change the order based on her answers.

**Time spent:** TODO

**Video:** TODO
