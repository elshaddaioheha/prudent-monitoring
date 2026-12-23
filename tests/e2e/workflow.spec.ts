import { expect, test, type Browser, type Page } from "@playwright/test";

const password = process.env.SEED_PASSWORD!;
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const reference = `PM-E2E-${Date.now()}`;

async function signIn(browser: Browser, account: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(`${account}@prudent-demo.test`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(prudent|investor|investee)$/);
  return page;
}
const figure = (page: Page, label: string) => page.locator("dt", { hasText: label }).locator("xpath=following-sibling::dd[1]");

test("the required workflow, from new transaction to repayment", async ({ browser }) => {
  const staff = await signIn(browser, "analyst"), investor = await signIn(browser, "investor.b"), investee = await signIn(browser, "horizon");
  await expect(figure(investor, "Outstanding exposure")).toHaveText("₦50m");

  // 1 and 2: create the transaction, investor, obligations and milestones
  await staff.goto("/prudent/transactions/new");
  await staff.getByLabel("Reference", { exact: true }).fill(reference);
  await staff.getByLabel("Title").fill("Soybean test trade");
  await staff.getByLabel("Investee").selectOption({ label: "Horizon Trading" });
  await staff.getByLabel("Commodity").selectOption({ label: "Soybeans" });
  await staff.getByLabel("Commercial activity").fill("Buy and sell soybeans");
  await staff.getByLabel("End date").fill(day(90));
  await staff.getByLabel("Expected volume").fill("100");
  await staff.getByLabel("Procurement price").fill("600000");
  await staff.getByLabel("Projected sale price").fill("720000");
  await staff.getByLabel("Investor", { exact: true }).selectOption({ label: "Investor B" });
  await staff.getByLabel("Capital deployed").fill("60000000");
  await staff.getByLabel("Investment agreement reference").fill(reference.replace("PM", "IA"));
  await staff.getByLabel("Obligations end").fill(day(120));
  await staff.locator("[name=s_date]").fill(day(60));
  await staff.locator("[name=s_amount]").fill("60000000");
  for (const [i, title] of ["Stock purchased", "Stock sold"].entries()) {
    await staff.locator("[name=m_title]").nth(i).fill(title);
    await staff.locator("[name=m_date]").nth(i).fill(day(20 + i * 20));
  }
  await staff.getByRole("button", { name: "Create transaction" }).click();
  await staff.waitForURL(/transactions\/[0-9a-f-]{36}$/);
  const id = staff.url().split("/").pop()!;
  await investor.reload();
  await expect(figure(investor, "Outstanding exposure")).toHaveText("₦110m");

  // 3: findings and evidence, as a draft
  await staff.getByRole("link", { name: "New report" }).click();
  await staff.getByLabel("Report title").fill("Stock count");
  await staff.getByLabel("Volume procured to date").fill("75");
  await staff.getByLabel("Findings").fill("Weighed 75 tonnes at the collection centre.");
  await staff.getByLabel(/Stock purchased/).check();
  await staff.getByRole("button", { name: "Create draft" }).click();
  await staff.waitForURL(/reports\/[0-9a-f-]{36}$/);
  await staff.getByLabel("File").setInputFiles({ name: "count.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") });
  await staff.getByRole("button", { name: "Upload evidence" }).click();
  await expect(staff.getByRole("link", { name: "count.pdf" })).toBeVisible();

  // 4: verified is still private
  await staff.getByRole("button", { name: "Verify report" }).click();
  await expect(staff.getByRole("button", { name: "Publish report" })).toBeVisible();
  for (const [page, role] of [[investor, "investor"], [investee, "investee"]] as const) {
    await page.goto(`/${role}/transactions/${id}`);
    await expect(page.getByText("No verified volume has been published yet")).toBeVisible();
    await page.goto(`/${role}/transactions/${id}?tab=reports`);
    await expect(page.getByText("Prudent has not published a report")).toBeVisible();
  }
  await staff.getByRole("button", { name: "Publish report" }).click();
  await staff.waitForURL(/tab=reports/);

  // 5 and 6: both parties see the figures and the automatic alert
  for (const [page, role] of [[investor, "investor"], [investee, "investee"]] as const) {
    await page.goto(`/${role}/transactions/${id}`);
    await expect(page.getByText("25% short")).toBeVisible();
    await page.goto(`/${role}/transactions/${id}?tab=risks`);
    await expect(page.getByText("Procurement shortfall of 25%")).toBeVisible();
  }

  // 7: a recommendation reaches both parties
  await staff.goto(`/prudent/transactions/${id}?tab=risks`);
  await staff.getByRole("button", { name: "Add recommendation" }).click();
  await staff.getByLabel("Title").fill("Recover the shortfall");
  await staff.getByLabel("Recommended action").fill("Source 25 tonnes from approved suppliers.");
  await staff.getByRole("button", { name: "Share recommendation" }).click();
  await expect(staff.getByRole("dialog")).toBeHidden();
  for (const [page, role] of [[investor, "investor"], [investee, "investee"]] as const) {
    await page.goto(`/${role}`);
    await expect(page.getByRole("link", { name: "Recover the shortfall" })).toBeVisible();
  }

  // 8: a repayment lowers exposure
  await staff.goto(`/prudent/transactions/${id}?tab=repayments`);
  await staff.getByRole("button", { name: "Record repayment" }).click();
  await staff.getByLabel("Amount").fill("10000000");
  await staff.getByLabel("Payment reference").fill("E2E-1");
  await staff.getByRole("dialog").getByRole("button", { name: "Record repayment" }).click();
  await expect(staff.getByRole("dialog")).toBeHidden();
  await investor.goto("/investor");
  await expect(figure(investor, "Outstanding exposure")).toHaveText("₦100m");

  // Separation: another investor cannot open it, and clients cannot reach the management portal
  const other = await signIn(browser, "investor.a");
  await other.goto(`/investor/transactions/${id}`);
  await expect(other.getByRole("heading", { name: "Record not found" })).toBeVisible();
  await other.goto("/prudent");
  await expect(other).toHaveURL(/\/investor$/);
});

