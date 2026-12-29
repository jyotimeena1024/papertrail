# PaperTrail

Order tracking for an operations team, plus a customer status page.

- Stack: TypeScript (strict), Next.js App Router, Prisma 7.10.1 on SQLite (better-sqlite3 adapter), Vitest. Plain CSS. No UI library.
- Commands: `npm install`, `npm run dev` (migrates and seeds first), `npm test`, `npm run typecheck`, `npm run build`.
- `src/config.ts` is the only place that knows today's date, the service targets and the at-risk window.
- `src/domain/` is pure: no database, no React, no clock. Dates are `YYYY-MM-DD` strings, handled in UTC.
- `src/server/orders.ts` is the only code that writes orders. Each write saves the order and its history row in one transaction.
- API routes are thin: validate input, call `src/server/orders.ts`, map errors to HTTP codes.
- The customer page only receives the object built by `toCustomerView`. Never pass it an order row.

See `docs/design.md` for the rules and why they were chosen.
