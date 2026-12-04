# Wedding Planner

A simple, installable web app for a wedding committee and family: pledges and payments (michango), the budget, a checklist, the guest list and an "Up Next" notice board. Swahili by default, with an English switch.

- **Viewers** open the link. They see the countdown, notices, checklist, budget per category, guest counts and pledge **totals only** (no names or amounts per person).
- **Operators** are approved by an admin with a name, phone number and a 4 digit PIN. There are no accounts and no passwords: an operator unlocks a phone once and it stays unlocked until they tap Lock (or an admin resets their PIN or switches them off). Every change is stamped with the operator's name.
- **Admins** also manage operators, the event details (names, family title, date, venue), the activity log, and can restore anything deleted.

## How it works

| Part | What it is |
| --- | --- |
| `src/` | React + Vite + TypeScript app, installable as a PWA (Add to Home Screen) |
| `supabase/migrations/` | Database: tables, access rules and server functions |
| `supabase/tests/smoke.sql` | Database test (runs in a transaction and rolls back) |
| `scripts/seed-admin.mjs` | Creates the first admin, run once from your own machine |
| `design/` | The original design export the app is styled from |

Security model, in short:

- The browser only has the public anon key. Every table is closed to it.
- Viewers call `get_public_state()`, which returns totals only.
- Operators call `op_*` functions with their device token. The server checks the token, the role (admin or operator) and every value, then writes the change and an activity log entry.
- PINs are stored as bcrypt hashes. 5 wrong PINs lock that phone number for 15 minutes.
- Deletes are soft: the record leaves every list and total, and an admin can restore it from the activity log.
- Pages update live: every change bumps one counter row that open pages watch over Supabase Realtime, then they fetch fresh data.

Money is in TZS. Pledges and payments form one shared pool compared with the total budget: budget vs pledged vs received vs spent, the shortfall, what is still to collect and cash on hand.

Contributors are on the groom's side or both sides. An admin can allow the bride's side too, in Settings.

**Excel exports (operators only).** The Pledges page exports pledges and payments. Settings and Home download a full report with a Dashboard sheet, then Budget (with a breakdown per category), Pledges, Collections, Expenses, Checklist and Guests. The files use the app's colours and the current language. They are built in the browser by `src/lib/excel.ts`. The spreadsheet library (exceljs) loads only when someone exports.

## Set up (once)

1. **Supabase project.** Create a project at supabase.com, then from this folder:

   ```sh
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   ```

2. **Local settings.** Copy `.env.example` to `.env.local` and fill in the project URL, the anon key and the service role key (Project Settings > API). `.env.local` is never committed.

3. **First admin.** Run `npm install` and then `npm run seed-admin` and answer the questions (name, phone, PIN). Running it again with the same phone resets that admin's PIN. For the hosted project, put its URL and keys in a git-ignored `.env.remote` and run `npm run seed-admin:remote` instead.

4. **Vercel.** Import the GitHub repo in Vercel (it detects Vite). Add two environment variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Never add the service role key to Vercel.

5. Open the site, tap the unlock button, and enter your phone and PIN. Then go to Settings to set the date and venue and to add operators.

## Develop

```sh
npm install
supabase start          # local database (Docker)
supabase db reset       # apply migrations
npm run seed-admin      # with the local keys from `supabase status -o env` in .env.local
npm run dev
npm run test:db         # database test against the local database
npm run build           # typecheck and production build
```

`node scripts/make-icons.mjs` redraws the app icons in `public/`.
