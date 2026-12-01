# Tandem

Tandem is a calm, private spending tracker for couples. It combines a shared
transaction ledger, household budgets, month-by-month trends, and spending
insights in one responsive, installable web app.

> **Money, in sync - without the spreadsheets.**

## Features

- **Shared households:** create or join a two-person household with a unique invite code.
- **Expense and income tracking:** add transactions manually with categories, notes, payer, and date.
- **Personal and joint payments:** record who paid or mark an expense as paid from a joint account.
- **Monthly dashboard:** compare spending, income, net cash flow, budget balance, and joint spending.
- **Category budgets:** set monthly ceilings and see spending progress, remaining budget, and over-budget categories.
- **Recurring transactions:** schedule weekly, fortnightly, monthly, quarterly, or yearly expenses and income. Fixed items can post automatically; variable bills can wait for a confirm or skip.
- **Upcoming bills:** see what is due now and over the next 30 days on the dashboard and the recurring page, with confirm/skip, pause/resume, edit, and delete controls.
- **Spending insights:** review 3-, 6-, or 12-month trends, cash flow, savings rate, merchants, categories, and weekdays.
- **Ledger filters:** search and filter transactions by month, category, payer, and transaction type.
- **CSV import:** detect common date, description, amount, category, and transaction-type columns; supports comma, semicolon, and tab delimiters.
- **Household settings:** update the household name and currency, view the invite code, edit profiles, or leave a household.
- **Secure sessions:** password-based authentication with signed, HTTP-only session cookies.
- **Progressive Web App:** install Tandem on supported devices and use an offline fallback page.
- **Dark, responsive interface:** purpose-built layouts for desktop and mobile screens.

## Built with

