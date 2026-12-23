export const SOYBEAN_BUSHELS_PER_TONNE = 36.7437;

/** Converts a quoted price to naira per tonne. Throws on a unit it does not know, rather than guessing. */
export function toNairaPerTonne(price: number, unit: string, ngnPerUsd: number): number {
  switch (unit) {
    case "USD/tonne": return price * ngnPerUsd;
    case "USD/kg": return price * 1000 * ngnPerUsd;
    case "US cents/bushel": return (price / 100) * SOYBEAN_BUSHELS_PER_TONNE * ngnPerUsd;
    case "NGN/tonne": return price;
    default: throw new Error(`Unknown price unit: ${unit}`);
  }
}
