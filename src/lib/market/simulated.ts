import type { RawQuote } from "./types";

const DAY = 86_400_000;

/** A repeatable made-up series (weekly points plus today). Always shown with a "Simulated" badge. */
export function simulateSesame(now = new Date()): RawQuote[] {
  const today = Math.floor(now.getTime() / DAY);
  return Array.from({ length: 26 }, (_, i) => today - (25 - i) * 7).map((d) => ({
    price: Math.round((1_380_000 * (1 + 0.04 * Math.sin(d / 19) + 0.015 * Math.sin(d / 5))) / 1000) * 1000,
    asOf: new Date(d * DAY),
  }));
}