- [Next.js 16](https://nextjs.org/) with the App Router
- [React 19](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [MongoDB](https://www.mongodb.com/) with the official Node.js driver
- [Tailwind CSS 4](https://tailwindcss.com/)
- [Lucide React](https://lucide.dev/)
- [Zod](https://zod.dev/) and [bcryptjs](https://github.com/dcodeIO/bcrypt.js)
- [JOSE](https://github.com/panva/jose) for signed session tokens
- Service Worker and Web App Manifest APIs

## Requirements

- Node.js 20 or later
- npm
- A local MongoDB server or MongoDB Atlas cluster

## Getting started

### 1. Clone the repository

```bash
git clone https://github.com/josephallwin1996/spendanalyser.git
cd spendanalyser
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy the example file:

```bash
cp .env.example .env.local
```

On Windows PowerShell, you can instead use:

```powershell
Copy-Item .env.example .env.local
```

Configure `.env.local`:

```dotenv
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=tandem
AUTH_SECRET=replace-with-a-long-random-string
CRON_SECRET=replace-with-another-long-random-string
```

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string for a local server or Atlas. |
| `MONGODB_DB` | No | Database name. Defaults to `tandem`. |
| `AUTH_SECRET` | Yes | Secret used to sign session cookies. It must be at least 16 characters. |
| `CRON_SECRET` | No | Protects `/api/cron/recurring`. Leave unset to disable the endpoint; the app still catches up when it opens. |

Generate a strong session secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Start MongoDB

For a local MongoDB installation, start the MongoDB service and make sure the
value of `MONGODB_URI` points to it. For MongoDB Atlas, use the Atlas connection
string and ensure network access is allowed for the development machine.

### 5. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The app automatically creates the required MongoDB indexes on first use.

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Create an optimized production build. |
| `npm run start` | Serve the production build. |
| `npm run lint` | Run ESLint across the project. |
| `npm test` | Run the domain and recurrence unit tests with `tsx --test`. |

Run lint, tests, and build checks before submitting changes:

```bash
npm run lint
npm test
npm run build
```

## Application pages

| Route | Purpose |
| --- | --- |
| `/` | Public landing page. |
| `/login` | Sign in to an existing account. |
| `/signup` | Create a Tandem account. |
| `/onboarding` | Create a household or join one with an invite code. |
| `/dashboard` | Monthly overview, spending pace, budgets, and recent activity. |
| `/transactions` | Search, filter, add, edit, delete, and import transactions. |
| `/recurring` | Schedule recurring expenses and income, confirm or skip due bills, and manage paused rules. |
| `/budgets` | Configure category budgets for the selected month. |
| `/insights` | Explore 3-, 6-, or 12-month spending trends. |
| `/settings` | Manage profile, household, currency, and invite settings. |

## CSV import format

The CSV importer is header-based and supports common aliases such as `date`,
`transaction date`, `description`, `merchant`, `amount`, `value`, `category`,
and `type`.

A basic import file can look like:

```csv
date,description,amount,category,type
2026-11-27,Grocery market,64.50,groceries,expense
2026-11-26,Salary,2500.00,income,income
```

The importer:

- requires date, description, and amount columns;
- accepts `YYYY-MM-DD`, numeric date forms, and parsable date strings;
- recognizes income values such as `income`, `credit`, and `received`;
- recognizes expense values such as `expense`, `debit`, and `payment`;
- detects CSV, semicolon, and tab delimiters;
- parses decimal and thousands separators used in common bank exports;
- skips invalid or incomplete rows and reports how many were skipped.

## Recurring transactions

Recurring items are available from `/recurring` and the dashboard's upcoming
card. A rule stores the description, amount, category, payer, frequency, anchor
date, optional end date, and whether it posts automatically.

### How occurrences work

- Frequencies are weekly, fortnightly, monthly, quarterly, and yearly.
- Occurrences are always calculated from the original anchor date, so a rule on
  the 31st becomes 28 February (29 in a leap year) and returns to the 31st in
  March instead of drifting to the 28th.
- Creating a rule with a start date in the past begins at the next occurrence on
  or after today. Tandem does not backfill history.
- Pausing freezes the rule. Resuming jumps to the next occurrence on or after
  today, so missed periods are not posted in a burst.
- Editing a rule changes future occurrences. Transactions already generated stay
  in the ledger.
- Deleting a rule stops future occurrences and keeps every generated
  transaction.

### Auto-post and review mode

Fixed bills such as rent and salary work well with **auto-post when due**. When a
rule is due, Tandem inserts the transaction, advances the rule, and the entry
counts normally toward budgets, insights, and the dashboard.

Variable bills such as utilities can turn auto-post off. The occurrence stays
open under **Due now** until someone confirms it with the real amount or skips
it. Confirming records the transaction; skipping only advances the schedule.

### Catch-up and duplicate protection

- The app catches up when it opens, at most once per household per day.
- Missed auto-post occurrences are caught up, capped at 12 per rule per sync.
- An optional cron endpoint can run the same sync across households:
  `GET /api/cron/recurring` with `Authorization: Bearer $CRON_SECRET`.
  The lazy sync remains the primary path, so the feature works without cron.
- Generated transactions store `recurringId` and `recurringDueDate`. A partial
  unique index on `{ householdId, recurringId, recurringDueDate }` keeps
  retries and concurrent syncs from creating duplicates.

## MongoDB collections

Tandem stores application data in five collections:

- `users`: account credentials, profile, household membership, and color.
- `households`: household name, invite code, and currency.
- `transactions`: expense and income entries, category, payer, date, notes, and
  recurring metadata for generated entries.
- `budgets`: household category budget amounts.
- `recurringRules`: recurrence schedule, next occurrence pointer, auto-post
  preference, and pause state.

Useful indexes are created automatically for login email uniqueness, household
membership, invite codes, transaction queries, category budgets, due recurring
rules, and recurring transaction idempotency.

## Project structure

```text
src/
  app/
    (app)/        Authenticated dashboard, ledger, recurring, budgets, insights, and settings
    (auth)/       Sign-in and sign-up routes
    actions/      Server actions for mutations
    api/cron/     Optional recurring sync endpoint
    onboarding/   Household creation and joining flow
  components/
    app-shell/    Navigation and page layout
    budgets/      Budget editor
    dashboard/    Overview cards and charts
    insights/     Trend and insight visualizations
    recurring/    Rule editor, upcoming bills, confirm/skip, and lazy sync
    transactions/ Transaction entry, import, search, and views
    ui/           Shared interface components
  lib/
    analytics.ts  Dashboard and insight calculations
    auth.ts       Viewer and household authorization
    csv.ts        CSV parsing and normalization
    db.ts         MongoDB client and indexes
    recurrence.ts Pure date engine and frequency helpers
    recurring.ts  Auto-post sync and rule advancement
    session.ts    Session cookie creation and verification
    types.ts      Data and serialized application types
public/
  sw.js           Service worker
  offline.html    PWA offline fallback
  icon-*.png      PWA and app icon assets
```

## Progressive Web App

The app registers a service worker only in production builds. It provides a
standalone app manifest, installable icons, a portrait-first layout, and an
offline fallback page. The service worker is not registered during local
development.

## Production deployment

Tandem can be deployed to any host that supports Next.js Server Components and
server actions.

1. Set `MONGODB_URI`, `MONGODB_DB`, and `AUTH_SECRET` in the host environment.
2. Optionally set `CRON_SECRET` and schedule a daily request to
   `/api/cron/recurring` (for example with Vercel Cron). The endpoint is
   disabled while the variable is unset.
3. Use HTTPS in production so authentication cookies are marked secure.
4. Allow the deployment environment to reach the MongoDB server or Atlas cluster.
5. Build and start the app:

   ```bash
   npm run build
   npm run start
   ```

For example, a MongoDB Atlas database can be supplied through `MONGODB_URI`
without changing the application code.

## Security notes

- Passwords are hashed with `bcryptjs`; plain-text passwords are not stored.
- Session tokens are signed with `AUTH_SECRET` and stored in HTTP-only cookies.
- Production session cookies use `Secure` and `SameSite=Lax`.
- MongoDB operations are scoped to the authenticated household where applicable.
- Environment secrets should never be committed to source control.

## Contributing

Contributions are welcome. Please keep changes focused and verify the project
before opening a pull request:

1. Create a branch from `master`.
2. Make your implementation and test changes.
3. Run `npm run lint`.
4. Run `npm test`.
5. Run `npm run build`.
6. Open a pull request with a concise description and testing notes.

## License

No license file is currently included. All rights remain with the repository
owner unless a license is explicitly added.
