// Run this yourself: copies the four values the live app needs from .env.local to Vercel, without printing them.
// The database connection string and demo password stay on your machine.
import { spawnSync } from "node:child_process";

for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "CRON_SECRET"]) {
  const input = process.env[name];
  if (!input) throw new Error(`${name} is missing from .env.local`);
  const kind = name.startsWith("NEXT_PUBLIC_") ? "--no-sensitive" : "--sensitive";
  const { status, stderr } = spawnSync(`vercel env add ${name} production --force ${kind}`, { input, shell: true, encoding: "utf8" });
  if (status !== 0) { console.error(`${name} was not saved.\n${stderr}`); process.exit(1); }
  console.log(`${name} saved`);
}
