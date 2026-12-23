export type RawQuote = { price: number; asOf: Date };

/** To add a market data source, write one of these and list it in sources.ts. */
export type PriceSource = {
  name: string;
  commodity: string;
  instrument: string;
  url: string;
  currency: "USD" | "NGN";
  unit: "USD/tonne" | "USD/kg" | "US cents/bushel" | "NGN/tonne";
  /** 1 is preferred when several sources are fresh. */
  priority: number;
  maxAgeDays: number;
  isProxy?: boolean;
  simulated?: boolean;
  fetchQuotes: () => Promise<RawQuote[]>;
};
