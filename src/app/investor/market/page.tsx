import type { Metadata } from "next";
import { MarketPage } from "@/components/market";

export const metadata: Metadata = { title: "Market prices" };
export default function Page() {
  return <MarketPage role="investor" />;
}
