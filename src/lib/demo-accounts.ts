/** Fictional demo logins. The password is set by SEED_PASSWORD and is never stored here. */
export const DEMO_ACCOUNTS = [
  { name: "Amara Bello, analyst", portal: "Prudent", role: "prudent", email: "analyst@prudent-demo.test", organisation: null },
  { name: "Tunde Okafor, reviewer", portal: "Prudent", role: "prudent", email: "reviewer@prudent-demo.test", organisation: null },
  { name: "Investor A", portal: "Investor", role: "investor", email: "investor.a@prudent-demo.test", organisation: "Investor A" },
  { name: "Investor B", portal: "Investor", role: "investor", email: "investor.b@prudent-demo.test", organisation: "Investor B" },
  { name: "Alpha Commodities", portal: "Investee", role: "investee", email: "alpha@prudent-demo.test", organisation: "Alpha Commodities" },
  { name: "Horizon Trading", portal: "Investee", role: "investee", email: "horizon@prudent-demo.test", organisation: "Horizon Trading" },
  { name: "Meridian Minerals", portal: "Investee", role: "investee", email: "meridian@prudent-demo.test", organisation: "Meridian Minerals" },
] as const;
