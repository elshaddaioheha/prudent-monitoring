import { createBrowserClient } from "@supabase/ssr";
import { supabaseConfig } from "./config";

export const createClient = () => {
  const { url, key } = supabaseConfig();
  return createBrowserClient(url, key);
};
