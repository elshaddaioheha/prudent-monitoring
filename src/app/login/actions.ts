"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ email: z.email(), password: z.string().min(1) });

export async function signIn(_: { error: string; email: string } | null, form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const parsed = schema.safeParse({ email, password: form.get("password") });
  if (!parsed.success) return { error: "Enter your email address and password.", email };
  const db = await createClient();
  const { error } = await db.auth.signInWithPassword(parsed.data);
  if (error) {
    const wrong = error.code === "invalid_credentials";
    if (!wrong) console.error("[sign-in]", error);
    return { error: wrong ? "That email and password do not match an account." : "Sign-in is unavailable right now. Try again shortly.", email };
  }
  revalidatePath("/", "layout");
  redirect("/");
}

export async function signOut() {
  await (await createClient()).auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