test("staged volume targets and a late milestone", async ({ browser }) => {
  const staff = await signIn(browser, "reviewer"), investor = await signIn(browser, "investor.a");
  // The seeded draft counts 30 tonnes, which is exactly what was due by then.
  await staff.getByRole("link", { name: "First aggregation visit (draft)" }).click();
  await staff.getByRole("button", { name: "Verify report" }).click();
  await staff.getByRole("button", { name: "Publish report" }).click();
  await staff.waitForURL(/tab=reports/);
  const id = staff.url().match(/transactions\/([0-9a-f-]{36})/)![1];
  await investor.goto(`/investor/transactions/${id}`);
  await expect(investor.getByText("On or above plan")).toBeVisible();
  await expect(investor.getByRole("button", { name: "Edit targets" })).toHaveCount(0);

  await staff.goto(`/prudent/transactions/${id}`);
  await staff.getByRole("button", { name: "Edit targets" }).click();
  await staff.locator("[name=v_volume]").first().fill("40");
  await staff.getByRole("button", { name: "Save targets" }).click();
  await expect(staff.getByRole("dialog")).toBeHidden();
  await staff.getByRole("button", { name: "Add milestone" }).click();
  await staff.getByLabel("Milestone", { exact: true }).fill("Insurance in place");
  await staff.getByLabel("Due date").fill(day(-3));
  await staff.getByRole("dialog").getByRole("button", { name: "Add milestone" }).click();
  await expect(staff.getByRole("dialog")).toBeHidden();

  await investor.goto(`/investor/transactions/${id}?tab=risks`);
  await expect(investor.getByText("Procurement shortfall of 25%")).toBeVisible();
  await expect(investor.getByText("1 overdue milestone")).toBeVisible();
});
