# Technical document

## Stack and architecture

| Part | Choice | Why |
|---|---|---|
| Web app | Next.js 16, TypeScript, shadcn/ui | Pages and server code in one deployable project |
| Database, login, files | Supabase (Postgres) | Access rules can live beside the data and also cover uploaded files |
| Hosting | Vercel | Quick deploys and a built-in daily job |

**Access is enforced by the database.** Every page queries as the signed-in user, and Postgres row-level security decides which rows come back. A missing check in a page therefore cannot leak another client's records. The administrator key is used only by the price refresh and the seed script.

**Ownership is modelled explicitly.** A transaction belongs to an investee. An investment links it to an investor and carries the agreement reference and end date that justify access. Investees have no write permission, so they cannot revoke access. Prudent can end access only when the principal is repaid and the agreement end date has passed.

**Totals are never stored.** Exposure, shortfall, milestone progress and margins are database views over the underlying records, and only published reports count towards verified figures.

**Publishing is all-or-nothing.** Publishing a report, replacing the version it amends and raising alerts happen in one database transaction.

## Report lifecycle

Draft → verified → published. Drafts and verified reports are visible only to Prudent. Published reports are locked by a database trigger. A correction is a new version with a required reason, and the original stays readable. Each version shows who created, verified and published it, and when. All changes are also written to an audit log that the app cannot edit.

## Risk rules

| Rule | Opens when |
|---|---|
| Procurement shortfall | Verified volume is below plan by more than the transaction's limit. Plan means the volume target due by the monitoring date, or the full expected volume if no targets were set |
| Overdue milestone | The due date passed without verified completion |
| Overdue repayment | Scheduled principal has not been received |
| Adverse price | A current, real, like-for-like market price is below the projected sale price by more than the limit |

Rules run after every relevant change and after the daily price refresh. An automatic alert closes itself when the figures recover.

## External data

| Data | Source | Notes |
|---|---|---|
| Soybeans | World Bank Pink Sheet (monthly workbook) | Preferred source; three years of history |
| Soybeans | Yahoo Finance futures `ZS=F` | Daily second source; unofficial endpoint |
| Lithium | Yahoo Finance futures `LTH=F` | Refined lithium hydroxide, shown as a proxy. Thinly traded, so often marked stale |
| Sesame | Simulated | Labelled everywhere. Staff can enter real quotes, which then take precedence |
| USD to NGN | open.er-api.com | Daily |

No open, licensed feed for Nigerian sesame was found. One site publishes a price, but its terms do not allow automated access to its pages, so it is not used.

Each source is fetched independently and the results are saved. If one fails, the last saved price stays, with its date and a "Stale" label once it is too old. Stale, simulated and proxy prices cannot raise alerts, and proxy prices are not used for margins.

## Use of AI

- **Cursor** was the IDE of choice.
- **Claude Code** (Claude Opus 5.6) wrote most of the code, tests and this document as diffs, helped plan the work from the brief, and tested candidate data feeds.
- **ChatGPT** was used for background checks and syntax fixes.

The candidate directed the work: choosing the backend, UI library and role focus, approving the plan and design, asking for staged volume targets and immediate checks on late milestones, setting up the hosted services, and reviewing the result.

## Working hours

14 hours.

## Key trade-offs

- **SQL for the rules.** Calculations and workflow rules are in SQL. It keeps them beside the data and testable, but developers need to be comfortable with Postgres.
- **Self-verification is allowed.** This lets one reviewer test the whole flow. The report states when author and verifier are the same person. Production should require two people.
- **Alerts appear in the app only.** Email or SMS would need a sending service.
- **Margins are gross.** They exclude logistics, processing and finance costs, and the page says so.

## Testing

- 38 local tests run the real migrations in an in-process Postgres and cover access rules, exposure, the report lifecycle, alerts, price parsing and validation.
- 9 tests use real logins against Supabase to confirm the same separation through its public API, including evidence files.
- 2 browser tests cover the brief's eight-step workflow across four accounts, and staged volume targets with a late milestone. They have passed locally and on the live site.
- With one price provider blocked, its saved prices stayed available and the other sources still updated.

## Known limitations and incomplete features

- One person can verify and publish their own report. The report shows when this happens.
- Alerts appear in the app only; there is no email or SMS.
- Sesame prices are simulated, and lithium uses a refined-product proxy.
- Accounts are created by script; there is no invitation or password reset.
- A volume target that passes without a new visit does not raise an alert; the shortfall is judged at each published visit.
- A mistaken repayment cannot be reversed in the app.
- Amendment drafts cannot be discarded, only edited.
- An evidence file removed from a draft is unlinked but stays in private storage.
- Lists have no search or paging.
- Historical prices are charted in their quoted currency, because past exchange rates are not stored.
- Yahoo's endpoint has no service guarantee and may limit requests.

## Before production

1. Licensed price feeds, including sesame and lithium ore
2. Mandatory two-person verification, multi-factor login, and invitations with password reset
3. Email or SMS alerts
4. Repayment reversals and bank statement matching
5. Virus scanning for uploads, error monitoring, tested backups and separate staging
6. Paging, search and exportable reports
