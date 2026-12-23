# Prudent Monitoring

A transaction monitoring platform with three portals. Prudent records and verifies trades on behalf of investees; investors and investees each see only the published records they are entitled to.

- Live app: https://prudent-monitoring.vercel.app
- Design, trade-offs, data sources and limitations: [docs/TECHNICAL.md](docs/TECHNICAL.md)
- Stack: Next.js 16, TypeScript, Tailwind 4, shadcn/ui, Supabase (Postgres, Auth, Storage), Vercel

## Run it locally

You need Node 24 and an empty Supabase project.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in every value.
3. `npm run db:migrate` creates the tables, access rules and functions.
4. `npm run db:seed` loads the sample data and demo accounts. **It erases existing app data**, and refuses to run if the project has accounts other than the demo ones.
5. `npm run dev`, then open http://localhost:3000

If the app reports connection errors on a slow network, set `NODE_OPTIONS=--network-family-autoselection-attempt-timeout=3000` before starting it.

## Demo accounts

All use the password set in `SEED_PASSWORD`.

| Email | Portal | Sees |
|---|---|---|
| `analyst@prudent-demo.test` | Prudent | Everything |
| `reviewer@prudent-demo.test` | Prudent | Everything (use it to verify the analyst's reports) |
| `investor.a@prudent-demo.test` | Investor | Alpha and Horizon |
| `investor.b@prudent-demo.test` | Investor | Meridian |
| `alpha@prudent-demo.test` | Investee | Alpha Commodities |
| `horizon@prudent-demo.test` | Investee | Horizon Trading |
| `meridian@prudent-demo.test` | Investee | Meridian Minerals |

## Tests

| Command | Covers | Needs |
|---|---|---|
| `npm test` | Access rules, exposure, report lifecycle, alerts, price parsing, validation. Runs the real migrations in an in-process Postgres | Nothing |
| `npm run test:live` | The same separation through Supabase's public API, using real logins | Freshly seeded project |
| `npm run test:e2e` | The full eight-step workflow in a browser, across three accounts | `npm run build` and a freshly seeded project. Uses Edge; set `E2E_CHANNEL=chrome` for Chrome |

To test a deployed copy, set `E2E_URL` to its address.

The browser test adds a transaction, so run `npm run db:seed` afterwards.

## Where things are

- `supabase/migrations/`: tables, access rules, calculations, workflow and risk rules
- `src/app/prudent`, `src/app/investor`, `src/app/investee`: the three portals
- `src/components/transaction/`: the transaction page all three share
- `src/lib/market/`: price sources. To add one, describe it in `sources.ts`

## Deploy

1. `vercel link`
2. `npm run vercel:env` copies the four values the live app needs from `.env.local`
3. `vercel deploy --prod`
