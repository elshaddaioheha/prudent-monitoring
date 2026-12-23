import { simulateSesame } from "./simulated";
import type { PriceSource } from "./types";
import { fetchPinkSheet, WORLD_BANK_PAGE } from "./world-bank";
import { fetchYahoo } from "./yahoo";

export const SOURCES: PriceSource[] = [
  {
    name: "World Bank Pink Sheet", commodity: "soybeans", instrument: "Soybeans, monthly average", url: WORLD_BANK_PAGE,
    currency: "USD", unit: "USD/tonne", priority: 1, maxAgeDays: 45, // a month's figure appears early the next month
    fetchQuotes: () => fetchPinkSheet("Soybeans"),
  },
  {
    name: "Yahoo Finance: soybeans", commodity: "soybeans", instrument: "CBOT soybean futures (ZS=F), daily close", url: "https://finance.yahoo.com/quote/ZS=F/",
    currency: "USD", unit: "US cents/bushel", priority: 2, maxAgeDays: 5,
    fetchQuotes: () => fetchYahoo("ZS=F"),
  },
  {
    name: "Yahoo Finance: lithium", commodity: "lithium", instrument: "Lithium hydroxide futures (LTH=F)", url: "https://finance.yahoo.com/quote/LTH=F/",
    currency: "USD", unit: "USD/kg", priority: 1, maxAgeDays: 7, isProxy: true,
    fetchQuotes: () => fetchYahoo("LTH=F"),
  },
  {
    // No open, licensed feed for Nigerian sesame was found; staff can enter real quotes by hand.
    name: "Simulated sesame price", commodity: "sesame", instrument: "Demonstration series, not a market price", url: "",
    currency: "NGN", unit: "NGN/tonne", priority: 9, maxAgeDays: 2, simulated: true,
    fetchQuotes: async () => simulateSesame(),
  },
];
