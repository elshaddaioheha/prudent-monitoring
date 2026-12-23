import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Role, Viewer } from "@/lib/types";

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  const { data: p, error } = await supabase
    .from("profiles").select("id, full_name, role, organisation_id, organisation:organisations(name)").eq("id", data.claims.sub).maybeSingle();
  if (error) throw new Error("Could not load your profile.", { cause: error });
  if (!p) return null;
  const org = p.organisation as unknown as { name: string } | null;
  return { id: p.id, name: p.full_name, role: p.role as Role, organisationId: p.organisation_id, organisation: org?.name ?? null };
});

/** Every page and action in a portal calls this; the database enforces the same rule again. */
export async function requireRole(role: Role): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.role !== role) redirect(`/${viewer.role}`);
  return viewer;
}
