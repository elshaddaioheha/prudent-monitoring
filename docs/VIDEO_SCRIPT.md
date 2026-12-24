# Video walkthrough (maximum 5 minutes)

## Before recording

1. Run `npm run db:seed`. Do not change anything in the app afterwards, or the figures below will differ.
2. Open four separate browser profiles on the live site and sign in:
   - **Prudent:** analyst@prudent-demo.test
   - **Investor B:** investor.b@prudent-demo.test
   - **Horizon:** horizon@prudent-demo.test
   - **Investor A:** investor.a@prudent-demo.test
3. Have one fictional PDF or photo ready to upload.
4. In Prudent, open Transactions, then New transaction, and fill in the form without submitting it:

| Field | Value |
|---|---|
| Reference and title | PM-2026-004, Soybean purchase, Kaduna |
| Investee and commodity | Horizon Trading, Soybeans |
| Commercial activity | Buy and sell soybeans |
| Expected volume | 100 |
| Procurement and projected sale price | 600000 and 720000 |
| Alert limits | Leave both at 10 |
| Volume targets | None |
| Investor and capital | Investor B, 60000000 |
| Agreement reference | IA-2026-004 |
| End date and obligations end | About three and four months from today |
| Repayment schedule | One row: two months from today, 60000000 |
| Milestones | Stock purchased (in 3 weeks), Stock sold (in 6 weeks) |

Do one timed rehearsal, then run `npm run db:seed` again and refill the form.

## Script

| Time | Show | Say |
|---|---|---|
| 0:00 | Investor A's portfolio | "This is Prudent Monitoring. Prudent independently verifies trades that investors finance. Investor A has ₦130 million outstanding, calculated from the underlying records. Alpha's 20% sesame shortfall was flagged automatically." |
| 0:20 | Investor B's portfolio, then Prudent's filled-in form; click **Create transaction** | "Investor B starts at ₦50 million. As Prudent, I create a ₦60 million soybean trade for Horizon. It names the investor, the agreement that gives them access, the repayment schedule, the milestones and the alert limits." |
| 0:50 | **New report**: "Stock count", volume 75, a one-line finding, tick Stock purchased, **Create draft**; upload the file | "After a site visit, I record 75 tonnes against 100 expected, and attach the evidence." |
| 1:20 | Investor B: open the new transaction, Reports and evidence tab | "Exposure is now ₦110 million, but this report is still a draft, so the investor sees no report and no verified volume." |
| 1:35 | Prudent: **Verify report**, then **Publish report** | "I verify and publish. In production, a second person would have to verify." |
| 1:50 | Refresh Investor B: Overview, then Risks and advice | "The investor now sees the verified figure and a 25% shortfall alert. Nobody typed that alert. The database raised it as the report was published." |
| 2:10 | Prudent: Risks and advice, **Add recommendation**, "Recover the shortfall", **Share recommendation** | "Prudent recommends an action, and both sides see it." |
| 2:30 | Horizon's home page: figures, risks, recommendation, Who has access to your records | "This is the investee's portal. Horizon owns these records. It sees its obligations, milestones, risks and advice, and which investors have access. It cannot remove that access or edit Prudent's findings." |
| 2:55 | Prudent: Repayments, **Record repayment**, 10000000; refresh Investor B's portfolio | "A ₦10 million repayment lowers Investor B's exposure from ₦110 million to ₦100 million." |
| 3:15 | Prudent: the published report's names and times, its amend option, then the History tab | "Published reports are locked. A correction becomes a new version with a reason, and the original stays readable. Every change is logged with who and when." |
| 3:35 | The transaction's Market tab, then Market prices | "Soybean prices come from the World Bank, with Yahoo Finance as a second source. Each shows its unit, currency, source and date, and is compared with this trade's prices. If a source fails, the last price stays and is marked stale when it gets old. Sesame is simulated, and lithium is a proxy. Both are labelled." |
| 4:05 | Copy the new transaction's link from Investor B and open it as Investor A | "Investor A opens Investor B's link and gets 'Record not found'. The database enforces this on every query, so a mistake in a page cannot expose another client's records." |
| 4:25 | GitHub repo: `supabase/migrations` and `tests` | "The stack is Next.js, Supabase and Vercel. I used Claude Code to plan, build and test it. Automated tests cover the access rules, calculations and this full workflow." |
| 4:42 | Live site's login page | "Next I would add licensed price feeds, mandatory two-person verification and email alerts. Thank you." |

If you run over, shorten 3:15 and 4:25 first. Never show `.env.local`, the Supabase dashboard or the password.
