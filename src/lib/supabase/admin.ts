import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./config";

/** Bypasses row-level security. Used only by the price refresh, which writes no client data. */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set.");
  return createClient(supabaseConfig().url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
