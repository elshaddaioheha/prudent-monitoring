import { timingSafeEqual } from "node:crypto";
import { refreshPrices } from "@/lib/market/refresh";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

export async function GET(request: Request) {
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${process.env.CRON_SECRET}`);
  if (!process.env.CRON_SECRET || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }
  try {
    return Response.json({ outcomes: await refreshPrices(createAdminClient()) });
  } catch (e) {
    console.error("[prices]", e);
    return Response.json({ error: "Refresh failed" }, { status: 500 });
  }
}
