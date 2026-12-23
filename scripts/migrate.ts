import { readdirSync, readFileSync } from "node:fs";
import postgres from "postgres";
import { env } from "./env";

/** Applies each new file in supabase/migrations once, in order, each in its own transaction. */
async function main() {
  const sql = postgres(env("DATABASE_URL"), { max: 1, onnotice: () => {} });
  try {
    await sql`create schema if not exists migrations`;
    await sql`create table if not exists migrations.applied (name text primary key, at timestamptz not null default now())`;
    const done = new Set((await sql`select name from migrations.applied`).map((r) => r.name));
    for (const name of readdirSync("supabase/migrations").sort().filter((f) => !done.has(f))) {
      await sql.begin(async (tx) => {
        await tx.unsafe(readFileSync(`supabase/migrations/${name}`, "utf8"));
        await tx`insert into migrations.applied (name) values (${name})`;
      });
      console.log(`Applied ${name}`);
    }
    await sql`notify pgrst, 'reload schema'`;
    console.log("Database is up to date.");
  } finally {
    await sql.end();
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
