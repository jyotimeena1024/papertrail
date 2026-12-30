# PaperTrail

An order tracker for an operations team, with a status page for customers.

Live demo: https://papertrail-orders-ufwa.onrender.com (customer page at [/status](https://papertrail-orders-ufwa.onrender.com/status))

It runs on a free plan, so the first visit can take about a minute to load. The data goes back to the sample orders whenever the site restarts.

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

The rules left some gaps, so I had to pick:

- An order on hold keeps its original due date, because the customer is still waiting. It can be late or at risk like any other.
- Late and at risk look only at the due date. The customer's needed-by date is shown next to it and used in the pick list.
- The API accepts three moves: advance, hold and release. You can't ask it for a particular stage, so you can't skip one.
- Each move also sends the stage the user was looking at. If someone else has already moved the order, the server refuses. A double click can't move an order twice either.
- "In stage since" restarts when an order goes on hold and again when it comes off.
- History uses the pretend date with the real clock time, in UTC.

The sample data had a few oddities:

- PT-1003 has capitals and a trailing space in its email. Emails are cleaned up when they're loaded and when a customer types one.
- PT-1009 is on hold with no reason, so the app shows "No reason recorded". New holds must have one.
- PT-1007 and PT-1008 look like the same order entered twice. I kept both and flagged them, since a person should decide.
- PT-1006 came in on a Saturday, so its day 1 is Monday.
- The sample orders start with an empty history because the app didn't make those changes.

Customers never see hold reasons, staff names, history, the needed-by date or other orders. A wrong reference and a wrong email give the same message, so nobody can use the page to find out which orders exist.

## Part 2: which 10 orders?

The "Today's pick list" page shows 10 orders, each with a reason and a next step.

Each open order gets a deadline: its due date, or the customer's needed-by date if that is sooner. The earliest deadline goes first, and ties go to the order closest to finished. Submitted and on-hold orders drop to the bottom unless their deadline has passed or is within 2 working days. She is waiting on someone else for those, so they only earn a slot when a chase is urgent.

It would pick badly after a bad week. Ten orders that are already late would fill the list, and an order due today that could still be on time would be missed.

Before building more, I'd ask her:

- Is it worse to leave a late order even later, or to let a new one become late?
- How long does each step take? A 5-minute dispatch and an hour of document checks both use one slot today.
- Does chasing an issuing office actually speed it up?
- Which customers can't move their date, such as those with a visa appointment?

## A tool that was new to me

I hadn't used Prisma before this project. AI tools wrote the first version of the Prisma code here.

The two tables, orders and their history, are described in [prisma/schema.prisma](prisma/schema.prisma). Prisma generates a typed client from that file, so a misspelled column shows up as a type error. The SQL that creates the tables is in [prisma/migrations/](prisma/migrations), and both `npm run dev` and the API tests apply it.

The most useful part is in `moveOrder` in [src/server/orders.ts](src/server/orders.ts). It saves the order and its history row in one transaction, so you never get one without the other. It uses `updateMany` with the expected stage in the filter. If the order has already moved, no row matches and the move is refused.

Versions were the awkward bit. The newest `prisma` command-line tool was version 8, but the newest client and SQLite adapter were 7.10.1, so all three are pinned to 7.10.1.

## How I used AI

I used Claude Code and Google's Antigravity (Gemini). Claude read the brief, wrote the design and reviewed the code. Antigravity wrote most of the first version of the app and its tests from that design. Claude then fixed what the review found and wrote this README.

To check it, Claude recalculated the due dates and pick order with a separate script and ran the tests and build from a clean copy. It also sent rule-breaking requests to the API and used the pages in a browser at phone, tablet and desktop widths.

One thing the AI got wrong: the first pick list said "tomorrow" for any deadline one working day away. On a Friday with a Monday deadline, that's wrong. It now says "1 working day away", and a test covers it.

## Unfinished, and what's next

- The operations pages have no login. The brief didn't ask for one, but anyone who can open the app can see and move orders, so it needs one before real use.
- The status page doesn't limit attempts. Someone who knows an email could keep guessing references.
- There are no automated browser tests.
- `npm audit` reports 4 high-severity warnings from a MySQL driver inside Prisma's command-line tool. This app uses SQLite. The offered fix is Prisma 8, which had no matching SQLite adapter when this was built.

Next, I'd have the operations lead try the pick list for a week and change the order based on what she says.
