import { Shell } from "@/components/shell";
import { requireRole } from "@/lib/auth";

export default async function InvesteeLayout({ children }: { children: React.ReactNode }) {
  return <Shell viewer={await requireRole("investee")}>{children}</Shell>;
}
