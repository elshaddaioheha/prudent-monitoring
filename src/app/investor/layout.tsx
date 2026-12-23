import { Shell } from "@/components/shell";
import { requireRole } from "@/lib/auth";

export default async function InvestorLayout({ children }: { children: React.ReactNode }) {
  return <Shell viewer={await requireRole("investor")}>{children}</Shell>;
}
