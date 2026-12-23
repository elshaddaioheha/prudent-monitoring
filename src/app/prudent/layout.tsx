import { Shell } from "@/components/shell";
import { requireRole } from "@/lib/auth";

export default async function PrudentLayout({ children }: { children: React.ReactNode }) {
  return <Shell viewer={await requireRole("prudent")}>{children}</Shell>;
}
